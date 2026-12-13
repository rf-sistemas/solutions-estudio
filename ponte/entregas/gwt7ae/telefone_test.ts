import { formatarTelefone } from "./telefone.ts";
function igual(a: unknown, b: unknown, msg = "") { if (a !== b) throw new Error(`${msg} esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); }

Deno.test("celular (11 dígitos) em vários formatos usuais", () => {
  for (const x of ["71999717578", "(71) 99971-7578", "71 99971 7578", "71.99971.7578", "+55 71 99971-7578", "5571999717578", " (71)99971-7578 "])
    igual(formatarTelefone(x), "(71) 99971-7578", x);
});
Deno.test("fixo (10 dígitos)", () => {
  igual(formatarTelefone("7536251000"), "(75) 3625-1000");
  igual(formatarTelefone("(11) 2345-6789"), "(11) 2345-6789");
  igual(formatarTelefone("+55 (11) 4004-0001"), "(11) 4004-0001");
});
Deno.test("tamanho errado é recusado", () => {
  for (const x of ["", "7199971757", "719997175788", "999717578", "55719997175788"]) igual(formatarTelefone(x), null, x);
});
Deno.test("DDD com zero, celular sem 9 e fixo com início inválido são recusados", () => {
  for (const x of ["01999717578", "70999717578", "71899717578", "7196251000", "7506251000"]) igual(formatarTelefone(x), null, x);
});
Deno.test("letras, dígitos fora do ASCII e símbolos estranhos são recusados", () => {
  for (const x of ["71 9997A-7578", "(71) ９９９７１-７５７８", "71 ٩٩٩٧١٧٥٧٨", "71#99971-7578", "71_99971_7578", "7199971+7578", "++55 71 99971-7578", "+1 71 99971-7578"])
    igual(formatarTelefone(x), null, x);
});
Deno.test("entrada nula ou indefinida não quebra", () => {
  igual(formatarTelefone(null as unknown as string), null);
  igual(formatarTelefone(undefined as unknown as string), null);
});
