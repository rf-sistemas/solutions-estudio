// RASCUNHO (fase F5 do PLANO-INTEGRACAO.md) — NÃO APLICADO. Mostra ao dono do Motor (D1) como envolver a chamada à
// Anthropic do `supabase/functions/estudio-motor/index.ts` com a reserva do `custos_ia` (sql/custos_ia_proposta.sql).
// Sem reserva aceita, a chamada paga não acontece. O arquivo do Motor não foi alterado.

type Quem = { funcionario: string; projeto: string; cliente: string; demanda?: string; ordem?: string; autorizacao: string };
type Preco = { entrada: number; saida: number; cache_ler?: number; cache_gravar?: number };   // US$ por milhão (tabela ia_precos)

/** pior caso de UMA volta: entrada ≤ bytes UTF-8 do corpo (1 token ≥ 1 byte) + saída ≤ max_tokens; em micro-R$ */
export function piorCasoVoltaMicroBrl(corpo: { max_tokens: number }, p: Preco, ptax: number): number {
  const bytes = new TextEncoder().encode(JSON.stringify(corpo)).length;
  const usdMicro = Math.ceil(bytes * Math.max(p.entrada, p.cache_gravar ?? p.entrada) + corpo.max_tokens * p.saida);
  return Math.ceil(usdMicro * ptax);
}

/** substitui `await claude(corpo, pedido)` no laço de voltas do Motor */
export async function claudeComOrcamento(sb: any, claude: (c: any, p: number) => Promise<any>, corpo: any, pedido: number,
                                         quem: Quem, preco: Preco, ptax: number) {
  const pior = piorCasoVoltaMicroBrl(corpo, preco, ptax);
  const dims = { ia: corpo.model, provedor: "anthropic", rota: "externo", ...quem, ordem: quem.ordem ?? `pedido-${pedido}` };
  const { data: r, error } = await sb.schema("custos_ia").rpc("reservar", { p: dims, p_valor: pior });
  if (error || !r?.ok) throw new Error(`limite de gasto: ${r?.regra ?? ""} ${r?.codigo ?? error?.message ?? ""} — chamada não feita`);
  let resp: any;
  try { resp = await claude(corpo, pedido); }
  catch (e) {
    // sem resposta: não dá para saber se foi cobrado → conta o pior caso (regra B-04 da IAP)
    await sb.schema("custos_ia").rpc("liquidar", { p_reserva: r.reserva, p_real: { brl_micro: pior, resultado: "incerto", tipo: "desenvolvimento" } });
    throw e;
  }
  const u = resp?.usage;
  const usdMicro = u ? Math.ceil((u.input_tokens || 0) * preco.entrada + (u.output_tokens || 0) * preco.saida
    + (u.cache_read_input_tokens || 0) * (preco.cache_ler ?? preco.entrada) + (u.cache_creation_input_tokens || 0) * (preco.cache_gravar ?? preco.entrada)) : null;
  await sb.schema("custos_ia").rpc("liquidar", { p_reserva: r.reserva, p_real: u
    ? { tokens_entrada: u.input_tokens || 0, tokens_saida: u.output_tokens || 0, usd_micro: usdMicro, brl_micro: Math.ceil(usdMicro! * ptax), cambio: ptax, tipo: "desenvolvimento" }
    : { brl_micro: pior, resultado: "incerto", tipo: "desenvolvimento" } });
  return resp;
}
