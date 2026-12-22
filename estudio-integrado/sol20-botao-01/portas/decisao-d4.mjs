// D8 · etapa 7 — DECISÃO pelo contrato DECISAO-MAESTRO/1 do D4 (@825bd24), na Central do D4 em laboratório (decisao-d4/central-d4-lab.mjs).
// O D8 não grava decisão por conta própria: só depois de 201 (ou 200 com repetida) da rota do D4, que relê commit, prévia e parecer.
// Espelho de laboratório: o que no real o Maestro do D1 grava na Central (ordem de execução concluída com ENTREGA e ordem de auditoria
// concluída com PARECER), aqui o D8 copia da Central simulada do piloto para a Central do D4, traduzindo só os nomes:
//   laboratorio/app-ficticio → rf-sistemas/solutions-estudio (projeto fictício "teste" do D4); laboratorio/pareceres → rf-sistemas/solutions-tests;
//   ramo entrega/<ordem do D8> ↔ entrega/<ordem do D4> (apelido lido pelo GitHub fictício). Executor e revisor: os fictícios do D4.
// Estado do espelho em <estado>/d4.json (vários processos sobre o mesmo laboratório usam o mesmo banco e o mesmo mapa).
import { readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { join } from "node:path";
import { abrirCentralD4, REPO_D4, PAR_D4, TELA, D4 } from "../decisao-d4/central-d4-lab.mjs";

const EXEC = "dev1-claude", AUD = "desenvolvedor-3", REVISOR = "revisor-auto";
const RE_ENT = /ENTREGA: repo=(\S+) ramo=(\S+) commit=([0-9a-f]{40})/, RE_PAR = /PARECER: (APROVADO|CORRIGIR) ordem=(ORD-\S+) commit=([0-9a-f]{40}) parecer=laboratorio\/pareceres@([0-9a-f]{40})\/(\S+) sha256=([0-9a-f]{64})/;
export const RESULTADO_D8 = { aprovada: "aprovada", rejeitada: "rejeitada", ajuste: "ajuste", publicada: "autorizada" };   // "publicada" na Central = AUTORIZAÇÃO registrada

export async function criarDecisaoD4({ dir, lab, banco, novo = true }) {
  const ARQ = join(dir, "d4.json");
  const ler = () => (existsSync(ARQ) ? JSON.parse(readFileSync(ARQ, "utf8")) : { banco, tarefas: {}, ordens: {}, espelhadas: [], apelidos: {} });
  const gravar = (m) => { writeFileSync(ARQ + ".tmp", JSON.stringify(m, null, 1)); renameSync(ARQ + ".tmp", ARQ); };
  if (!novo && existsSync(ARQ)) banco = ler().banco;
  const C = await abrirCentralD4({ lab, banco, novo, apelidos: () => ler().apelidos });
  if (novo) gravar({ ...ler(), banco });
  let n = 0;
  const emitir = async (para, tipo, texto, tarefa) => {
    const id = "ORD-" + new Date().toISOString().slice(0, 10).replace(/-/g, "") + "-" + (Date.now().toString(16).slice(-5) + (++n).toString(16).padStart(3, "0")).toUpperCase();
    const r = await C.js(`select public.pts_central('emitir', ${C.lit({ conferida: true, origem: "joana_mcp", humano: "joana", assinatura: {}, ord: { versao: "ORD/1", ordem_id: id, emissor: "joana", chave_id: "j1", classe: "hml_baixo_risco", para, tipo, tarefa, texto, emitida_em: new Date().toISOString(), expira_em: new Date(Date.now() + 18e6).toISOString() } })})`);
    if (r.status !== 201) throw new Error("Central do D4 recusou a ordem: " + JSON.stringify(r)); return id;
  };
  const concluir = async (codigo, detalhe) => { const r = await C.js(`select public.pts_central('fase', jsonb_build_object('codigo','${codigo}','emissor',(select cc.emissor from pts_hml.ordens o join pts_hml.canais cc on cc.agente = o.para where o.ordem_id = '${codigo}'),'fase','conclusao','detalhe',$d$${detalhe}$d$,'sessao','lab-d8'))`); if (r.status !== 201) throw new Error("Central do D4 recusou a conclusão: " + JSON.stringify(r)); };
  const evento = async (tarefa, por, dados) => { let u; for (const em of (await C.sql(`select id from pts_hml.emissores where '${por}' = any(agentes)`)).split("\n")) { u = await C.js(`select pts_hml.registrar_evento('${em}','${tarefa}',(select seq+1 from pts_hml.tarefas where id='${tarefa}'),'${por}',now(),${C.lit(dados)},null)`); if (u.status === 201) return u; } return u; };
  const estado = (t) => C.sql(`select estado from pts_hml.tarefas where id='${t}'`);
  /** executada → teste → aguardando_aprovacao, como o executor e o revisor fictícios do D4 fazem (só quando a tarefa está "atribuida") */
  async function ate(t) {
    if ((await estado(t)) !== "atribuida") return;
    for (const [por, e] of [[EXEC, "em_execucao"], [EXEC, "executada"], [REVISOR, "em_teste"], [REVISOR, "aguardando_aprovacao"]]) {
      if (e === "aguardando_aprovacao") for (const x of [{ tipo: "teste", testes: { resultado: "aprovado" } }, { tipo: "evidencia", evidencia: { ref: "laboratorio-d8", sha256: "0".repeat(64) } }]) await evento(t, por, x);
      const r = await evento(t, por, { tipo: "estado", estado: e }); if (r?.status !== 201) throw new Error(`Central do D4: ${e} recusado: ${JSON.stringify(r)}`);
    }
  }
  /** cria a tarefa do D4 da demanda (uma vez) e copia as conclusões que ainda não foram copiadas, na ordem em que aconteceram */
  async function sincronizar({ tarefa, demanda, painel }) {
    let m = ler();
    if (!m.tarefas[tarefa]) { const r = await C.js(`select public.pts_hml_joana('criar', ${C.lit({ titulo: `${demanda} (laboratório D8)`, projeto: "teste", executor: EXEC, revisor: REVISOR })})`); if (r.status !== 201) throw new Error("Central do D4 não criou a tarefa: " + JSON.stringify(r)); m.tarefas[tarefa] = r.tarefa; m.demandas = { ...(m.demandas || {}), [tarefa]: demanda }; gravar(m); }
    const t = m.tarefas[tarefa], concl = painel.ordens.filter((o) => o.tarefa === tarefa && o.estado === "concluida")
      .map((o) => ({ o, c: o.atividade.filter((a) => a.fase === "conclusao").pop() })).sort((a, b) => a.c.em.localeCompare(b.c.em) || a.o.codigo.localeCompare(b.o.codigo));
    let ultimo = null;
    for (const { o, c } of concl) {
      m = ler(); if (m.espelhadas.includes(o.codigo)) { ultimo = o; continue; }
      const id = await emitir(o.tipo === "auditar" ? AUD : EXEC, o.tipo, `[finalidade: ${o.tipo}-${o.codigo}] espelho de ${o.codigo} (laboratório D8)`, t);
      let det = c.detalhe; const e = det.match(RE_ENT), p = det.match(RE_PAR);
      if (o.tipo !== "auditar" && e) { det = det.replace(RE_ENT, `ENTREGA: repo=${REPO_D4} ramo=entrega/${id.toLowerCase()} commit=${e[3]}`); m.apelidos[`${REPO_D4}|entrega/${id.toLowerCase()}`] = e[2]; }
      if (o.tipo === "auditar" && p) det = det.replace(RE_PAR, `PARECER: ${p[1]} ordem=${id} commit=${p[3]} parecer=${PAR_D4}@${p[4]}/${p[5]} sha256=${p[6]}`);
      m.ordens[o.codigo] = id; m.espelhadas.push(o.codigo); gravar(m);
      await concluir(id, det); ultimo = o;
    }
    if (ultimo?.tipo === "auditar" && /PARECER: APROVADO/.test(ultimo.atividade.filter((a) => a.fase === "conclusao").pop().detalhe)) await ate(t);
    return t;
  }
  const tarefaD4 = (tarefa) => ler().tarefas[tarefa] || null;
  const usar = (f) => async (...a) => f(...a);   // (um banco por laboratório; a sessão é a do Renato fictício, salvo pedido)
  return {
    origem: "componente_real_laboratorio", componente: `rota DECISAO-MAESTRO/1 + SQL do D4 @${D4.commit} (Postgres descartável; GitHub = git local; passkey e sessão fictícias)`,
    banco, central: C, sincronizar, tarefaD4,
    apresentar: usar(async ({ tarefa, demanda, painel, sessao }) => { const t = await sincronizar({ tarefa, demanda, painel }); return C.pede("maestro/apresentar", { tarefa: t, demanda, tela: TELA, largura: 1280 }, { sessao }); }),
    /** corpo: o envio montado pela tela (navegador); sem ele, o D8 monta com o módulo do D4 e a passkey fictícia */
    decidir: usar(async ({ apresentacao, tipo, chave, texto = "", valores, sessao = "renato", corpo }) => {
      const b = corpo ?? await C.cliente.montarDecisao({ apresentacao, tipo, texto, valores, chave, assinar: async (x) => C.assinarPasskey(x) });
      return C.pede("maestro/decisoes", b, { sessao });
    }),
    conferir: usar(async ({ tarefa }) => { const t = tarefaD4(tarefa); return t ? C.pede("maestro/conferir", { tarefa: t }) : { st: 404, erro: "sem tarefa na Central" }; }),
    /** comprovação (D4 @f977c0e, ESTADOS.md): a Central lê o "GitHub" do laboratório e só marca "publicada" se o commit AUTORIZADO está no main */
    publicacao: usar(async ({ tarefa }) => { const t = tarefaD4(tarefa); return t ? C.pede("maestro/publicacao", { tarefa: t }) : { st: 404, erro: "sem tarefa na Central" }; }),
    situacao: usar(async ({ tarefa }) => { const t = tarefaD4(tarefa); return t ? C.pede("maestro/situacao?tarefa=" + t, null, { metodo: "GET" }) : null; }),
    assinar: (corpo) => C.assinarPasskey(corpo),
    /** linhas de decisão no formato que o FS-9 do D1 lê, com a tarefa do fluxo (só decisões tomadas) */
    async linhas() {
      const m = ler(), out = [];
      for (const [tarefa, t] of Object.entries(m.tarefas)) {
        const s = await C.pede("maestro/situacao?tarefa=" + t, null, { metodo: "GET" });
        for (const d of s.decisoes || []) if (d.em && d.resultado) out.push({ id: d.id, tarefa, tarefa_d4: t, motivo: d.motivo, decisao: d.resultado, por: d.por, decidido_em: d.em, commit: d.commit, previa_sha256: d.previa_sha256, conteudo_sha256: d.conteudo_sha256, vigente: d.vigente, motivo_invalida: d.motivo_invalida });
      }
      return out;
    },
    // compatibilidade com o contrato antigo da porta (registrar síncrono): no D4 não existe registrar sem apresentação e passkey
    registrar() { throw new Error("DECISAO-MAESTRO/1: decisão só pela rota do D4 (apresentar + decidir com passkey)"); },
  };
}
