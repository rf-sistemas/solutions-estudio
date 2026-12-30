// D4 · trocar de projeto logo depois de uma resposta: a conversa anterior não aparece no outro (E-1 do D8, D8-40 em solutions-tests b54b88d).
// Bancada do historico-caixa.test.mjs, lida dele. Dados fictícios. Uso: node --test --test-concurrency=1 testes/joana-rapida/troca-projeto.test.mjs
import { test } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { pathToFileURL } from "node:url";
const RAIZ = new URL("../../", import.meta.url).pathname, orig = fs.readFileSync(RAIZ + "testes/joana-rapida/historico-caixa.test.mjs", "utf8"), fim = orig.indexOf("\nfor (const tela of Object.keys(TELAS)) test("), raizTxt = 'new URL("../../", import.meta.url).pathname';
assert.ok(fim > 0 && orig.split(raizTxt).length === 2, "a bancada do D7 mudou");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tp-")), arq = path.join(tmp, "bancada.mjs");
fs.writeFileSync(arq, orig.slice(0, fim).replace(raizTxt, JSON.stringify(RAIZ)) + "\nexport { aparelho, aba, quieto, projeto, fio };\n");
const { aparelho, aba, quieto, projeto, fio } = await import(pathToFileURL(arq).href); fs.rmSync(tmp, { recursive: true });
const P = "DEM-20261229-TROCA001", ev = (seq, tipo, autor, texto, m) => ({ prot: P, seq, tipo, autor, por: autor === "joana" ? "joana" : "Renato", texto, em: `2026-12-29T22:${m}:00Z` });
async function abrir() { const { c, d4 } = await aparelho("notebook-1366"); d4.ev = [ev(11, "pedido", "solicitante", "Pedido antigo", 10), ev(12, "resposta_joana", "joana", "Resposta antiga", 11)]; d4.seq = 100; const { p, erros } = await aba(c); await quieto(p, 2); return { c, d4, p, erros }; }
const enviar = async (p, t) => { await p.fill("#txt", t); await p.click("#btEnv"); };
const RESP = "Resposta da Joana a: mensagem nova", TUDO = ["Pedido antigo", "Resposta antiga", "mensagem nova", RESP], textos = async (p) => (await fio(p)).map((x) => x[1]);
// anota TUDO o que da conversa anterior entrou no fio do outro projeto, mesmo por um instante
const vigiar = (p) => p.evaluate(() => { window.__mistura = []; new MutationObserver((ms) => { if (E.projeto?.id !== "outro") return; for (const m of ms) for (const n of m.addedNodes) if (n instanceof HTMLElement && n.parentElement?.id === "fio" && /\bm (s|c)\b|ec-cartao/.test(n.className)) window.__mistura.push(n.className + ": " + n.innerText.slice(0, 40)); }).observe(document.body, { childList: true, subtree: true }); });
const mistura = (p) => p.evaluate(() => window.__mistura);

test("TP-01 (D8-40) trocar de projeto logo depois da resposta: nada da conversa anterior no outro, nem por um instante; ao voltar, ela está inteira", async () => {
  for (const espera of [0, 200, 600]) {
    const { c, p, erros } = await abrir(); await enviar(p, "mensagem nova"); await quieto(p, 4); await vigiar(p); await p.waitForTimeout(espera);
    await projeto(p, "outro"); await p.waitForTimeout(2500);
    assert.deepEqual(await textos(p), [], "espera " + espera); assert.deepEqual(await mistura(p), [], "espera " + espera);
    await projeto(p, "teste"); await quieto(p, 4); assert.deepEqual(await textos(p), TUDO); assert.deepEqual(erros, []); await c.close();
  }
});

test("TP-02 trocar enquanto a Joana ainda responde: a resposta não cai no outro projeto; ao voltar, aparece uma vez", async () => {
  const { c, d4, p, erros } = await abrir(); d4.atraso = 1500; await enviar(p, "mensagem nova"); await p.waitForFunction(() => document.querySelector("#fio .registro-joana")); await vigiar(p);
  await projeto(p, "outro"); await p.waitForTimeout(3500); assert.deepEqual(await textos(p), []); assert.deepEqual(await mistura(p), []);
  await projeto(p, "teste"); await quieto(p, 4); assert.deepEqual(await textos(p), TUDO); assert.deepEqual(erros, []); await c.close();
});

test("TP-03 ir e voltar em menos de 1 s: a conversa volta inteira, sem repetir, e a próxima mensagem funciona", async () => {
  for (const fora of [50, 500]) {
    const { c, d4, p, erros } = await abrir(); d4.atraso = 400; await enviar(p, "mensagem nova"); await p.waitForFunction(() => document.querySelector("#fio .registro-joana"));
    await projeto(p, "outro"); await p.waitForTimeout(fora); await projeto(p, "teste"); await quieto(p, 4); await p.waitForTimeout(1500); assert.deepEqual(await textos(p), TUDO, "fora " + fora);
    await enviar(p, "outra"); await quieto(p, 6); assert.deepEqual((await textos(p)).slice(4), ["outra", "Resposta da Joana a: outra"]); assert.deepEqual(erros, []); await c.close();
  }
});

test("TP-04 a lista do projeto demora e chega depois da troca: a conversa dele não é acompanhada no outro", async () => {
  const { c, d4, p, erros } = await abrir(); await projeto(p, "outro"); await p.waitForTimeout(1500); assert.deepEqual(await textos(p), []); await vigiar(p);
  d4.getEspera = 2500; await projeto(p, "teste"); await p.waitForTimeout(1300); await projeto(p, "outro"); await p.waitForTimeout(1300); d4.getEspera = 0; await p.waitForTimeout(3500);
  assert.deepEqual(await p.evaluate(() => EstudioConversa.rastros()), []); assert.deepEqual(await textos(p), []); assert.deepEqual(await mistura(p), []);
  await projeto(p, "teste"); await quieto(p, 2); assert.deepEqual(erros, []); await c.close();
});

test("TP-05 (sonda P-7 do D3, T-A) a lista chega com a pessoa no outro projeto e ela volta antes do relógio: a conversa volta a ser acompanhada", async () => {
  const { c, p, erros } = await abrir(); await projeto(p, "outro"); await p.waitForTimeout(2500);
  // só a lista pedida pelo estudio-conversa.js (a do relógio) atrasa
  await p.evaluate(() => { const f = window.fetch; window.__l = 0; window.fetch = function (u, o) { if (/pedidos\?projeto=teste$/.test(String(u)) && /estudio-conversa/.test(new Error().stack)) { window.__l++; if (window.__l === 1) { window.__t = Date.now(); return new Promise((k) => setTimeout(k, 2500)).then(() => f(u, o)); } } return f(u, o); }; });
  await projeto(p, "teste"); await p.waitForFunction(() => window.__l === 1); await p.waitForTimeout(await p.evaluate(() => 2300 - (Date.now() - window.__t)));
  await projeto(p, "outro"); await p.waitForTimeout(400); await projeto(p, "teste"); await p.waitForTimeout(3000);
  assert.deepEqual(await p.evaluate(() => EstudioConversa.rastros()), [P]); assert.deepEqual(await textos(p), TUDO.slice(0, 2)); assert.deepEqual(erros, []); await c.close();
});

test("TP-06 (T-B do D3) \"Reenviar agora\" que termina depois da troca de projeto: a conversa não é acompanhada no outro", async () => {
  const { c, p, erros } = await abrir(); await p.evaluate(() => {
    EstudioConversa.desligar(); const base = EstudioJoanaRapida.fontes ? EstudioJoanaRapida.fontes() : {};
    EstudioConversa.iniciar({ fontes: { ...base, pendentes: (x) => (x === "teste" ? [{ em: Date.now(), texto: "guardada" }] : []), reenviar: () => new Promise((k) => setTimeout(() => k([{ ok: true, protocolo: "DEM-20261229-TROCA001" }]), 1500)) } }); });
  await p.waitForSelector(".ec-pendente [data-ec=reenviar]", { state: "attached" }); await vigiar(p); await p.evaluate(() => document.querySelector(".ec-pendente [data-ec=reenviar]").click()); await projeto(p, "outro"); await p.waitForTimeout(4000);
  assert.deepEqual(await p.evaluate(() => EstudioConversa.rastros()), []); assert.deepEqual(await mistura(p), []); assert.deepEqual(erros, []); await c.close();
});
