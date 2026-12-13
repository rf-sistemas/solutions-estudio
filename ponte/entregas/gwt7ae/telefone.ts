// telefone.ts — formatar telefone brasileiro (DDD + número), função pura, sem dependências.
// Aceita só dígitos ASCII (0–9) e a formatação usual: espaços, parênteses, traço, ponto e o prefixo do país (+55 ou 55).
// Devolve "(DD) NNNN-NNNN" (fixo, 10 dígitos) ou "(DD) NNNNN-NNNN" (celular, 11 dígitos). Qualquer outra coisa → null.
// Regras: DDD com dois dígitos de 1 a 9 (não existe DDD com zero); celular começa com 9; fixo começa com 2 a 5.
// Letras, dígitos fora do ASCII ("１", "٣") e símbolos fora da lista são recusados (nunca são ignorados em silêncio).

const PERMITIDOS = /^[0-9\s().+\-]+$/;

/** telefone formatado, ou null se a entrada não for um telefone brasileiro válido */
export function formatarTelefone(entrada: string): string | null {
  const s = String(entrada ?? "").trim();
  if (!s || !PERMITIDOS.test(s)) return null;
  if ((s.match(/\+/g) || []).length > 1 || (s.includes("+") && !s.startsWith("+"))) return null;
  let d = s.replace(/[^0-9]/g, "");
  if (s.startsWith("+")) { if (!d.startsWith("55")) return null; d = d.slice(2); }
  else if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return null;
  const ddd = d.slice(0, 2), num = d.slice(2);
  if (!/^[1-9]{2}$/.test(ddd)) return null;
  if (num.length === 9 && num[0] !== "9") return null;
  if (num.length === 8 && !/^[2-5]/.test(num)) return null;
  const corte = num.length - 4;
  return `(${ddd}) ${num.slice(0, corte)}-${num.slice(corte)}`;
}
