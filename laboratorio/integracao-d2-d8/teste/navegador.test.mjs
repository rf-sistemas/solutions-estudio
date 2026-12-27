// Chromium de verdade. node --test laboratorio/integracao-d2-d8/teste/navegador.test.mjs   (SALVAR_IMAGENS=1 grava ../saidas/*.png)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { servir, LINHA } from "../servir.mjs";
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const { chromium } = PW ? await import(PW) : createRequire(import.meta.url)("playwright");
const LAB = "/laboratorio/integracao-d2-d8/index.html", TELAS = { computador: { width: 1280, height: 800 }, tablet: { width: 712, height: 1138 }, celular: { width: 360, height: 740 } };
let srv, nav;
before(async () => { srv = await servir(); nav = await chromium.launch(); });
after(async () => { await nav?.close(); srv?.fechar(); });
async function abrir(t, cam, viewport = TELAS.computador) {
  const c = await nav.newContext({ viewport, deviceScaleFactor: 2, serviceWorkers: "block" }), pg = await c.newPage(); t.after(() => c.close());
  pg.erros = []; pg.fora = []; pg.gravacoes = [];
  pg.on("pageerror", (e) => pg.erros.push(e.message));
  await c.route("**/*", (r) => { const q = r.request(); if (q.method() !== "GET") pg.gravacoes.push(q.url()); if (q.url().startsWith(srv.base)) return r.continue(); pg.fora.push(q.url()); return r.abort(); });
  await pg.goto(srv.base + cam); return pg;
}
const pronto = (f) => f.locator("#aviso", { hasText: "Pronto." }).waitFor();
const foto = (pg, nome) => process.env.SALVAR_IMAGENS === "1" && pg.screenshot({ path: fileURLToPath(new URL(`../saidas/${nome}.png`, import.meta.url)), fullPage: true });
const situacoes = (pg) => pg.frames().find((f) => f.url().includes("/acompanhamento/index.html"))?.evaluate(() => window.AcompanhamentoPainel?.estado()?.resumo?.situacoes ?? null);
async function esperar(pg, chave, lista) { let s; for (let i = 0; i < 50; i++) { s = await situacoes(pg); if (JSON.stringify(s?.[chave]) === JSON.stringify(lista)) return; await pg.waitForTimeout(100); } assert.deepEqual(s?.[chave], lista); }

for (const [nome, vp] of Object.entries(TELAS)) test(`${nome}: os sete ciclos chegam ao quadro real do Estúdio`, async (t) => {
  const pg = await abrir(t, LAB, vp); await pronto(pg); await esperar(pg, "disponivel", []);
  await pg.click("#todos"); await pg.locator("#aviso", { hasText: "7 de 7 ciclos concluídos." }).waitFor();
  await esperar(pg, "disponivel", ["D2", "D3", "D4", "D5", "D6", "D7", "D8"]);
  assert.deepEqual(await pg.locator(".estado").allTextContents(), Array(7).fill("Concluída"));
  assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "sem rolagem lateral");
  await foto(pg, nome); assert.deepEqual([pg.erros, pg.fora, pg.gravacoes], [[], [], []]);
});
test("passo a passo do D4 pelos botões, impedimento do D5, canal do D6 e recomeço", async (t) => {
  const pg = await abrir(t, LAB); await pronto(pg);
  const dev = (d) => pg.locator(`[data-dev="${d}"]`), clicar = (d, a) => dev(d).locator(`[data-acao="${a}"]`).click(), estado = (d, e) => dev(d).locator(".estado", { hasText: e }).waitFor();
  await clicar("D4", "enviar"); await estado("D4", "Recebida"); await clicar("D4", "avancar"); await estado("D4", "Sessão iniciada"); await clicar("D4", "avancar"); await estado("D4", "Em execução");
  await clicar("D5", "enviar"); await estado("D5", "Recebida"); await clicar("D5", "impedir"); await estado("D5", "Impedida");
  await clicar("D6", "canal"); await dev("D6").getByText("Ligar canal").waitFor(); await clicar("D6", "enviar"); await estado("D6", "Pendente");
  await esperar(pg, "trabalhando", ["D4"]); await esperar(pg, "impedido", ["D5"]); await esperar(pg, "aguardando", ["D6"]);
  await clicar("D6", "canal"); await dev("D6").getByText("Desligar canal").waitFor(); await clicar("D6", "enviar"); await estado("D6", "Recebida");
  await clicar("D4", "avancar"); await estado("D4", "Concluída");
  await pg.click("#limpar"); await estado("D4", "Sem ordem"); await esperar(pg, "impedido", []);
  assert.deepEqual([pg.erros, pg.fora, pg.gravacoes], [[], [], []]);
});
test("as recusas aparecem e a tabela do sistema real mostra D4 a D8 fora da delegação", async (t) => {
  const pg = await abrir(t, LAB); await pronto(pg); await pg.click("#recusas");
  await pg.locator("#aviso", { hasText: "5 de 5 tentativas indevidas recusadas." }).waitFor();
  assert.equal(await pg.locator("#listaRecusas tr").count(), 5);
  assert.equal(await pg.locator("#real tr", { hasText: "Fora da delegação" }).count(), 5);
});
test("dentro do index.html do Estúdio, pela rota de prévia", async (t) => {
  assert.ok(!readFileSync(new URL("../../../index.html", import.meta.url), "utf8").includes(LINHA), "o index.html do repositório não muda");
  const pg = await abrir(t, "/previa-estudio.html?demo=1");
  await pg.waitForFunction(() => window.IntegracaoD2D8 && typeof VISTAS !== "undefined" && VISTAS["lab-d2-d8"]);
  await pg.locator("#lado").getByText("Laboratório D2–D8").click();
  const f = pg.frameLocator('iframe[title="Laboratório D2–D8"]'); await pronto(f); await f.locator("#todos").click();
  await f.locator("#aviso", { hasText: "7 de 7" }).waitFor(); await esperar(pg, "disponivel", ["D2", "D3", "D4", "D5", "D6", "D7", "D8"]);
  assert.equal(await pg.locator("#lado").getByText("Acompanhamento D1–D8").count(), 1, "o item existente continua");
  t.diagnostic("pedidos do próprio Estúdio para fora, bloqueados no teste: " + ([...new Set(pg.fora.map((u) => new URL(u).host))].join(", ") || "nenhum"));
  await foto(pg, "dentro-do-estudio"); assert.deepEqual([pg.erros, pg.gravacoes], [[], []]);
});
test("o servidor de prévia não entrega nada fora da raiz nem pastas ocultas", async () => {
  for (const c of ["/.git/config", "/%2e%2e/%2e%2e/etc/passwd", "/laboratorio/..%2f.git/HEAD"]) assert.equal((await fetch(srv.base + c)).status, 404, c);
});
