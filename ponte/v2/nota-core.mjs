// Ponte v2 · ação "nota" com seq_esperada do agente (MAESTRO/1 etapa 2, ORD-20261216-W21J101Q; lacuna §8.1 do contrato).
//
// Antes: a ponte lia o proximo_seq da tarefa sozinha e IGNORAVA o seq_esperada do pedido — a regra P0.3 (M12, "leitura antes
// da escrita") não valia de ponta a ponta, porque a escrita sempre "ganhava" mesmo que o registro tivesse mudado desde a leitura
// do agente. Agora:
//   • pedido SEM seq_esperada  → comportamento antigo (compatível com os agentes de hoje);
//   • pedido COM seq_esperada  → a ponte lê a tarefa; se proximo_seq ≠ seq_esperada responde 409 SEM escrever nada (zero toques)
//     e devolve o proximo_seq atual para o agente ler de novo; se igual, grava com ESSE seq. O pts-hml confere de novo dentro
//     da transação (registrar_evento: p_seq <> t.seq + 1 → 409), então a corrida entre a leitura e a escrita também dá 409.
//   • seq_esperada inválido (não inteiro, < 1, > 1.000.000) → erro, nada é gravado.
// Puro: recebe o cliente `api` ({ chamar(metodo, rota, corpo) → { status, d } }); sem rede própria, testável com cliente falso.

export const SEQ_MAX = 1_000_000;

/** null quando ausente; número válido; ou lança (nada é gravado). */
export function seqDoPedido(v) {
  if (v === undefined || v === null) return null;
  if (!Number.isInteger(v) || v < 1 || v > SEQ_MAX) throw new Error("seq_esperada inválida (inteiro de 1 a 1.000.000)");
  return v;
}

/**
 * @param api     cliente da ponte (cliente(c) em executar.mjs)
 * @param p       pedido aberto { tarefa, texto, para?, seq_esperada? }
 * @param agente  agente do registro (c.agente)
 * @param agoraIso instante da escrita (injetável nos testes)
 */
export async function notaComSeq(api, p, agente, agoraIso = new Date().toISOString()) {
  const esperado = seqDoPedido(p.seq_esperada);
  const lida = await api.chamar("GET", "/pts/v1/tarefas/" + encodeURIComponent(p.tarefa));
  if (lida.status !== 200 || !Number.isInteger(lida.d?.proximo_seq)) return { status: lida.status === 200 ? 502 : lida.status, d: { erro: "tarefa ilegível; nada gravado", origem: "ponte" } };
  const atual = lida.d.proximo_seq;
  if (esperado !== null && esperado !== atual) {
    // P0.3: o registro mudou desde a leitura do agente → 409 local, nenhuma chamada de escrita
    return { status: 409, d: { erro: "seq_esperada desatualizada: ler de novo antes de escrever (nada gravado)", seq_esperada: esperado, proximo_seq: atual, origem: "ponte" } };
  }
  const seq = esperado ?? atual;
  const r = await api.chamar("POST", `/pts/v1/tarefas/${p.tarefa}/eventos`, { tarefa: p.tarefa, seq_esperada: seq, por: agente, em: agoraIso, evento: { tipo: "nota", para: p.para, texto: p.texto } });
  return r.status === 409 ? { ...r, d: { ...(r.d || {}), origem: "pts-hml", seq_esperada: seq } } : r;
}
