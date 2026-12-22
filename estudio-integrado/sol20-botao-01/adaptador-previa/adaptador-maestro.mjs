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
import { execFileSync } from "node:child_process";
import { EQUIPE, RENATO } from "../portas/equipe.mjs";
const VP = createRequire(import.meta.url)("./vinculo-previa.js");
export const VERSAO = "D8-ADAPTADOR-PREVIA/1", LARGURA = 1280, REPO = "laboratorio/app-ficticio";
const PROP = { "background-color": "backgroundColor", height: "height", color: "color", width: "width", "font-size": "fontSize", "font-weight": "fontWeight", "border-radius": "borderRadius", "border-color": "borderColor" };
const RE_PAR = /^\s*PARECER:\s*(APROVADO|CORRIGIR)\s+ordem=(ORD-\S+)\s+commit=([0-9a-f]{40})\s+parecer=(\S+)\s+sha256=([0-9a-f]{64})/m;
const apelido = (id) => EQUIPE.find((e) => e.id === id)?.apelido || id;
export class RecusaLeitura extends Error {}

/** tela completa de um commit: index.html com o estilo.css embutido (o contrato pede estilos embutidos, sem scripts nem rede).
 *  Bytes EXATOS do git (sem cortar a quebra de linha final) e a mesma regra do telaDoCommit da rota do D4 @825bd24 (CONTRATO-D8 §7.3):
 *  o sha256 da tela do D8 é o mesmo que a Central do D4 grava na decisão. */
export function telaDoCommit(lab, commit) {
  const ler = (f) => execFileSync("git", ["--git-dir", lab.bare(REPO), "show", `${commit}:${f}`], { stdio: ["ignore", "pipe", "pipe"] }).toString("utf8");
  let html = ler("index.html");
  if (/<script\b|<iframe\b|<object\b|<embed\b|<base\b/i.test(html)) throw new RecusaLeitura(`a tela do commit ${commit.slice(0, 7)} tem script ou conteúdo externo`);
  for (const tag of new Set(html.match(/<link\b[^>]*>/gi) ?? [])) {
    if (!/\brel\s*=\s*["']?[^"'>]*stylesheet/i.test(tag)) continue;
    const alvo = (/\bhref\s*=\s*"([^"]*)"/i.exec(tag)?.[1] ?? "").replace(/^\.\//, ""), css = ler(alvo);
    if (/<\/style|@import/i.test(css)) throw new RecusaLeitura("folha de estilo com conteúdo não permitido: " + alvo);
    html = html.split(tag).join(`<style>\n${css}\n</style>`);
  }
  return html;
}

/**
 * @param fluxoDir  pasta de estado do fluxo (fluxo.json, central.json, decisoes-pts.json)
 * @param lab       repositórios do laboratório (portas/git-lab.mjs)
 * @param M         Maestro do D1 carregado (opcional): o estado é aberto por carregarEstado (confere o sha256 do estado)
 * @param guarda    pasta onde a prévia de cada versão fica guardada (cópia que o adaptador confere a cada leitura)
 */
const ADAPTADORES = new Map();   // lab.dir → adaptador: o servidor relê a demanda pelo código (CA-4), não pela leitura recebida
/**
 * @param fluxo     (opcional) o orquestrador com a porta de decisão do D4: a tela recebe a APRESENTAÇÃO da Central (selo, conteúdo, telas)
 * @param d4        (opcional) a porta DECISAO-MAESTRO/1: decisão e autorização vêm do registro da Central do D4 (só as vigentes)
 */
export function criarAdaptadorMaestro({ fluxoDir, lab, M = null, guarda = join(fluxoDir, "previa-maestro"), relogio = () => new Date(), versoes = { tela_d7: "83f6ccd", maestro_d1: "040253f" }, fluxo = null, d4 = null }) {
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
    // decisão: com o D4, a do REGISTRO da Central (só a vigente; "publicada" lá = AUTORIZAÇÃO aqui); sem ele, a da porta simulada do piloto
    const d = s.decisoes.filter((x) => x.demanda === codigo && !x.invalidada && ["aprovar", "rejeitar"].includes(x.tipo ?? x.resultado)).pop();
    let decisao = null, autorizacao = null;
    if (d4) {
      const ls = (await d4.linhas()).filter((x) => x.tarefa === dm.tarefa && x.commit === propostas.at(-1)?.commit), reg = (x, r) => ({ resultado: r, commit: x.commit, por: x.por, em: x.decidido_em, prova: { tipo: "pts_decisao", id: x.id } });
      const ap = ls.filter((x) => x.motivo === "aprovacao" && (x.decisao === "rejeitada" || x.vigente === true)).pop();
      if (ap) decisao = reg(ap, ap.decisao);
      const au = ap?.decisao === "aprovada" && ls.filter((x) => x.motivo === "publicacao" && x.decisao === "publicada").pop(); if (au) autorizacao = reg(au, "autorizada");
    } else {
      const pts = existsSync(join(fluxoDir, "decisoes-pts.json")) ? json("decisoes-pts.json") : [], linha = d && pts.find((l) => l.id === d.prova.id);
      decisao = d && linha ? { resultado: d.resultado === "aprovar" ? "aprovada" : "rejeitada", commit: d.commit, por: linha.por, em: linha.decidido_em, prova: { tipo: "pts_decisao", id: linha.id } } : null;
    }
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
      parecer, decisao, autorizacao, historico,
      vinculo: { formato: VP.FORMATO, demanda: codigo, tarefa: dm.tarefa, pedido: ped.codigo, ordem_execucao: ex?.ordem ?? null, ramo: ex?.ramo ?? null, commit: ultima?.commit ?? null, base: lab.base,
        auditoria, versao: { contrato: VP.CONTRATO, tela_d7: versoes.tela_d7, maestro_d1: versoes.maestro_d1, adaptador: VERSAO, proposta: ultima?.n ?? 0 },
        integridade: { anterior_sha256: anterior?.sha256 ?? null, proposta_sha256: ultima?.sha256 ?? null, propostas: propostas.map((p) => p.sha256), previa_d8_manifesto: s.previas[codigo]?.manifesto_sha256 ?? null, selo: null },
        laboratorio: true, simulado: ["joana", "central", "desenvolvedor", "auditor", "previa", ...(d4 ? [] : ["decisao"])] },
    };
    if (!anterior) { l.anterior = undefined; delete l.anterior; }
    // com a Central do D4: a prévia que se decide é a APRESENTADA por ela (selo de 10 min, um uso). As telas têm de ser byte a byte as do D8.
    if (fluxo?.apresentar && ultima && (sit === "aguardando_renato" || (decisao?.resultado === "aprovada" && !autorizacao))) {
      const r = await fluxo.apresentar(codigo);
      if (r.ok) {
        const a = r.previa.apresentacao;
        if (a.telas.proposta !== ultima.html || (a.telas.anterior ?? null) !== (anterior?.html ?? null)) throw new RecusaLeitura("a tela apresentada pela Central não é a que o D8 gera do commit");
        l.apresentacao = { apresentacao: a.apresentacao, decisao: a.decisao, finalidade: a.finalidade, conteudo_sha256: a.conteudo_sha256, conteudo: a.conteudo, passkey: a.passkey };
      } else l.apresentacao_recusada = r.motivo;
    }
    l.vinculo.integridade.selo = await VP.selar(l);
    return l;
  }
  const api = { ler, VERSAO, conferir: VP.conferir }; ADAPTADORES.set(lab.dir, api); return api;
}

/**
 * CA-4 (parecer D3 9b43b2c): conferência do lado do SERVIDOR. NÃO confia na leitura recebida: relê a demanda AGORA pelo código e exige que
 * tudo o que a tela mostrou seja igual ao relido (propostas, telas, "antes", pedido, parecer, demanda), que a leitura tenha menos de 10 min,
 * que a demanda esteja aguardando o Renato e que haja parecer APROVADO da proposta vigente (o ler() já exige commit = ponta do ramo).
 * A decisão em si é registrada pela Central do D4 (DECISAO-MAESTRO/1), que relê de novo; esta conferência é a do D8 antes de levar a ela.
 */
export async function conferirNoServidor(l, { lab, adaptador = null, maxIdadeMs = 10 * 60e3, agora = Date.now() } = {}) {
  const ad = adaptador ?? ADAPTADORES.get(lab?.dir); if (!ad) throw new RecusaLeitura("o servidor não tem como reler esta demanda (adaptador do laboratório ausente)");
  const codigo = l?.demanda?.codigo; if (!codigo) throw new RecusaLeitura("leitura sem demanda");
  if (!(agora - Date.parse(l.lido_em) < maxIdadeMs)) throw new RecusaLeitura("leitura vencida (mais de 10 minutos): abra a prévia de novo");
  const r = await ad.ler(codigo), p = r.propostas.at(-1);
  if (r.ciclo.situacao !== "aguardando_renato") throw new RecusaLeitura(`a demanda não está aguardando o Renato (${r.ciclo.situacao})`);
  if (!p) throw new RecusaLeitura("a demanda não tem proposta");
  if (r.parecer?.resultado !== "APROVADO" || r.parecer.commit !== p.commit) throw new RecusaLeitura("não há parecer APROVADO da proposta vigente");
  const visto = (x) => VP.canonico({ demanda: x.demanda?.codigo, anterior: x.anterior ? { commit: x.anterior.commit, sha256: x.anterior.sha256, html: x.anterior.html } : null,
    propostas: (x.propostas || []).map((y) => ({ n: y.n, commit: y.commit, sha256: y.sha256, html: y.html })), pedido: x.pedido, parecer: x.parecer && { resultado: x.parecer.resultado, ordem: x.parecer.ordem, commit: x.parecer.commit } });
  const a = visto(l), b = visto(r);
  if (a !== b) { const campo = ["demanda", "anterior", "propostas", "pedido", "parecer"].find((k) => VP.canonico(JSON.parse(a)[k] ?? null) !== VP.canonico(JSON.parse(b)[k] ?? null)) || "conteúdo";
    throw new RecusaLeitura(`a leitura recebida não é a que o servidor relê agora (${campo})`); }
  await VP.conferir(l, { demanda: codigo });
  return r;
}
