import { calcularDigitos, formatarCnpj, limparCnpj, validarCnpj } from "./cnpj.ts";

function igual(a: unknown, b: unknown, msg = "") {
  if (a !== b) throw new Error(`${msg} esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`);
}

Deno.test("CNPJ numérico válido (RF Logística) — com e sem pontuação", () => {
  igual(validarCnpj("24.916.554/0001-00"), true);
  igual(validarCnpj("24916554000100"), true);
  igual(formatarCnpj("24916554000100"), "24.916.554/0001-00");
});
Deno.test("CNPJ numérico clássico de exemplo (11.222.333/0001-81)", () => {
  igual(calcularDigitos("112223330001"), "81");
  igual(validarCnpj("11222333000181"), true);
});
Deno.test("CNPJ alfanumérico — exemplo da Receita (12.ABC.345/01DE-35), também em minúsculas", () => {
  igual(calcularDigitos("12ABC34501DE"), "35");
  igual(validarCnpj("12.ABC.345/01DE-35"), true);
  igual(validarCnpj("12.abc.345/01de-35"), true);
  igual(formatarCnpj("12abc34501de35"), "12.ABC.345/01DE-35");
});
Deno.test("dígito errado, tamanho errado, letra no DV e sequência repetida são recusados", () => {
  for (const x of ["24.916.554/0001-01", "12.ABC.345/01DE-36", "2491655400010", "249165540001000", "12ABC34501DE3A", "00000000000000", "AAAAAAAAAAAAAA", "", "12.ABC.345/01DE-3"])
    igual(validarCnpj(x), false, x);
  igual(formatarCnpj("24.916.554/0001-01"), null);
});
Deno.test("caracteres fora de A–Z/0–9 na base são recusados (sem exceção na validação)", () => {
  igual(validarCnpj("12.ÁBC.345/01DE-35"), false);
  igual(validarCnpj("12#ABC34501DE35"), false);
  let erro = ""; try { calcularDigitos("12ABC3450#DE"); } catch (e) { erro = String(e); }
  igual(erro.includes("12 posições"), true);
});
Deno.test("limpeza: pontos, barra, traço e espaços; maiúsculas", () => {
  igual(limparCnpj(" 12.abc.345/01de-35 "), "12ABC34501DE35");
});
Deno.test("B-05: letras fora do ASCII que o toUpperCase() transformaria em A–Z são recusadas (ı turco, ſ longo, K de Kelvin, dígitos largos)", () => {
  // "12.abc.345/01de-35" é válido; trocar uma letra por uma parecida fora do ASCII tem de invalidar
  for (const x of ["12.ABC.345/01DE-35", "12.abc.345/01dE-35"]) igual(validarCnpj(x), true, x);
  for (const x of ["12.abc.345/01de-35".replace("c", "ı"), "12.abſ.345/01de-35", "12.ABC.345/01DE-35".replace("A", "\u212A"), "１２ABC34501DE35"])
    igual(validarCnpj(x), false, x);
  let erro = ""; try { calcularDigitos("12ABſ34501DE"); } catch (e) { erro = String(e); }
  igual(erro.includes("12 posições"), true);
  igual(formatarCnpj("ıı.ABC.345/01DE-35"), null);
});
