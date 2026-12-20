// D4 · DEV102 (segunda missão) · Entregas 2 e 3 — o "próximo passo" da Joana numa tarefa, derivado SÓ do histórico de ordens.
// Por que: a Joana (ChatGPT) perde o contexto entre conversas; se o passo seguinte é calculado do banco a cada vez, uma Joana nova
// retoma exatamente de onde a anterior parou (continuidade), e repetir o cálculo nunca gera ordem duplicada (idempotência).
// Não emite nada: devolve a ação sugerida com os campos da ordem; quem assina e emite continua sendo ordem_emitir.
//
// Ciclo (uma tarefa, rodadas 1..N):
//   1 Joana → D1  executar                  [finalidade: execucao]
//   2 D1 conclui (fase conclusao)           → 3 Joana → D3 auditar   [finalidade: auditoria-N]
//   4 D3 conclui com o parecer no detalhe:  "PARECER: APROVADO …" → fim (levar ao Renato)
//                                           "PARECER: CORRIGIR …" → 5 Joana → D1 executar [finalidade: correcao-N]
//   6 D1 conclui a correção                 → volta ao 3 com a rodada N+1 (nova revisão)
// Ordem viva da etapa → aguardar (ou, se vencida/impedida/superada, o que fazer). Sem parecer reconhecível → pedir decisão.
// deno-lint-ignore-file no-explicit-any
import { classificarFila, finalidadeDe } from "../fila/classificar.mjs";

export const D1 = "dev1-claude", D3 = "desenvolvedor-3", MAX_RODADAS = 3;
const RE_PARECER = /^\s*PARECER:\s*(APROVADO|CORRIGIR)\b/i;
export function lerParecer(detalhe) {
  const m = typeof detalhe === "string" ? detalhe.match(RE_PARECER) : null;
  return m ? m[1].toUpperCase() : null;
}
const conclusao = (o) => (Array.isArray(o.atividade) ? o.atividade : []).filter((a) => a?.fase === "conclusao").pop() || null;

/**
 * @param {any} painel retorno de pts_central('painel')
 * @param {string} tarefa TSK-…
 * @param {Date} agora
 * @returns {{ etapa: string, rodada: number, acao: string, ordem?: any, referencia?: string|null, motivo: string, historico: any[] }}
 */
export function proximoPasso(painel, tarefa, agora = new Date(), opc = {}) {
  const max = opc.maxRodadas ?? MAX_RODADAS;
  const fila = classificarFila(painel, agora, opc);
  const cat = new Map(fila.itens.map((i) => [i.codigo, i]));
  const ordens = (Array.isArray(painel?.ordens) ? painel.ordens : []).filter((o) => o?.tarefa === tarefa && o.tipo !== "controle")
    .sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
  // etapas do ciclo, na ordem: só contam ordens da Joana para D1 (executar) e D3 (auditar) desta tarefa
  const passos = ordens.filter((o) => (o.para === D1 && o.tipo === "executar") || (o.para === D3 && o.tipo === "auditar"))
    .map((o) => ({ o, c: cat.get(o.codigo), fin: finalidadeDe(o) }));
  const historico = passos.map(({ o, c, fin }) => ({ codigo: o.codigo, para: o.para, finalidade: fin, estado: o.estado, categoria: c?.categoria,
    parecer: o.para === D3 && o.estado === "concluida" ? lerParecer(conclusao(o)?.detalhe) : undefined }));
  const res = (etapa, rodada, acao, motivo, extra = {}) => ({ tarefa, etapa, rodada, acao, motivo, historico, ...extra });
  const emitir = (para, tipo, fin, rodada, etapa, motivo, ref = null) => res(etapa, rodada, "emitir", motivo,
    { ordem: { para, tipo, tarefa, texto: `[finalidade: ${fin}] ` }, referencia: ref });

  // a etapa atual é a da última ordem do ciclo que NÃO está vencida, superada ou duplicada (essas não andam o ciclo)
  const validos = passos.filter(({ c }) => !["vencida", "superada", "duplicada"].includes(c?.categoria));
  const ultimo = validos[validos.length - 1];
  const rodada = Math.max(1, passos.filter(({ o, fin }) => o.para === D3 && /^auditoria-\d+$/.test(fin) && o.estado === "concluida").length + (ultimo?.o.para === D3 && ultimo.o.estado !== "concluida" ? 1 : 0));
  if (!ultimo) {
    const venc = passos.filter(({ c }) => c?.categoria === "vencida").pop();
    return emitir(D1, "executar", "execucao", 1, "1-emitir-d1", venc ? `a ordem ${venc.o.codigo} venceu sem ser acionada: nova ordem` : "tarefa sem ordem de execução");
  }
  const { o, c } = ultimo;
  if (c?.categoria === "impedida") return res("bloqueada", rodada, "resolver_impedimento", `ordem ${o.codigo} impedida: ${c.motivo}`, { referencia: o.codigo,
    opcoes: ["ordem_retomar (se o impedimento foi resolvido)", "pts_pedir_decisao (se depende do Renato)"] });
  if (o.estado !== "concluida") {
    const quem = o.para === D1 ? "D1" : "D3";
    // recuperação (3ª missão): pendente válida que a Central pode acionar agora (emitida antes da janela, adiada, ou o coordenador caiu
    // entre emitir e acionar) → retomar a MESMA ordem, nunca emitir outra
    const ret = Array.isArray(opc.retomaveis) ? opc.retomaveis.find((x) => x.codigo === o.codigo) : null;
    if (c?.categoria === "pendente_valida" && ret?.pode_retomar) return res(o.para === D1 ? "2-aguardar-d1" : "4-aguardar-d3", rodada, "retomar", `a ordem ${o.codigo} está pendente e pode ser acionada agora: retomar (não emitir outra)`, { referencia: o.codigo, id: ret.id });
    if (c?.parada) return res("sessao-parada", rodada, "pedir_decisao", `${quem} recebeu ${o.codigo} e não registra fase desde ${c.sem_fase_desde}: sessão possivelmente perdida (cancelar e reemitir é decisão humana)`, { referencia: o.codigo });
    return res(o.para === D1 ? "2-aguardar-d1" : "4-aguardar-d3", rodada, "aguardar", `${quem} com a ordem ${o.codigo} (${c?.categoria}${c?.aguarda?.length ? ": aguarda " + c.aguarda.join(", ") : ""})`, { referencia: o.codigo });
  }
  if (o.para === D1) {   // D1 concluiu (execução ou correção) → nova auditoria
    const n = passos.filter(({ o: x, fin }) => x.para === D3 && /^auditoria-\d+$/.test(fin) && x.estado === "concluida").length + 1;
    if (n > max) return res("limite", n, "pedir_decisao", `já foram ${max} rodadas de auditoria: levar ao Renato`, { referencia: o.codigo });
    return emitir(D3, "auditar", `auditoria-${n}`, n, "3-encaminhar-d3", `D1 concluiu ${o.codigo}: encaminhar ao D3 (rodada ${n})`, o.codigo);
  }
  const det = conclusao(o)?.detalhe, parecer = lerParecer(det);   // D3 concluiu
  if (parecer === "APROVADO") return res("fim-aprovado", rodada, "levar_ao_renato", `D3 aprovou em ${o.codigo}: a decisão final é do Renato`, { referencia: o.codigo });
  if (parecer === "CORRIGIR") {
    if (rodada >= max) return res("limite", rodada, "pedir_decisao", `D3 pediu correção na rodada ${rodada} (máximo ${max}): levar ao Renato`, { referencia: o.codigo });
    return emitir(D1, "executar", `correcao-${rodada}`, rodada, "5-devolver-d1", `D3 pediu correção em ${o.codigo}: devolver ao D1`, o.codigo);
  }
  return res("parecer-ilegivel", rodada, "pedir_decisao", `a conclusão de ${o.codigo} não começa com "PARECER: APROVADO" nem "PARECER: CORRIGIR"`, { referencia: o.codigo });
}

/** texto completo da ordem sugerida (a Joana pode acrescentar; a marca de finalidade fica no início para a trava de duplicidade) */
export function textoDaOrdem(passo, corpo) {
  return passo.ordem.texto + corpo + (passo.referencia ? ` (referência: ${passo.referencia})` : "");
}
