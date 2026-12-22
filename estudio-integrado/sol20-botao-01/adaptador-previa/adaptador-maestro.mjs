// D8 · ADAPTADOR DE LEITURA da prévia do Maestro → contrato ALTERACAO-MAESTRO/1 do D7 (@83f6ccd, alteracoes-maestro/CONTRATO-DADOS.md).
// SOMENTE LEITURA: lê o estado do piloto SOL20-BOTAO-01 (fluxo do D8, Central simulada, estado do Maestro do D1, git do laboratório) e
// monta a leitura que a tela do D7 espera. Não há enviar(): a tela fica "Somente leitura" e nenhuma decisão é registrada por aqui.
//   demanda   ← pedido/demanda do Maestro          anterior  ← tela no commit de base (HTML com o CSS embutido, sem script)
//   ciclo     ← situação da demanda no Maestro      propostas ← tela no commit de cada linha ENTREGA (1, 2, … = correções)
//   pedido    ← especificação da Joana              parecer   ← último PARECER vinculado (ordem de auditoria + commit)
//   decisao   ← decisão com prova PTS (laboratório) historico ← diário do fluxo
// + VÍNCULO (VINCULO-PREVIA-D8/1, campo a mais, que a tela do D7 ignora e o adaptador do navegador confere): demanda, tarefa, pedido,
//   ordem de execução, ramo, commit, auditoria (ordem, parecer e sha256 do parecer), versões e integridade (sha256 das telas + selo).
// Antes de servir, o adaptador REFAZ cada tela a partir do git e compara com a cópia guardada da prévia: cópia alterada → recusa.
// Confere também que o commit é a ponta do ramo da ordem DESTA demanda (commit de outra demanda → recusa) e o hash do estado do Maestro.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { git, pontas as lerPontas } from "../portas/git-lab.mjs";
import { EQUIPE, RENATO } from "../portas/equipe.mjs";
const VP = createRequire(import.meta.url)("./vinculo-previa.js");
export const VERSAO = "D8-ADAPTADOR-PREVIA/1", LARGURA = 1280, REPO = "laboratorio/app-ficticio";
const PROP = { "background-color": "backgroundColor", height: "height", color: "color", width: "width", "font-size": "fontSize", "font-weight": "fontWeight", "border-radius": "borderRadius", "border-color": "borderColor" };
const RE_PAR = /^\s*PARECER:\s*(APROVADO|CORRIGIR)\s+ordem=(ORD-\S+)\s+commit=([0-9a-f]{40})\s+parecer=(\S+)\s+sha256=([0-9a-f]{64})/m;
const apelido = (id) => EQUIPE.find((e) => e.id === id)?.apelido || id;
export class RecusaLeitura extends Error {}

/** tela completa de um commit: index.html com o estilo.css embutido (o contrato pede estilos embutidos, sem scripts nem rede) */
export function telaDoCommit(lab, commit) {
  const ler = (f) => git(lab.dir, ["--git-dir", lab.bare(REPO), "show", `${commit}:${f}`]);
  const html = ler("index.html"), css = ler("estilo.css");
  if (/<script/i.test(html)) throw new RecusaLeitura(`a tela do commit ${commit.slice(0, 7)} tem script`);
  return html.replace(/<link rel="stylesheet" href="estilo\.css">/, () => `<style>\n${css}\n</style>`);
}

/**
 * @param fluxoDir  pasta de estado do fluxo (fluxo.json, central.json, decisoes-pts.json)
 * @param lab       repositórios do laboratório (portas/git-lab.mjs)
 * @param M         Maestro do D1 carregado (opcional): o estado é aberto por carregarEstado (confere o sha256 do estado)
 * @param guarda    pasta onde a prévia de cada versão fica guardada (cópia que o adaptador confere a cada leitura)
 */
export function criarAdaptadorMaestro({ fluxoDir, lab, M = null, guarda = join(fluxoDir, "previa-maestro"), relogio = () => new Date(), versoes = { tela_d7: "83f6ccd", maestro_d1: "040253f" } }) {
  const json = (f) => JSON.parse(readFileSync(join(fluxoDir, f), "utf8"));
  async function versao(demanda, n, commit) {
    const html = telaDoCommit(lab, commit), sha = await VP.sha256(html);
    const dir = join(guarda, demanda), arq = join(dir, `${n}-${commit.slice(0, 12)}.html`);
    if (existsSync(arq)) {
      const guardado = readFileSync(arq, "utf8");
      if (guardado !== html) throw new RecusaLeitura(`prévia alterada: a tela guardada da proposta ${n} (${commit.slice(0, 7)}) não é a do commit (sha256 ${(await VP.sha256(guardado)).slice(0, 12)} × ${sha.slice(0, 12)})`);
    } else { mkdirSync(dir, { recursive: true }); writeFileSync(arq, html); }
    return { commit, html, sha256: sha, largura: LARGURA };
  }
  async function ler(codigo) {
    if (!existsSync(join(fluxoDir, "fluxo.json"))) throw new RecusaLeitura("o piloto ainda não começou");
    const s = json("fluxo.json"), central = existsSync(join(fluxoDir, "central.json")) ? json("central.json") : { ordens: [] };
    if (!s.maestro) throw new RecusaLeitura("o Maestro ainda não recebeu a demanda");
    const est = M ? (() => { try { return M.carregarEstado(s.maestro); } catch (e) { throw new RecusaLeitura("estado do Maestro recusado: " + e.message); } })() : JSON.parse(s.maestro).estado;
    const dm = est.demandas.find((d) => d.id === codigo && !d.origem);
    if (!dm) throw new RecusaLeitura(`demanda ${codigo} não existe no Maestro`);
    const ped = s.pedidos.find((p) => p.demanda?.id === codigo), esp = ped.especificacao;
    const ordens = central.ordens.filter((o) => o.tarefa === dm.tarefa), pt = lerPontas(lab);
    // propostas = entregas aceitas pelo Maestro (linha ENTREGA conferida); cada uma tem de ser a ponta do ramo de uma ordem DESTA demanda
    const entregas = dm.entregas || [], propostas = [];
    for (const [i, e] of entregas.entries()) {
      const o = ordens.find((x) => x.codigo === e.ordem);
      if (!o || e.ramo !== "entrega/" + o.codigo.toLowerCase()) throw new RecusaLeitura(`a proposta ${i + 1} (${e.commit.slice(0, 7)}) não vem de uma ordem da demanda ${codigo}`);
      if (pt[e.repo]?.[e.ramo] !== e.commit) throw new RecusaLeitura(`a proposta ${i + 1}: commit ${e.commit.slice(0, 7)} não é a ponta de ${e.ramo}`);
      propostas.push({ n: i + 1, ...(await versao(codigo, i + 1, e.commit)) });
    }
    const anterior = propostas.length ? await versao(codigo, 0, lab.base) : null;
    // parecer: o da última auditoria concluída, lido do cabeçalho PARECER da conclusão (o mesmo que o Maestro do D1 aceitou)
    const auds = est.demandas.filter((d) => d.origem === codigo && d.tipo === "auditar" && d.parecer).sort((a, b) => a.rodada - b.rodada), ua = auds.at(-1);
    let parecer = null, auditoria = null;
    if (ua) {
      const o = ordens.find((x) => x.codigo === ua.parecer.ordem), c = o?.atividade.filter((a) => a.fase === "conclusao").pop(), m = c?.detalhe.match(RE_PAR);
      if (!m || m[2] !== ua.parecer.ordem || m[3] !== ua.parecer.commit) throw new RecusaLeitura("parecer da auditoria sem o cabeçalho vinculado");
      parecer = { resultado: m[1], ordem: m[2], commit: m[3], em: c.em };
      auditoria = { ordem: m[2], resultado: m[1], commit: m[3], auditor: apelido(ua.parecer.por), rodada: ua.rodada, parecer: m[4], parecer_sha256: m[5] };
    }
    // decisão (laboratório): só a registrada pelo fluxo com prova PTS simulada, do commit aprovado
    const d = s.decisoes.filter((x) => x.demanda === codigo).pop(), pts = existsSync(join(fluxoDir, "decisoes-pts.json")) ? json("decisoes-pts.json") : [];
    const linha = d && pts.find((l) => l.id === d.prova.id);
    const decisao = d && linha ? { resultado: d.resultado === "aprovar" ? "aprovada" : "rejeitada", commit: d.commit, por: linha.por, em: linha.decidido_em, prova: { tipo: "pts_decisao", id: linha.id } } : null;
    // ciclo: situação do Maestro, com a etapa da Central quando a do Maestro é genérica
    const viva = (fin) => ordens.some((o) => o.texto.startsWith(`[finalidade: ${fin}`) && ["pendente", "recebida", "em_execucao"].includes(o.estado));
    const sit = dm.situacao === "pendente" ? (viva("execucao") ? "em_execucao" : "pendente") : dm.situacao === "entregue" ? (viva("auditoria") ? "em_auditoria" : "entregue_aguardando_auditoria")
      : dm.situacao === "aprovada_pelo_auditor" ? (s.previas[codigo]?.commit === dm.aprovacao.commit && !d ? "aguardando_renato" : "aprovada_pelo_auditor") : dm.situacao;
    const quem = { 1: "Renato", 2: "Joana", 3: "Maestro", 4: "Desenvolvedor", 5: "Auditoria", 6: "Prévia", 7: "Renato" };
    const marcas = [codigo, ped.codigo, ...ordens.map((o) => o.codigo)];
    const historico = s.eventos.filter((e) => e.tipo !== "informativo" && marcas.some((k) => e.texto.includes(k))).map((e) => ({ em: e.em, quem: e.tipo === "aviso" ? "Solutions" : quem[e.etapa], texto: `${e.texto}${e.origem === "simulado" ? " [simulado]" : e.origem === "componente_real_laboratorio" ? " [Maestro D1, laboratório]" : ""}`.slice(0, 2000) }));
    const ultima = propostas.at(-1), ex = entregas.at(-1);
    const l = {
      formato: "ALTERACAO-MAESTRO/1", origem: "maestro", lido_em: relogio().toISOString(),
      demanda: { codigo, titulo: dm.titulo, tela: "Consulta de pedidos (app fictício do laboratório)" },
      ciclo: { situacao: sit }, anterior, propostas,
      pedido: esp.mudancas.map((m) => ({ seletor: "#btConsultar", nome: "Botão " + esp.alvo.texto, propriedade: PROP[m.propriedade] })),
      parecer, decisao, autorizacao: null, historico,
      vinculo: { formato: VP.FORMATO, demanda: codigo, tarefa: dm.tarefa, pedido: ped.codigo, ordem_execucao: ex?.ordem ?? null, ramo: ex?.ramo ?? null, commit: ultima?.commit ?? null, base: lab.base,
        auditoria, versao: { contrato: VP.CONTRATO, tela_d7: versoes.tela_d7, maestro_d1: versoes.maestro_d1, adaptador: VERSAO, proposta: ultima?.n ?? 0 },
        integridade: { anterior_sha256: anterior?.sha256 ?? null, proposta_sha256: ultima?.sha256 ?? null, propostas: propostas.map((p) => p.sha256), previa_d8_manifesto: s.previas[codigo]?.manifesto_sha256 ?? null, selo: null },
        laboratorio: true, simulado: ["joana", "central", "desenvolvedor", "auditor", "previa", "decisao"] },
    };
    if (!anterior) { l.anterior = undefined; delete l.anterior; }
    l.vinculo.integridade.selo = await VP.selar(l);
    return l;
  }
  return { ler, VERSAO, conferir: VP.conferir };
}

/** conferência do lado do SERVIDOR (para a rota de decisão, quando existir): além do vínculo, refaz cada tela a partir do git.
 *  É o que barra uma leitura forjada por inteiro (com selo refeito), que o navegador sozinho não tem como distinguir. */
export async function conferirNoServidor(l, { lab }) {
  await VP.conferir(l);
  const telas = [[l.vinculo.base, l.anterior], ...l.propostas.map((p) => [p.commit, p])];
  for (const [commit, v] of telas) if (v && telaDoCommit(lab, commit) !== v.html) throw new RecusaLeitura(`a tela de ${commit.slice(0, 7)} não é a tela do commit`);
  return l;
}
