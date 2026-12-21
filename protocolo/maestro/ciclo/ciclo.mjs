// Maestro fase 3 · situação da demanda ao longo do ciclo e encerramento (D1, 21/12/2026). SÓ CÁLCULO.
// A autoridade sobre o ciclo de uma tarefa é o "próximo passo" do D4 (autonomia-d4/coordenacao/proximo-passo.mjs, V-1..V-6),
// injetado em dep.proximoPasso. Aqui o Maestro só traduz o passo na situação da demanda e decide o ENCERRAMENTO, que exige:
//   F-1 aprovação independente: o passo do D4 é "fim-aprovado" (PARECER: APROVADO vinculado à ordem e ao commit da entrega)
//   F-2 decisão do Renato registrada para ESSA referência (a ordem auditar aprovada) e para ESSE commit
//   F-3 o commit aprovado pelo Renato é o mesmo que o D3 auditou (a entrega mais recente do D1 — V-4 do D4)
// Sem os três, a demanda não encerra. O D3 nunca encerra sozinho (H-6 do D4: APROVADO só leva ao Renato).

export const VERSAO = "MAESTRO-CICLO/1";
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
  if (!d) return { ...demanda, situacao: "aguardando_renato", encerrada: false, motivo: `D3 aprovou em ${passo.referencia}; falta a decisão do Renato` };
  if (d.referencia !== passo.referencia) return { ...demanda, situacao: "em_decisao", encerrada: false, motivo: `a decisão do Renato cita ${d.referencia}, mas a aprovação independente é ${passo.referencia}` };   // F-2
  if (!commit || d.commit !== commit) return { ...demanda, situacao: "em_decisao", encerrada: false, motivo: `a decisão do Renato é sobre ${String(d.commit).slice(0, 7)}, mas o D3 auditou ${String(commit).slice(0, 7)}` };   // F-3
  if (d.resultado !== "aprovar") return { ...demanda, situacao: "em_decisao", encerrada: false, motivo: `Renato ${d.resultado} em ${d.em}` };
  return { ...demanda, situacao: "encerrada", encerrada: true, encerrada_em: d.em,
    trilha: { aprovacao_independente: passo.referencia, commit, decisao_renato: d.em }, motivo: `aprovada pelo D3 em ${passo.referencia} e pelo Renato em ${d.em}` };
}
