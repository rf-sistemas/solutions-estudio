// D7 · U17 isolada: a interpretação de imagens do D6 (eb72241) continua fora e desligada. Uso: node --test testes/u17/interpretacao-desligada.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { abrirNavegador, RAIZ } from "../../aprovacao-visual/precisao/teste/navegador.mjs";
const ler = (f) => readFileSync(`${RAIZ}/${f}`, "utf8");

test("D-01 o Estúdio não liga a leitura nem a interpretação", () => {
  assert.doesNotMatch(ler("index.html"), /data-precisao/);
  for (const f of ["aprovacao-visual/integracao/d6-no-estudio.js", "aprovacao-visual/prototipo/index.html"]) assert.doesNotMatch(ler(f), /precisao/i, f);
});

test("D-02 os módulos da interpretação não estão neste ramo", () => {
  for (const f of ["interpretacao", "leitura-core.js", "precisao-marcacao.js"]) assert.equal(existsSync(`${RAIZ}/aprovacao-visual/precisao/${f}`), false, f);
});

test("D-03 pedir ?precisao=2 no endereço não carrega nem mostra nada", async () => {
  const n = await abrirNavegador();
  try {
    await n.ir("/aprovacao-visual/prototipo/index.html?precisao=2"); await n.aguardar("!!(window.SolD6&&SolD6.pronto)");
    const r = await n.js("({modulos:[...document.scripts].map(s=>s.src).concat(performance.getEntriesByType('resource').map(e=>e.name)).filter(u=>/precisao\\/|interpretacao|tesseract|traineddata/.test(new URL(u||'x:',location).pathname)),botao:/Ler marcas do print/.test(document.body.innerText)})");
    assert.deepEqual(r, { modulos: [], botao: false }); assert.deepEqual(n.erros, []);
  } finally { await n.fechar(); }
});

test("D-04 o patch guardado é o do D6 (eb72241), byte a byte", () => {
  const soma = createHash("sha256").update(readFileSync(`${RAIZ}/aprovacao-visual/precisao/integracao/correcao-imagem-trocada.patch`)).digest("hex");
  assert.equal(soma, "afd683583361d1e4c7b67cd8eaa11c533f8e63d879f9ef3a9b43735cd7040c19");
});
