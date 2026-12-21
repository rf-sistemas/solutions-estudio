// D8 · testes do comparar.mjs (sem banco): usa a linha de base REAL do HML (2 testes de 21/12) e um "depois" fictício.
// Uso: node --test estudio-integrado/canal-d4/implantacao/automatico/desempenho/comparar.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { comparar, estatistica, gargalos } from "./comparar.mjs";
import { lerLinhas } from "../relatorio.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const ANTES = lerLinhas(readFileSync(join(AQUI, "../../../../saidas/desempenho/antes-d1-hml-20261221.json"), "utf8"));

test("P1 linha de base real: mínimo, média e máximo do total e das etapas", () => {
  assert.equal(ANTES.length, 2);
  assert.deepEqual(estatistica(ANTES, "total_s"), { n: 2, min: 94.5, media: 99.05, max: 103.6 });
  assert.deepEqual(estatistica(ANTES, "e1_agenda_s"), { n: 2, min: 36.1, media: 41, max: 45.9 });
  const s = (k) => estatistica(ANTES, k).media;
  const soma = s("e1_agenda_s") + s("e2_despacho_s") + s("e3_chatgpt_acordar_s") + s("e4_leitura_contexto_s") + s("e5_analise_redacao_s");
  assert.ok(Math.abs(soma - s("total_s")) < 0.2, "as etapas E1–E5 somam o total");
});

test("P2 gargalos em ordem: agenda > análise/redação > ChatGPT acordar > despacho > leitura", () => {
  assert.deepEqual(gargalos(ANTES).map((g) => g.k), ["e1_agenda_s", "e5_analise_redacao_s", "e3_chatgpt_acordar_s", "e2_despacho_s", "e4_leitura_contexto_s"]);
});

test("P3 antes × depois: Δ da média por etapa e contagem na meta; sem 'depois' vira só a linha de base", () => {
  const depois = ANTES.map((l) => ({ ...l, e1_agenda_s: "0.4", total_s: String((Number(l.total_s) - Number(l.e1_agenda_s) + 0.4).toFixed(1)) }));
  const r = comparar({ antes: ANTES, depois });
  assert.match(r.texto, /\| E1 espera da agenda .* \| 36,1 \| 41,0 \| 45,9 \| 0,4 \| 0,4 \| 0,4 \| −40,6 \|/);
  assert.equal(r.dentroAntes, 0); assert.equal(r.dentroDepois, 0);
  assert.match(comparar({ antes: ANTES }).texto, /\| TOTAL mensagem → resposta na conversa \| 2 \| 94,5 \| 99,0 \| 103,6 \|/);
  assert.equal(comparar({ antes: [{ total_s: "12" }], meta: 15 }).dentroAntes, 1);
});
