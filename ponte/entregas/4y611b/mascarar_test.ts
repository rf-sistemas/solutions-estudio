import { mascararCnpj } from "./mascarar.ts";
function igual(a: unknown, b: unknown, msg = "") { if (a !== b) throw new Error(`${msg} esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); }
Deno.test("numérico: só as 2 primeiras posições e o DV ficam visíveis", () => {
  igual(mascararCnpj("24.916.554/0001-00"), "24.***.***/****-00");
  igual(mascararCnpj("24916554000100"), "24.***.***/****-00");
});
Deno.test("alfanumérico (exemplo da Receita), também em minúsculas", () => {
  igual(mascararCnpj("12.ABC.345/01DE-35"), "12.***.***/****-35");
  igual(mascararCnpj("12abc34501de35"), "12.***.***/****-35");
});
Deno.test("CNPJ inválido ou com letra fora do ASCII devolve null", () => {
  for (const x of ["24.916.554/0001-01", "", "12.ıBC.345/01DE-35", "00000000000000"]) igual(mascararCnpj(x), null, x);
});
