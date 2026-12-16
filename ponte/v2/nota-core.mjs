// Ponte v2 · escrita na tarefa SEMPRE com seq_esperada do agente (MAESTRO/1; E2-08 da nota 139, ORD-20261216-NWVPCRKW).
//
// Histórico: a ação "nota" lia o proximo_seq sozinha e gravava "às cegas"; a etapa 2 passou a respeitar o seq_esperada QUANDO
// vinha, mas pedido sem ele ainda gravava às cegas, e "entregar"/"relatorio" ignoravam o seq do agente. Agora (P0.3 de ponta a ponta):
//   • nota, entregar e relatorio EXIGEM seq_esperada (inteiro 1..1.000.000). Ausente ou inválido ⇒ erro, NADA é gravado
//     (nem nota, nem "recebido" na caixa, nem arquivo, nem evento);
//   • a ponte lê a tarefa; proximo_seq ≠ seq_esperada ⇒ 409 SEM escrita (zero toques) e devolve o proximo_seq atual para o
//     agente ler de novo; igual ⇒ a 1ª escrita usa ESSE seq e as seguintes (entregar/relatorio) encadeiam pelo seq_atual que
//     o pts-hml devolve — nunca por uma leitura própria da ponte;
//   • o pts-hml reconfere dentro da transação (registrar_evento: p_seq <> t.seq + 1 → 409), então a corrida também dá 409.
// Puro: recebe o cliente `api` ({ chamar(metodo, rota, corpo) → { status, d } }); sem rede própria, testável com cliente falso.

export const SEQ_MAX = 1_000_000;

/** número válido; ou lança (nada é gravado). E2-08: ausente também lança — não há mais escrita sem leitura do agente. */
export function seqDoPedido(v) {
  if (v === undefined || v === null) throw new Error("seq_esperada obrigatória: leia a tarefa e mande o proximo_seq lido (E2-08; nada gravado)");
  if (!Number.isInteger(v) || v < 1 || v > SEQ_MAX) throw new Error("seq_esperada inválida (inteiro de 1 a 1.000.000)");
  return v;
}

/**
 * Lê a tarefa e confere o seq do agente ANTES de qualquer escrita.
 * @returns { ok: true, t } | { ok: false, resposta: { status, d } }
 */
export async function exigirSeq(api, tarefa, seqEsperada) {
  const esperado = seqDoPedido(seqEsperada);
  const lida = await api.chamar("GET", "/pts/v1/tarefas/" + encodeURIComponent(tarefa));
  if (lida.status !== 200 || !Number.isInteger(lida.d?.proximo_seq)) return { ok: false, resposta: { status: lida.status === 200 ? 502 : lida.status, d: { erro: "tarefa ilegível; nada gravado", origem: "ponte" } } };
  const atual = lida.d.proximo_seq;
  if (esperado !== atual) return { ok: false, resposta: { status: 409, d: { erro: "seq_esperada desatualizada: ler de novo antes de escrever (nada gravado)", seq_esperada: esperado, proximo_seq: atual, origem: "ponte" } } };
  return { ok: true, t: lida.d };
}

/**
 * @param api     cliente da ponte (cliente(c) em executar.mjs)
 * @param p       pedido aberto { tarefa, texto, seq_esperada, para? }
 * @param agente  agente do registro (c.agente)
 * @param agoraIso instante da escrita (injetável nos testes)
 */
export async function notaComSeq(api, p, agente, agoraIso = new Date().toISOString()) {
  const x = await exigirSeq(api, p.tarefa, p.seq_esperada);
  if (!x.ok) return x.resposta;
  const seq = x.t.proximo_seq;
  const r = await api.chamar("POST", `/pts/v1/tarefas/${p.tarefa}/eventos`, { tarefa: p.tarefa, seq_esperada: seq, por: agente, em: agoraIso, evento: { tipo: "nota", para: p.para, texto: p.texto } });
  return r.status === 409 ? { ...r, d: { ...(r.d || {}), origem: "pts-hml", seq_esperada: seq } } : r;
}
