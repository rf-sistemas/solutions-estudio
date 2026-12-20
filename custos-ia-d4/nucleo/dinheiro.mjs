// Dinheiro em INTEIROS de micro-unidade (1 = 0,000001). Nada de soma em ponto flutuante: uma chamada de IA custa
// frações de centavo e milhares delas somadas em float erram o teto. Toda conta do protótipo passa por aqui.

export const MICRO = 1_000_000;

/** número (R$ ou US$) → micro-unidades inteiras, arredondando meio para cima */
export function micro(valor) {
  const v = Number(valor);
  if (!Number.isFinite(v)) throw new Error(`valor monetário inválido: ${valor}`);
  return Math.round(v * MICRO);
}

/** micro-unidades → número com 6 casas (só para exibir/serializar) */
export const valor = (m) => Math.round(m) / MICRO;

/** US$ (micro) → R$ (micro) pela cotação informada (PTAX de venda). Arredonda para CIMA: no teto, errar a favor do limite. */
export function usdParaBrl(usdMicro, cambio) {
  const c = Number(cambio);
  if (!(Number.isFinite(c) && c > 0)) throw new Error("câmbio inválido");
  return Math.ceil(usdMicro * c);
}

/** R$ (micro) formatado para leitura humana: "R$ 1.234,56" */
export function reais(m) {
  const v = valor(m);
  return "R$ " + v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** custo de tokens: preço em US$ por milhão de tokens → micro-US$. tokens × (US$/Mtok) = micro-US$ exatamente. */
export function custoTokensUsdMicro(preco, tokensEntrada, tokensSaida, tokensCacheLer = 0) {
  const e = Math.max(0, Math.floor(tokensEntrada || 0)), s = Math.max(0, Math.floor(tokensSaida || 0)), c = Math.max(0, Math.floor(tokensCacheLer || 0));
  const pc = preco.cache_ler_usd_mtok ?? preco.entrada_usd_mtok;
  return Math.ceil(e * preco.entrada_usd_mtok + s * preco.saida_usd_mtok + c * pc);
}
