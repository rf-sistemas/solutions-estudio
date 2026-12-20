// Complexidade da tarefa (1..5), determinística e explicável: cada ponto somado tem um motivo legível.
// Não usa IA para classificar (classificar com IA paga já seria gasto). A tabela é a proposta inicial; a calibração
// vem da comparação entre a complexidade prevista e o resultado real (reprovação, retrabalho) registrada no livro.

const BASE = {
  classificacao: 1, ficha_triagem: 1, resumo: 1,
  conteudo: 2, analise: 2, teste: 2, revisao: 3, outro: 3,
  auditoria: 4, desenvolvimento: 4,
};

/**
 * tarefa: { tipo, tokens_entrada_estimados, requer_codigo, requer_ferramentas, criticidade: "baixa"|"normal"|"alta",
 *           reprovacoes_anteriores }
 * → { nivel, motivos[] }
 */
export function complexidade(tarefa) {
  const motivos = [];
  if (!(tarefa?.tipo in BASE)) throw new Error(`tipo de tarefa desconhecido: ${tarefa?.tipo}`);
  let n = BASE[tarefa.tipo]; motivos.push(`tipo ${tarefa.tipo} = ${n}`);
  const tok = Number(tarefa.tokens_entrada_estimados) || 0;
  if (tok > 6000) { n += 1; motivos.push(`entrada grande (${tok} tokens) +1`); }
  if (tok > 60000) { n += 1; motivos.push(`entrada muito grande (${tok} tokens) +1`); }
  if (tarefa.requer_codigo && n < 4) { n += 1; motivos.push("altera código +1"); }
  if (tarefa.requer_ferramentas) { n += 1; motivos.push("usa ferramentas (várias voltas) +1"); }
  if (tarefa.criticidade === "alta") { n += 1; motivos.push("criticidade alta +1"); }
  const r = Number(tarefa.reprovacoes_anteriores) || 0;
  if (r > 0) { n += 1; motivos.push(`já reprovada ${r}× (sobe de nível para não repetir o erro) +1`); }
  const nivel = Math.max(1, Math.min(5, n));
  if (nivel !== n) motivos.push(`limitado a ${nivel}`);
  return { nivel, motivos };
}

/** tokens de saída previstos por tipo (pior caso usado na reserva quando a tarefa não informa max_tokens) */
export const SAIDA_PADRAO = { classificacao: 200, ficha_triagem: 400, resumo: 800, conteudo: 1500, analise: 2000, teste: 3000,
  revisao: 3000, outro: 2000, auditoria: 4000, desenvolvimento: 8000 };

/** voltas previstas (chamadas por tarefa). O Motor do Estúdio chega a 60 voltas de até 8.000 tokens: o pior caso tem de contar isso. */
export function voltasPrevistas(tarefa) {
  if (!tarefa.requer_ferramentas) return 1;
  return Math.max(1, Math.min(60, Math.floor(Number(tarefa.voltas_max) || 12)));
}
