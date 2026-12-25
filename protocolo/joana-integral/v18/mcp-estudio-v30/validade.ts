// Validade de uma ordem emitida com janela aberta (D1, v30.1): uma conta só, usada para EMITIR (ordem_emitir) e para CONSULTAR (central_janela). VJ-2 do D3.
// O prazo depois da janela é para CONCLUIR. Acionar continua exigindo janela aberta; quem confere é o banco.
// deno-lint-ignore-file no-explicit-any
export const PRAZO_APOS_JANELA_MS = 2 * 3600e3;
export const aposJanela = (fim: number) => fim + PRAZO_APOS_JANELA_MS;
/** validade máxima da delegação vigente da Joana, em ms; null = ilegível */
export const maxDelegado = (ctx: any): number | null => { const h = Number(ctx?.arquivo?.delegacoes?.joana?.validade_max_horas); return h > 0 ? h * 3600e3 : null; };
/** nunca passa da validade máxima da delegação, contada da emissão */
export const limitar = (expira: number, emitida: number, max: number | null) => (max !== null && expira - emitida > max ? emitida + max : expira);
/** quando venceria uma ordem emitida em `em` na janela que termina em `fim`; null = não dá para saber (quem chama fica com o fim da janela) */
export function prazoDaJanela(fim: unknown, ctx: any): ((em: number) => number) | null {
  const f = Date.parse(String(fim ?? "")), max = maxDelegado(ctx);
  return Number.isNaN(f) || max === null ? null : (em) => limitar(aposJanela(f), em, max);
}
