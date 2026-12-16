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

/**
 * R-01 (nota 141 do D3, ORD-20261216-Y0LRK9VL): preparo da ação "entregar" — igualdade EXATA do seq, mesmo com item na caixa.
 * No SQL (pts_hml_v3, op 'recebido') o "recebido" só atualiza pts_hml.caixa; NÃO grava evento e NÃO avança o seq da tarefa.
 * Por isso não existe mais a tolerância "proximo_seq = seq_esperada + 1 quando há item": qualquer diferença é evento alheio ⇒ 409.
 *   1. exigirSeq (lê a tarefa; diferente ⇒ 409 com ZERO escritas);
 *   2. conferirTarefa(t) opcional (estado/executor) ANTES de qualquer escrita — se lançar, nada é gravado;
 *   3. lê a caixa e marca "recebido" (só a caixa);
 *   4. relê a tarefa: proximo_seq tem de ser EXATAMENTE seq_esperada, senão 409 sem nenhum evento na tarefa.
 * A partir daí as escritas usam seq_esperada e encadeiam pelo seq_atual do pts-hml, que reconfere na transação (corrida ⇒ 409).
 * @returns { ok: true, t, item } | { ok: false, resposta: { status, d }, item? }
 */
export async function receberEConferir(api, tarefa, seqEsperada, { conferirTarefa, log = () => {}, agoraIso = () => new Date().toISOString() } = {}) {
  const pre = await exigirSeq(api, tarefa, seqEsperada);
  if (!pre.ok) return pre;
  if (conferirTarefa) conferirTarefa(pre.t);
  const cx = await api.chamar("GET", "/pts/v1/caixa");
  const item = (cx?.d?.itens || []).find((i) => i.tarefa === tarefa && ["executar", "corrigir"].includes(i.motivo)) || null;
  if (item) { const rr = await api.chamar("POST", `/pts/v1/caixa/${item.id}/recebido`, { item: item.id, em: agoraIso() }); log(`item ${item.id} (${item.motivo}) recebido → ${rr.status}`); }
  const lida = await api.chamar("GET", "/pts/v1/tarefas/" + encodeURIComponent(tarefa));
  const atual = lida?.status === 200 && Number.isInteger(lida.d?.proximo_seq) ? lida.d.proximo_seq : null;
  if (atual !== seqEsperada) return { ok: false, item, resposta: { status: 409, d: { erro: "a tarefa mudou depois da leitura do agente: nenhum evento gravado (o \"recebido\" só toca a caixa, não o seq)", seq_esperada: seqEsperada, proximo_seq: atual, origem: "ponte" } } };
  if (conferirTarefa) conferirTarefa(lida.d);
  return { ok: true, t: lida.d, item };
}
