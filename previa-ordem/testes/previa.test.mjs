// Prévia da ordem no Chromium, aberta do disco (file://), sem servidor.
// Uso: node --test previa-ordem/testes/previa.test.mjs        (SALVAR_IMAGENS=1 grava as telas em ../saidas/)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";

const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const { chromium } = PW ? await import(PW) : createRequire(import.meta.url)("playwright");
const ARQ = new URL("../index.html", import.meta.url);
const HTML = readFileSync(ARQ, "utf8");
const TELAS = { computador: { width: 1280, height: 800 }, tablet: { width: 712, height: 1138 }, celular: { width: 360, height: 740 } };
let nav;
before(async () => { nav = await chromium.launch(); });
after(() => nav?.close());

async function abrir(t, hash = "", viewport = TELAS.computador) {
  const pg = await nav.newPage({ viewport, deviceScaleFactor: 2 });
  t.after(() => pg.close());
  pg.erros = []; pg.pedidos = [];
  pg.on("pageerror", (e) => pg.erros.push(e.message));
  pg.on("console", (m) => m.type() === "error" && pg.erros.push(m.text()));
  pg.on("request", (r) => pg.pedidos.push(r.url()));
  await pg.goto(ARQ.href + hash);
  return pg;
}
const estado = (pg) => pg.evaluate(() => ({
  selo: document.querySelector("#selo").textContent,
  etapas: [...document.querySelectorAll("#etapas li")].map((l) => [l.querySelector("b").textContent, l.querySelector("small").textContent]),
  correntes: [...document.querySelectorAll('[aria-current="step"] b')].map((b) => b.textContent),
  registro: [...document.querySelectorAll("#registro li span")].map((s) => s.textContent),
  desligados: [...document.querySelectorAll("button:disabled")].map((b) => b.id),
  hash: location.hash,
}));

test("começa em recebida: três etapas na ordem, as outras pendentes", async (t) => {
  const e = await estado(await abrir(t));
  assert.equal(e.selo, "Recebida");
  assert.deepEqual(e.etapas, [["Recebida", "Às 09:00"], ["Em execução", "Pendente"], ["Concluída", "Pendente"]]);
  assert.deepEqual(e.correntes, ["Recebida"]);
  assert.deepEqual(e.registro, ["Ordem recebida pelo responsável."]);
  assert.deepEqual(e.desligados, ["voltar", "recomecar"]);
});

test("avança até concluída, volta uma etapa e recomeça", async (t) => {
  const pg = await abrir(t);
  await pg.click("#avancar");
  let e = await estado(pg);
  assert.equal(e.selo, "Em execução"); assert.equal(e.hash, "#execucao");
  assert.deepEqual(e.etapas.map((x) => x[1]), ["Às 09:00", "Iniciada às 09:10", "Pendente"]);
  assert.equal(e.registro.length, 2); assert.deepEqual(e.desligados, []);
  await pg.click("#avancar");
  e = await estado(pg);
  assert.equal(e.selo, "Concluída"); assert.deepEqual(e.correntes, ["Concluída"]);
  assert.deepEqual(e.etapas.map((x) => x[1]), ["Às 09:00", "Iniciada às 09:10", "Às 10:25"]);
  assert.equal(e.registro.at(-1), "Ordem concluída."); assert.deepEqual(e.desligados, ["avancar"]);
  await pg.click("#voltar");
  e = await estado(pg);
  assert.equal(e.selo, "Em execução"); assert.ok(!e.registro.includes("Ordem concluída."));
  await pg.click("#recomecar");
  assert.equal((await estado(pg)).selo, "Recebida");
  assert.deepEqual(pg.erros, []);
});

test("funciona pelo teclado", async (t) => {
  const pg = await abrir(t);
  await pg.keyboard.press("Tab");
  assert.equal(await pg.evaluate(() => document.activeElement.id), "avancar");
  await pg.keyboard.press("Enter");
  assert.equal((await estado(pg)).selo, "Em execução");
});

test("o endereço abre direto na etapa; endereço desconhecido cai em recebida", async (t) => {
  const pg = await abrir(t, "#concluida");
  assert.equal((await estado(pg)).selo, "Concluída");
  await pg.evaluate(() => { location.hash = "#execucao"; });
  await pg.waitForFunction(() => document.querySelector("#selo").textContent === "Em execução");
  assert.equal((await estado(await abrir(t, "#outra"))).selo, "Recebida");
});

test("independente: só o próprio arquivo é carregado, e a rede fica bloqueada", async (t) => {
  const pg = await abrir(t);
  for (const id of ["avancar", "avancar", "voltar", "recomecar"]) await pg.click("#" + id);
  assert.deepEqual(pg.pedidos.filter((u) => !u.startsWith("data:")), [ARQ.href]);
  assert.deepEqual(pg.erros, []);
  assert.equal(await pg.evaluate(() => fetch("https://exemplo.invalid/").then(() => "saiu", () => "bloqueado")), "bloqueado");
  assert.ok(pg.erros.some((e) => /Content Security Policy/.test(e)), "quem bloqueia é a política da página");
  assert.doesNotMatch(HTML, /https?:\/\/|localStorage|sessionStorage|indexedDB|document\.cookie/);
});

test("dados fictícios: aviso visível em toda etapa e nenhum código real", async (t) => {
  for (const h of ["#recebida", "#execucao", "#concluida"]) {
    const pg = await abrir(t, h);
    assert.ok(await pg.getByText("Todos os dados são fictícios").isVisible());
  }
  assert.doesNotMatch(HTML, /(ORD|TSK|DEM)-20\d{6}/);
  assert.doesNotMatch(HTML, /[\w.]+@[\w-]+\.\w+/);
});

for (const [nome, vp] of Object.entries(TELAS)) test(`${nome} (${vp.width}×${vp.height}): sem rolagem lateral, botões de 44 px ou mais`, async (t) => {
  for (const h of ["recebida", "execucao", "concluida"]) {
    const pg = await abrir(t, "#" + h, vp);
    const m = await pg.evaluate(() => ({ sobra: document.documentElement.scrollWidth - innerWidth, alturas: [...document.querySelectorAll("button")].map((b) => b.getBoundingClientRect().height) }));
    assert.ok(m.sobra <= 0, `sobra ${m.sobra}px em ${h}`);
    assert.ok(m.alturas.every((a) => a >= 44));
    if (process.env.SALVAR_IMAGENS === "1") await pg.screenshot({ path: new URL(`../saidas/${nome}-${h}.png`, import.meta.url).pathname, fullPage: true });
  }
});
