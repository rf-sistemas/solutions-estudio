// D4 · fluxo das mensagens e menu da mensagem JUNTOS (30/12/2026). Só passa onde os dois estão: ramos claude/d4-fluxo-mensagens e claude/d4-menu-mensagem.
// Chromium real; login, rota do D4 e Central simulados (cenário do fluxo.test.mjs, lido dele). Dados fictícios; nada sai da máquina. O toque é simulado.
// Uso: node --test --test-concurrency=1 testes/joana-rapida/fluxo-menu.test.mjs
import { test } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { pathToFileURL } from "node:url";
const RAIZ = new URL("../../", import.meta.url).pathname, orig = fs.readFileSync(RAIZ + "testes/joana-rapida/fluxo.test.mjs", "utf8"), fim = orig.indexOf("\nfor (const tela of"), raizTxt = 'const RAIZ = new URL("../../", import.meta.url).pathname';
assert.ok(fim > 0 && orig.split(raizTxt).length === 2, "o fluxo.test.mjs mudou");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fm-")), arq = path.join(tmp, "cenario.mjs"); fs.writeFileSync(arq, orig.slice(0, fim).replace(raizTxt, "const RAIZ = " + JSON.stringify(RAIZ)) + "\nexport { abrir, linhas, espera, quieto };\n");
const { abrir, linhas, espera, quieto } = await import(pathToFileURL(arq).href); fs.rmSync(tmp, { recursive: true });

test("FM-01 excluir a mensagem e mostrar de novo não mexem nas linhas do fluxo", async () => {
  const { c, p, erros } = await abrir(); await espera(p, 6); await quieto(p, 4); const antes = await linhas(p), m = p.locator("#fio > .m.joana:visible").first();
  await m.click({ button: "right" }); await p.locator(".mn-excluir").click(); await p.locator(".mn-perigo").click(); await quieto(p, 3); await p.evaluate(() => EstudioFluxo.atualizar()); assert.deepEqual(await linhas(p), antes);
  await m.click({ button: "right" }); await p.locator(".mn-mostrar").click(); await quieto(p, 4); assert.deepEqual(await linhas(p), antes); assert.deepEqual(erros, []); await c.close();
});

test("FM-02 com o menu aberto, tocar numa linha do fluxo só fecha o menu; tocar de novo abre os detalhes; segurar na linha não abre o menu", async () => {
  const { c, p, erros } = await abrir(); await espera(p, 6); await quieto(p, 4); const s = await c.newCDPSession(p), menus = () => p.locator(".mn-menu").count(), abertas = () => p.locator("#fio .ef-det").count();
  const segurar = async (x, y) => { await s.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }); await p.waitForTimeout(700); const n = await menus(); await s.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await p.waitForTimeout(200); return n; };
  const m = p.locator("#fio > .m:visible").last(); await m.scrollIntoViewIfNeeded(); const b = await m.boundingBox(); assert.equal(await segurar(b.x + b.width - 40, b.y + b.height / 2), 1);
  const linha = await p.evaluate(() => {   // uma linha à vista e fora do menu
    const t = document.getElementById("msgs").getBoundingClientRect(), n = document.querySelector(".mn-menu").getBoundingClientRect(), x = (r) => r.left + 40, y = (r) => r.top + r.height / 2;
    const l = [...document.querySelectorAll("#fio .ef-abrir")].map((e) => e.getBoundingClientRect()).find((r) => r.top > t.top && r.bottom < t.bottom && !(x(r) > n.left && x(r) < n.right && y(r) > n.top && y(r) < n.bottom)); return l && [x(l), y(l)];
  });
  assert.ok(linha, "nenhuma linha do fluxo à vista"); await p.touchscreen.tap(...linha); await p.waitForTimeout(300); assert.equal(await menus(), 0); assert.equal(await abertas(), 0, "o toque que fechou o menu abriu a linha");
  await p.touchscreen.tap(...linha); await p.waitForTimeout(300); assert.equal(await abertas(), 1);
  const l = p.locator("#fio .ef-abrir").first(); await l.evaluate((x) => x.scrollIntoView({ block: "center" })); await p.waitForTimeout(200); const q = await l.boundingBox(); assert.equal(await segurar(q.x + 40, q.y + q.height / 2), 0); assert.deepEqual(erros, []); await c.close();
});
