// ORD-20261218-8220ZP9E — prova sintética (G1EB1T etapa 4): ordenar [3,1,4,1,5] em ordem crescente.
import assert from "node:assert/strict";
import test from "node:test";

export const ordenar = (lista) => [...lista].sort((a, b) => a - b);

test("ORD-20261218-8220ZP9E: [3,1,4,1,5] ordenado é [1,1,3,4,5]", () => {
  const entrada = [3, 1, 4, 1, 5];
  assert.deepEqual(ordenar(entrada), [1, 1, 3, 4, 5]);
  assert.deepEqual(entrada, [3, 1, 4, 1, 5]); // entrada intacta
});
