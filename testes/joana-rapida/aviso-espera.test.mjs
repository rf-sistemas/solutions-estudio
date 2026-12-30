// D4 (30/12) · aviso da rotina para a pessoa ler: evento "andamento" com o campo "aviso" (espera | parado). Contrato: solutions-tests claude/d4-aviso-espera, aviso-espera-20261230/LEIA-ME.md
// Bancada do historico-caixa.test.mjs, lida dele. Dados fictícios. Uso: node --test --test-concurrency=1 testes/joana-rapida/aviso-espera.test.mjs   (FOTOS=<pasta>)
import { test } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { pathToFileURL } from "node:url";
const RAIZ = new URL("../../", import.meta.url).pathname, orig = fs.readFileSync(RAIZ + "testes/joana-rapida/historico-caixa.test.mjs", "utf8"), fim = orig.indexOf("\nfor (const tela of Object.keys(TELAS)) test("), raizTxt = 'new URL("../../", import.meta.url).pathname';
assert.ok(fim > 0 && orig.split(raizTxt).length === 2, "a bancada do D7 mudou");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "av-")), arq = path.join(tmp, "bancada.mjs");
fs.writeFileSync(arq, orig.slice(0, fim).replace(raizTxt, JSON.stringify(RAIZ)) + "\nexport { aparelho, aba, quieto, projeto, pronta, foto };\n");
const { aparelho, aba, quieto, projeto, pronta, foto } = await import(pathToFileURL(arq).href); fs.rmSync(tmp, { recursive: true });
const P5 = "DEM-20261221-HIST0005", ESPERA = "Sobre “Criar a tela de escala de exemplo, com testes”: a correção que o D3 pediu está esperando, porque não há janela de trabalho com tempo e saldo para o D1. Depois de 72 horas ela não abre sozinha: preciso que você abra uma. Nada se perdeu.";
const PARADO = "Sobre “Criar a tela de escala de exemplo, com testes”: o trabalho parou depois de três correções e " + "preciso que você decida como seguir. ".repeat(28).trim() + " Fim do aviso.";
const andamento = (d4, texto, em, extra = {}) => d4.ev.push({ prot: P5, seq: ++d4.seq, tipo: "andamento", autor: "servidor", por: "rotina:joana-integral", texto, em, ...extra });
const buscar = async (p, n) => { await p.evaluate(() => EstudioJoana.buscar()); await quieto(p, n); };
const ultimas = (p, n) => p.evaluate((n) => [...document.querySelectorAll("#fio > .m")].filter((x) => x.getBoundingClientRect().height > 0).slice(-n).map((x) => ({ aviso: x.dataset.aviso || "", texto: x.querySelector(".corpo").textContent,
  titulo: getComputedStyle(x.querySelector(".corpo"), "::before").content.replace(/^"|"$|^none$/g, ""), hora: getComputedStyle(x, "::after").content.replace(/^"|"$/g, ""), cortado: x.querySelector(".corpo").scrollHeight > x.querySelector(".corpo").clientHeight + 1 || x.scrollWidth > x.clientWidth + 1 })), n);
const EM = "2026-12-30T12:47:13-03:00", EM2 = "2026-12-30T13:05:00-03:00";

for (const tela of ["tablet-paisagem", "tablet-retrato", "notebook-1366"]) test(`AV-01 ${tela}: "espera" e "parado" saem inteiros, com título, dia e hora de "em"; recarregar e reabrir mostram o mesmo`, async () => {
  const { c, d4 } = await aparelho(tela), { p, erros } = await aba(c); await quieto(p, 12);
  andamento(d4, ESPERA, EM, { aviso: "espera" }); await buscar(p, 13); andamento(d4, PARADO, EM2, { aviso: "parado" }); await buscar(p, 14);
  const certo = [{ aviso: "espera", texto: ESPERA, titulo: "Trabalho esperando", hora: "30/12 às 12:47", cortado: false }, { aviso: "parado", texto: PARADO, titulo: "Trabalho parado: precisa da sua decisão", hora: "30/12 às 13:05", cortado: false }];
  assert.ok(PARADO.length > 1000 && PARADO.length <= 1200); assert.deepEqual(await ultimas(p, 2), certo); await foto(p, "aviso-" + tela);
  await p.reload(); await pronta(p); await quieto(p, 14); assert.deepEqual(await ultimas(p, 2), certo);
  await projeto(p, "outro"); await p.waitForTimeout(800); assert.equal(await p.locator("#fio > .m[data-aviso]").count(), 0); await projeto(p, "teste"); await quieto(p, 14); assert.deepEqual(await ultimas(p, 2), certo);
  assert.deepEqual(erros, []); await c.close();
});
test("AV-02 sem o campo, com valor desconhecido ou em outro tipo de evento: fica como hoje", async () => {
  const { c, d4 } = await aparelho(), { p, erros } = await aba(c); await quieto(p, 12);
  andamento(d4, "passo comum", EM); andamento(d4, "valor novo", EM, { aviso: "outro" }); andamento(d4, "campo vazio", EM, { aviso: null }); andamento(d4, "entrega comum", EM, { tipo: "entrega", aviso: "espera" }); await buscar(p, 16);
  assert.deepEqual((await ultimas(p, 4)).map((x) => [x.aviso, x.titulo, x.texto]), [["", "", "Andamento: passo comum"], ["", "", "Andamento: valor novo"], ["", "", "Andamento: campo vazio"], ["", "", "Entrega: entrega comum"]]);
  assert.deepEqual(erros, []); await c.close();
});
test("AV-03 depois do “continua” dele: o aviso entra abaixo, sem repetir, e não conta como resposta da Joana ao pedido", async () => {
  const { c, d4 } = await aparelho(), { p, erros } = await aba(c); await quieto(p, 12); d4.atraso = 20000;
  await p.fill("#txt", "continua o trabalho da escala"); await p.locator("#btEnv").tap(); await quieto(p, 13); const prot = d4.posts[0].prot;
  d4.ev.push({ prot, seq: ++d4.seq, tipo: "andamento", autor: "servidor", por: "rotina:joana-integral", texto: ESPERA, em: new Date().toISOString(), aviso: "espera" });
  await buscar(p, 14); await buscar(p, 14); const u = await ultimas(p, 2); assert.deepEqual(u.map((x) => x.texto), ["continua o trabalho da escala", ESPERA]);
  assert.equal(await p.evaluate((x) => EstudioConversa.estadoDe(x.filter((e) => e.prot === x.at(-1).prot)).final, d4.ev), null);
  assert.deepEqual(erros, []); await c.close();
});
test("AV-04 o Hoje avisa a chegada sem somar no número, copiar leva só o texto, e HTML no aviso não vira página", async () => {
  const { c, d4 } = await aparelho(), { p, erros } = await aba(c); await quieto(p, 12); const sujo = ESPERA + " <img src=x onerror=\"window.__mal=1\">";
  await projeto(p, "outro"); await p.waitForTimeout(500); await projeto(p, "teste"); await quieto(p, 12); await p.evaluate(() => EstudioDia.atualizar());
  andamento(d4, sujo, new Date(Date.now() + 1000).toISOString(), { aviso: "parado" }); await buscar(p, 13);
  const h = await p.evaluate(async () => { const d = await EstudioDia.atualizar(); return [d.total, d.joana.length, d.joana[0]?.texto]; }); assert.deepEqual(h, [0, 1, sujo]);
  await p.evaluate(() => { window.copiar = (t) => { window.__copiado = t; }; }); await p.evaluate(() => [...document.querySelectorAll("#fio > .m[data-aviso] .cop")].at(-1).click());
  assert.equal(await p.evaluate(() => window.__copiado), sujo); assert.equal(await p.evaluate(() => window.__mal), undefined); assert.equal(await p.locator("#fio > .m[data-aviso] img[src=x]").count(), 0);
  assert.deepEqual(erros, []); await c.close();
});
