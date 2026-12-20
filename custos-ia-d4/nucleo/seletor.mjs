// Seleção de IA por complexidade, capacidade e custo (itens 4 e 5 da Demanda 20).
//
// Ordem de preferência, sempre explicada:
//   1. IA PRÓPRIA, se estiver HOMOLOGADA para o tipo e a complexidade da tarefa (custo marginal ≈ energia).
//   2. Entre as pagas capazes, a de MENOR custo máximo previsto para esta tarefa.
// Descartes: tipo não suportado, capacidade < complexidade, contexto pequeno, dado sensível fora da rota local,
// IA própria sem homologação. Nunca há troca silenciosa: cada descarte sai com o motivo.

import { complexidade, SAIDA_PADRAO, voltasPrevistas } from "./classificador.mjs";
import { custoTokensUsdMicro } from "./dinheiro.mjs";
import { homologada } from "./catalogo.mjs";

/** pior caso de uma tarefa num modelo pago, em micro-US$ (null para local) */
export function custoMaximoUsdMicro(modelo, tarefa) {
  if (!modelo.pago) return null;
  const voltas = voltasPrevistas(tarefa);
  const saida = Math.max(1, Math.floor(tarefa.max_tokens_saida || SAIDA_PADRAO[tarefa.tipo] || 2000));
  const ent0 = Math.max(0, Math.floor(tarefa.tokens_entrada_estimados || 0));
  let total = 0;
  for (let v = 0; v < voltas; v++) {
    const entrada = Math.min(modelo.contexto_max, ent0 + v * saida);   // cada volta reenvia o que já foi produzido
    total += custoTokensUsdMicro(modelo.preco, entrada, saida);
  }
  return total;
}

/**
 * → { complexidade, motivos_complexidade, candidatos:[{modelo, tipo:"propria"|"paga", custo_max_usd_micro, evidencia?}], descartes:[{id, motivo}] }
 */
export function candidatos(tarefa, catalogo, agora = new Date()) {
  const cx = complexidade(tarefa);
  const descartes = [], proprias = [], pagas = [];
  for (const m of catalogo) {
    if (!m.ativo) { descartes.push({ id: m.id, motivo: "desligada" }); continue; }
    if (!m.tipos.includes(tarefa.tipo)) { descartes.push({ id: m.id, motivo: `não faz "${tarefa.tipo}"` }); continue; }
    if (m.capacidade < cx.nivel) { descartes.push({ id: m.id, motivo: `capacidade ${m.capacidade} < complexidade ${cx.nivel}` }); continue; }
    if ((tarefa.tokens_entrada_estimados || 0) > m.contexto_max) { descartes.push({ id: m.id, motivo: `contexto ${m.contexto_max} pequeno para a entrada` }); continue; }
    if (tarefa.sensivel && m.rota !== "local") { descartes.push({ id: m.id, motivo: "dado sensível: só IA própria local (R-PTS-04)" }); continue; }
    if (m.rota === "local") {
      const h = homologada(m, tarefa.tipo, cx.nivel, agora);
      if (!h.ok) { descartes.push({ id: m.id, motivo: h.motivo }); continue; }
      proprias.push({ modelo: m, tipo: "propria", custo_max_usd_micro: 0, evidencia: h.evidencia });
    } else {
      pagas.push({ modelo: m, tipo: "paga", custo_max_usd_micro: custoMaximoUsdMicro(m, tarefa) });
    }
  }
  pagas.sort((a, b) => a.custo_max_usd_micro - b.custo_max_usd_micro || a.modelo.id.localeCompare(b.modelo.id));
  return { complexidade: cx.nivel, motivos_complexidade: cx.motivos, candidatos: [...proprias, ...pagas], descartes };
}

/** modelo pago de REFERÊNCIA para a economia: o que teria sido escolhido se a IA própria não existisse */
export function referenciaPaga(tarefa, catalogo, agora = new Date()) {
  return candidatos(tarefa, catalogo.filter((m) => m.rota !== "local"), agora).candidatos[0] ?? null;
}
