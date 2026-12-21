// Maestro fase 3 · situação da demanda ao longo do ciclo e encerramento (D1, 21/12/2026). SÓ CÁLCULO.
// A autoridade sobre o ciclo de uma tarefa é o "próximo passo" do D4 (autonomia-d4/coordenacao/proximo-passo.mjs, V-1..V-6),
// injetado em dep.proximoPasso. Aqui o Maestro só traduz o passo na situação da demanda e decide o ENCERRAMENTO, que exige:
//   F-1 aprovação independente: o passo do D4 é "fim-aprovado" (PARECER: APROVADO vinculado à ordem e ao commit da entrega)
//   F-2 decisão do Renato registrada para ESSA referência (a ordem auditar aprovada) e para ESSE commit
//   F-3 o commit aprovado pelo Renato é o mesmo que o D3 auditou (a entrega mais recente do D1 — V-4 do D4)
// Sem os três, a demanda não encerra. O D3 nunca encerra sozinho (H-6 do D4: APROVADO só leva ao Renato).

// FS-6 (parecer D3 sobre 63a50e3): o leitor V-1 do D4 aceita o que E-2..E-7 recusam. Sem mexer no arquivo do D4 (responsabilidade
//   dele), proximoPassoConferido() roda o passo do D4 e, se ele andou com base numa entrega FORA do padrão, devolve pedir_decisao.
//   A correção na origem é a PROPOSTA-D4-V1.diff (o D4 decide aplicar) ou a trava SQL na Central (o Renato decide aplicar).
// FS-9: a decisão do Renato só conta com PROVA verificável (dep.verificarDecisao); sem verificador, nada encerra (falha fechada).
//   verificarDecisaoPTS() é o verificador do piloto: a linha da decisão na PTS (pts_hml.decisoes), registrada pelo pts_hml.decidir.
export const VERSAO = "MAESTRO-CICLO/2";
const D1 = "dev1-claude";
const ANTES_DA_ENTREGA = new Set(["1-emitir-d1", "2-aguardar-d1", "historico-incompleto", "bloqueada", "sessao-parada"]);

/** FS-6: o passo do D4, mais a conferência E-1..E-7 da entrega em que ele se apoia */
export function proximoPassoConferido(painel, tarefa, agora, opc, dep) {
  const p = dep.proximoPasso(painel, tarefa, agora, opc);
  if (ANTES_DA_ENTREGA.has(p.etapa) || p.etapa === "entrega-sem-vinculo") return p;
  const ult = (painel?.ordens || []).filter((o) => o.tarefa === tarefa && o.para === D1 && o.tipo === "executar" && o.estado === "concluida").sort((a, b) => (a.id ?? 0) - (b.id ?? 0)).pop();
  if (!ult) return p;
  const det = (ult.atividade || []).filter((a) => a.fase === "conclusao").map((a) => a.detalhe || "").pop() ?? "";
  const conf = dep.conferirConclusao(det, dep, { escopo: opc.escopo, ordem: ult.codigo, pontas: opc.pontas });
  if (conf.ok) return { ...p, entrega_conferida: conf.entrega };
  return { ...p, etapa: "entrega-fora-do-padrao", acao: "pedir_decisao", referencia: ult.codigo, passo_do_d4: p.etapa,
    motivo: `a entrega de ${ult.codigo} não passa no padrão ENTREGA (${conf.erros.join("; ")}): o D4 seguiria para "${p.etapa}", o Maestro segura e leva à Joana` };
}

/**
 * Verificador do piloto (FS-9): a decisão carrega prova { tipo: "pts_decisao", id } e a linha correspondente da PTS precisa ser
 * da MESMA tarefa, motivo "aprovacao", decidida por "renato.couto" com o resultado declarado, DEPOIS da aprovação independente.
 * @param linhas  linhas de pts_hml.decisoes lidas (só leitura) — id, tarefa, motivo, decisao, por, decidido_em
 */
export function verificarDecisaoPTS(linhas, opc = {}) {
  const quem = opc.renato ?? "renato.couto";
  return (d, ctx) => {
    if (d?.prova?.tipo !== "pts_decisao") return { ok: false, motivo: "decisão sem prova (pts_decisao)" };
    const l = (linhas || []).find((x) => String(x.id) === String(d.prova.id));
    if (!l) return { ok: false, motivo: `decisão PTS ${d.prova.id} não encontrada na leitura` };
    if (l.tarefa !== ctx.tarefa) return { ok: false, motivo: `decisão PTS ${l.id} é da tarefa ${l.tarefa}, não de ${ctx.tarefa}` };
    if (l.motivo !== "aprovacao") return { ok: false, motivo: `decisão PTS ${l.id} é de ${l.motivo}, não de aprovação` };
    if (l.por !== quem) return { ok: false, motivo: `decisão PTS ${l.id} foi tomada por ${l.por}, não pelo Renato` };
    const esperado = d.resultado === "aprovar" ? "aprovada" : "rejeitada";
    if (l.decisao !== esperado) return { ok: false, motivo: `decisão PTS ${l.id} diz ${l.decisao}, não ${esperado}` };
    if (!(Date.parse(l.decidido_em) >= Date.parse(ctx.aprovado_em))) return { ok: false, motivo: `decisão PTS ${l.id} (${l.decidido_em}) é anterior à aprovação independente (${ctx.aprovado_em})` };
    return { ok: true, motivo: `decisão PTS ${l.id} de ${l.por} em ${l.decidido_em}` };
  };
}
const SITUACAO = {
  "1-emitir-d1": "pendente", "2-aguardar-d1": "em_execucao", "3-encaminhar-d3": "entregue_aguardando_auditoria", "conferir-autoria": "entregue_aguardando_auditoria",
  "4-aguardar-d3": "em_auditoria", "conferir-autenticidade": "em_auditoria", "5-devolver-d1": "em_correcao", "fim-aprovado": "aprovada_pelo_auditor",
};

/** situação da demanda a partir do passo do D4 (o que não está mapeado é decisão humana) */
export function situacaoDaDemanda(passo) {
  return SITUACAO[passo.etapa] ?? "em_decisao";
}

/** commit auditado na aprovação: o da linha AUDITAR ENTREGA da ordem auditar aprovada (V-2), lida pelo leitor do D4 */
function commitAprovado(passo, dep, painel) {
  const o = (painel?.ordens || []).find((x) => x.codigo === passo.referencia);
  return o ? dep.lerAuditar(o.texto)?.commit ?? null : null;
}

/**
 * @param demanda {id, tarefa, ...}
 * @param passo   resultado de dep.proximoPasso(painel, tarefa, agora, opc)
 * @param decisoes [{ demanda, referencia, commit, resultado: "aprovar"|"rejeitar", por, em }]
 * @param painel   o mesmo painel usado no passo (para ler a linha AUDITAR ENTREGA da ordem aprovada)
 */
export function encerrar(demanda, passo, decisoes, dep, painel) {
  const sit = situacaoDaDemanda(passo);
  if (passo.etapa !== "fim-aprovado" || passo.acao !== "levar_ao_renato")   // F-1
    return { ...demanda, situacao: sit, encerrada: false, motivo: `sem aprovação independente: etapa ${passo.etapa} (${passo.motivo})` };
  const commit = commitAprovado(passo, dep, painel);
  const d = (decisoes || []).filter((x) => x.demanda === demanda.id && x.por === "renato").pop();
  const aud = (painel?.ordens || []).find((x) => x.codigo === passo.referencia);
  const aprovado_em = (aud?.atividade || []).filter((a) => a.fase === "conclusao").map((a) => a.em).pop();
  if (!d) return { ...demanda, situacao: "aguardando_renato", encerrada: false, motivo: `D3 aprovou em ${passo.referencia}; falta a decisão do Renato` };
  if (d.referencia !== passo.referencia) return { ...demanda, situacao: "em_decisao", encerrada: false, motivo: `a decisão do Renato cita ${d.referencia}, mas a aprovação independente é ${passo.referencia}` };   // F-2
  if (!commit || d.commit !== commit) return { ...demanda, situacao: "em_decisao", encerrada: false, motivo: `a decisão do Renato é sobre ${String(d.commit).slice(0, 7)}, mas o D3 auditou ${String(commit).slice(0, 7)}` };   // F-3
  const v = dep.verificarDecisao ? dep.verificarDecisao(d, { tarefa: demanda.tarefa, referencia: passo.referencia, commit, aprovado_em }) : { ok: false, motivo: "sem verificador de prova da decisão" };   // FS-9
  if (!v.ok) return { ...demanda, situacao: "aguardando_renato", encerrada: false, motivo: `decisão do Renato sem prova válida: ${v.motivo}` };
  if (d.resultado !== "aprovar") return { ...demanda, situacao: "em_decisao", encerrada: false, motivo: `Renato ${d.resultado} em ${d.em}` };
  return { ...demanda, situacao: "encerrada", encerrada: true, encerrada_em: d.em,
    trilha: { aprovacao_independente: passo.referencia, commit, decisao_renato: d.em, prova: v.motivo }, motivo: `aprovada pelo D3 em ${passo.referencia} e pelo Renato em ${d.em}` };
}
