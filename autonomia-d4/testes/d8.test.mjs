// D4 · 3ª missão · item 5: os cenários do laboratório do D8 passam pelo classificador do D4 (sem copiar o laboratório).
// D8_LAB = pasta laboratorio-maestro do ramo claude/d8-laboratorio-maestro (a97f7e4). Sem ela, o teste é pulado.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { painelDoLaboratorio, conferirComD4 } from "../laboratorio/adaptador-d8.mjs";
import { classificarFila } from "../fila/classificar.mjs";
const L = process.env.D8_LAB;
const tem = L && existsSync(L + "/cenarios/index.mjs");
test("D8-0 laboratório do D8 disponível (D8_LAB)", { skip: !tem && "D8_LAB ausente: rode via testes/d8.sh" }, () => {});
if (tem) {
  const { TODOS } = await import(L + "/cenarios/index.mjs");
  const { simular } = await import(L + "/nucleo/simulacao.mjs");
  const res = {};
  for (const [k, c] of Object.entries(TODOS)) res[k] = await simular(c, {});
  test("D8-1 todos os cenários do D8 passam pelos invariantes do D4 (nada encerrado como necessário, nada vencido na fila real, uma principal por chave)", () => {
    assert.ok(Object.keys(res).length >= 10);
    for (const [k, r] of Object.entries(res)) { const x = conferirComD4(r, classificarFila); assert.deepEqual(x.falhas, [], k); }
  });
  test("D8-2 o painel do laboratório usa só estados reais da Central", () => {
    const reais = new Set(["pendente", "acionada", "recebida", "em_execucao", "concluida", "impedida", "cancelada", "recusada"]);
    let n = 0;
    for (const [k, r] of Object.entries(res)) for (const o of painelDoLaboratorio(r.sim.central).ordens) { n++; assert.ok(reais.has(o.estado), `${k}: ${o.estado}`); }
    assert.ok(n > 50, `ordens conferidas: ${n}`);
  });
  test("D8-3 o defeito da fila aparece no laboratório: no dia de 24 h há ordens vencidas que o D4 tira da fila real", () => {
    const k = Object.keys(res).find((n) => /24/.test(n)); assert.ok(k, "cenário de 24 h");
    const x = conferirComD4(res[k], classificarFila); assert.ok((x.contagem.vencida ?? 0) > 0, JSON.stringify(x.contagem));
  });
}
