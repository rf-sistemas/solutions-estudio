// Testes independentes da IAP (D2, v0.1.8) incorporados à DEV102 a pedido da OD 015 — sem alteração além do caminho do import.
// Testes INDEPENDENTES da IAP sobre a entrega da DEV101 (dev1-claude). Não reaproveitam código da entrega:
// oráculo próprio do módulo 11 (IN RFB 2.229/2024) comparado em 20.000 bases aleatórias, e entradas fora do ASCII.
import { calcularDigitos, validarCnpj, limparCnpj, formatarCnpj } from "./cnpj.ts";
const ALF = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
function oraculo(base: string): string {
  const v = Array.from(base, (c) => ALF.indexOf(c) < 10 ? ALF.indexOf(c) : ALF.indexOf(c) + 7); // A=17 … Z=42
  const dv = (xs: number[], ps: number[]) => { const r = xs.reduce((s, x, i) => s + x * ps[i], 0) % 11; return r < 2 ? 0 : 11 - r; };
  const d1 = dv(v, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]); const d2 = dv([...v, d1], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return `${d1}${d2}`;
}
let semente = 20261213; const rnd = () => (semente = (semente * 1103515245 + 12345) % 2147483648) / 2147483648;
Deno.test("I1 oráculo independente: 20.000 bases aleatórias (numéricas e alfanuméricas) dão os mesmos dígitos", () => {
  for (let i = 0; i < 20000; i++) {
    const base = Array.from({ length: 12 }, () => ALF[Math.floor(rnd() * (i % 2 ? 10 : 36))]).join("");
    const esperado = oraculo(base);
    if (calcularDigitos(base) !== esperado) throw new Error(`${base}: ${calcularDigitos(base)} ≠ ${esperado}`);
    if (!validarCnpj(base + esperado) && !/^(.)\1{13}$/.test(base + esperado)) throw new Error(`${base + esperado} deveria ser válido`);
  }
});
Deno.test("I2 qualquer dígito trocado invalida (todas as 14 posições, 2.000 casos)", () => {
  for (let i = 0; i < 2000; i++) {
    const base = Array.from({ length: 12 }, () => ALF[Math.floor(rnd() * 36)]).join(""); const ok = base + oraculo(base);
    const p = Math.floor(rnd() * 14); const troca = p < 12 ? ALF[(ALF.indexOf(ok[p]) + 1 + Math.floor(rnd() * 35)) % 36] : String((Number(ok[p]) + 1 + Math.floor(rnd() * 9)) % 10);
    const ruim = ok.slice(0, p) + troca + ok.slice(p + 1);
    if (validarCnpj(ruim) && oraculo(ruim.slice(0, 12)) !== ruim.slice(12)) throw new Error(`${ruim} aceito`);
  }
});
Deno.test("I3 entrada com letra FORA do ASCII não pode virar CNPJ válido (toUpperCase: 'ı'→'I', 'ß'→'SS', 'ﬁ'→'FI')", () => {
  const achados: string[] = [];
  for (const [fora, ascii] of [["ı", "I"], ["ß", "SS"], ["ﬁ", "FI"], ["ſ", "S"]]) {
    // monta uma base que, depois do toUpperCase, vira uma base ASCII válida
    const baseAscii = ("12" + ascii + "BC34501DE").slice(0, 12).padEnd(12, "0");
    const valido = baseAscii + oraculo(baseAscii);
    const entrada = valido.replace(ascii, fora);
    if (entrada !== valido && validarCnpj(entrada)) achados.push(`${JSON.stringify(entrada)} aceito como ${formatarCnpj(entrada)} (limparCnpj → ${limparCnpj(entrada)})`);
  }
  if (achados.length) throw new Error("aceitou entrada fora do ASCII: " + achados.join(" · "));
});
