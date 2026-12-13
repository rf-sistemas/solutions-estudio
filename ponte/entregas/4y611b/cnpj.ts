// cnpj.ts — validar, formatar e calcular os dígitos do CNPJ, inclusive o CNPJ ALFANUMÉRICO (IN RFB nº 2.229/2024,
// em vigor desde julho de 2026). Utilitário comum do ecossistema Solutions (MR, Rodavia, RF). Sem dependências.
// Regra: as 12 primeiras posições podem ter letras A–Z ou dígitos; os 2 últimos (DV) são sempre números.
// Cada caractere vale (código ASCII − 48): "0".."9" = 0..9, "A" = 17 … "Z" = 42. Pesos e módulo 11 iguais aos do CNPJ numérico.

const PESOS_1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const PESOS_2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const BASE = /^[0-9A-Z]{12}$/;

/** tira pontuação e espaços e passa letras a–z para maiúscula ("12.abc.345/01de-35" → "12ABC34501DE35").
 *  Só o ASCII: "ı" (i turco) e "ſ" (s longo) NÃO viram "I"/"S" — ficam como estão e a validação recusa (B-05). */
export function limparCnpj(entrada: string): string {
  return String(entrada ?? "").replace(/[a-z]/g, (c) => c.toUpperCase()).replace(/[.\-/\s]/g, "");
}

function digito(valores: number[], pesos: number[]): number {
  const soma = valores.reduce((s, v, i) => s + v * pesos[i], 0);
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

/** os 2 dígitos verificadores de uma base de 12 posições (números e/ou letras) */
export function calcularDigitos(base: string): string {
  const b = limparCnpj(base);
  if (!BASE.test(b)) throw new Error("a base do CNPJ tem de ter 12 posições com dígitos ou letras A–Z");
  const valores = [...b].map((c) => c.charCodeAt(0) - 48);
  const d1 = digito(valores, PESOS_1);
  const d2 = digito([...valores, d1], PESOS_2);
  return `${d1}${d2}`;
}

/** true se o CNPJ (com ou sem pontuação) é válido; recusa tamanho errado, letra no DV e sequência repetida (00.000.000/0000-00 etc.) */
export function validarCnpj(entrada: string): boolean {
  const c = limparCnpj(entrada);
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(c)) return false;
  if (/^(.)\1{13}$/.test(c)) return false;
  return calcularDigitos(c.slice(0, 12)) === c.slice(12);
}

/** formata como AA.AAA.AAA/AAAA-DV; devolve null se não for um CNPJ válido */
export function formatarCnpj(entrada: string): string | null {
  const c = limparCnpj(entrada);
  if (!validarCnpj(c)) return null;
  return `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}`;
}
