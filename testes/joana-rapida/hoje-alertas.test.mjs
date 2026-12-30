// D4 (30/12) · Hoje 2.7.0: "para aprovar" só conta aprovações, alertas têm nome próprio, a faixa mostra o que o botão soma e mensagem a caminho não é falha.
// Bancada do historico-caixa.test.mjs, lida dele. Dados fictícios. Uso: node --test --test-concurrency=1 testes/joana-rapida/hoje-alertas.test.mjs   (FOTOS=<pasta>)
import { test } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { pathToFileURL } from "node:url";
const RAIZ = new URL("../../", import.meta.url).pathname, orig = fs.readFileSync(RAIZ + "testes/joana-rapida/historico-caixa.test.mjs", "utf8"), fim = orig.indexOf("\nfor (const tela of Object.keys(TELAS)) test("), raizTxt = 'new URL("../../", import.meta.url).pathname';
assert.ok(fim > 0 && orig.split(raizTxt).length === 2, "a bancada do D7 mudou");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ha-")), arq = path.join(tmp, "bancada.mjs");
fs.writeFileSync(arq, orig.slice(0, fim).replace(raizTxt, JSON.stringify(RAIZ)) + "\nexport { aparelho, aba, quieto, projeto, pronta, foto };\n");
const { aparelho, aba, quieto, projeto, pronta, foto } = await import(pathToFileURL(arq).href); fs.rmSync(tmp, { recursive: true });
const P = "DEM-20261229-HOJE0001", ev = (seq, tipo, autor, texto, em, prot = P) => ({ prot, seq, tipo, autor, por: autor === "joana" ? "joana" : "Renato", texto, em });
const dec = (n, motivo, de = 100) => Array.from({ length: n }, (_, i) => ({ id: de + i, tarefa: "TSK-20261230-FICT" + (de + i), motivo, titulo: `Trabalho de exemplo ${de + i}` }));
/** o caso real das 20h16: 1 pedido e 4 entregas para aprovar, 26 + 1 alertas e 1 pedido da Joana, 2 avisos dos desenvolvedores */
const REAL = [...dec(4, "aprovacao", 10), ...dec(26, "agente_parado", 100), ...dec(1, "impedimento", 200), ...dec(1, "limite_tentativas", 210)];
async function preparar(p, { decisoes = [], avisos = 0, pedidos = 0 } = {}) {
  await p.evaluate(({ decisoes, avisos, pedidos }) => {
    E.resumo = { ...(E.resumo || {}), decisoes }; E.classes = { 999: "teste_tecnico" }; window.__avisos = avisos;
    const r = rest; window.rest = rest = (c) => (c.startsWith("pedidos?select=id,projeto,titulo,versao,etapa") && pedidos ? Promise.resolve([{ id: 1, projeto: "teste", titulo: "Versão de exemplo", versao: 7, etapa: 4, status: "aguardando" }]) : r(c));
    window.__sec = EstudioDia.anexar({ id: "exemplo", titulo: "Avisos de exemplo", vazio: "Nenhum", no: document.createElement("div"), contar: () => window.__avisos, sub: (n) => `${n} ${n === 1 ? "aviso" : "avisos"}` });
  }, { decisoes, avisos, pedidos }); await p.evaluate(() => EstudioDia.atualizar());
}
const ve = (p) => p.evaluate(() => { const n = document.getElementById("edHojeN"); return { botao: n.hidden ? 0 : Number(n.textContent), faixa: (document.getElementById("edFaixa")?.textContent || "").replace(/\s*Ver$/, "").trim() }; });
const soma = (faixa) => faixa.replace("Hoje:", "").split(" · ").filter((x) => /aprovar|alerta|falha|aviso/.test(x)).reduce((n, x) => n + Number(x.trim().match(/^\d+/)[0]), 0);

for (const tela of ["tablet-paisagem", "tablet-retrato", "notebook-1366"]) test(`HA-01 ${tela}: o caso das 20h16 separa 6 pedidos a ele, 27 alertas e 2 avisos; a faixa soma o mesmo que o botão`, async () => {
  const { c } = await aparelho(tela), { p, erros } = await aba(c); await quieto(p, 12); await preparar(p, { decisoes: [...REAL, { id: 999, tarefa: "T", motivo: "agente_parado", titulo: "teste técnico" }], avisos: 2, pedidos: 1 });
  const v = await ve(p); assert.deepEqual(v, { botao: 35, faixa: "Hoje: 6 para aprovar · 27 alertas · 2 avisos" }); assert.equal(soma(v.faixa), v.botao); await foto(p, "faixa-" + tela);
  await p.evaluate(() => EstudioDia.abrir()); await p.waitForTimeout(400); assert.match(await p.innerText("#edSub"), /^6 itens precisam de você · 27 alertas · 2 avisos/);
  const blocos = await p.evaluate(() => [...document.querySelectorAll("#edCorpo .ed-bloco")].map((b) => [b.querySelector("h3").firstChild.textContent.trim(), b.querySelector("h3 .ed-q")?.textContent || "", b.innerText]));
  assert.deepEqual(blocos.slice(0, 2).map((b) => b.slice(0, 2)), [["Precisa de você", "6"], ["Alertas dos trabalhos", "27"]]); assert.equal(blocos.find((b) => b[0] === "Avisos de exemplo")[1], "2");
  assert.match(blocos[1][2], /26 agente parado · 1 limite de tentativas/i); assert.match(blocos[1][2], /Não são aprovações/); assert.match(blocos[0][2], /5 itens no registro de homologação/);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll("#edResumo .ed-r")].map((x) => [x.dataset.k, x.scrollWidth <= x.clientWidth])), [["aguardando", true], ["falhas", true], ["aprovacoes", true], ["alertas", true], ["espera", true]]);
  await foto(p, "hoje-" + tela); await p.locator('#edCorpo .ed-alerta [data-acao="ir:aprovacoes"]').click(); await p.waitForTimeout(300); assert.equal(await p.evaluate(() => E.vista), "aprovacoes");
  assert.deepEqual(erros, []); await c.close();
});
test("HA-02 mensagem a caminho não conta como falha; parada há mais de 30 s ou sem o anexo, conta", async () => {
  const { c, d4 } = await aparelho(), { p, erros } = await aba(c); await quieto(p, 12); await preparar(p); assert.deepEqual(await ve(p), { botao: 0, faixa: "" });
  d4.espera = 4000; await p.fill("#txt", "mensagem que demora a ser confirmada"); await p.locator("#btEnv").tap(); await p.waitForFunction(() => SolCanalJoana.pendentes().length === 1); await p.evaluate(() => EstudioDia.atualizar());
  assert.deepEqual(await ve(p), { botao: 0, faixa: "" }); await quieto(p, 14); d4.espera = 0; await p.evaluate(() => EstudioDia.atualizar()); assert.equal((await ve(p)).botao, 0);
  for (const [x, n] of [[{ em: 31e3 }, 1], [{ em: 29e3 }, 0], [{ em: 0, precisa_anexar: true }, 1]]) {
    const r = await p.evaluate(async (x) => { const o = SolCanalJoana.pendentes; SolCanalJoana.pendentes = () => [{ ...x, chave: "k", projeto: "teste", texto: "exemplo", em: new Date(Date.now() - x.em).toISOString(), anexos: [] }]; try { return (await EstudioDia.atualizar()).envios.length; } finally { SolCanalJoana.pendentes = o; } }, x); assert.equal(r, n, JSON.stringify(x));
    const v = await ve(p); assert.equal(soma(v.faixa || "Hoje:"), v.botao); }
  assert.deepEqual(erros, []); await c.close();
});
test("HA-03 aviso que chega ou é fechado muda a faixa na hora; só alertas não diz “Nada pendente”; motivo novo vira alerta, nunca aprovação", async () => {
  const { c } = await aparelho(), { p, erros } = await aba(c); await quieto(p, 12); await preparar(p, { decisoes: [...dec(1, "agente_parado"), ...dec(1, "motivo_novo", 300)] });
  assert.deepEqual(await ve(p), { botao: 2, faixa: "Hoje: 2 alertas" }); await p.evaluate(() => EstudioDia.abrir()); assert.match(await p.innerText("#edSub"), /^Nada para aprovar · 2 alertas/); await p.evaluate(() => EstudioDia.fechar());
  await p.evaluate(() => { window.__avisos = 1; __sec.mudou(); }); assert.deepEqual(await ve(p), { botao: 3, faixa: "Hoje: 2 alertas · 1 aviso" });
  await p.evaluate(() => { window.__avisos = 0; __sec.mudou(); }); assert.deepEqual(await ve(p), { botao: 2, faixa: "Hoje: 2 alertas" });
  await p.evaluate(() => { E.resumo.decisoes = []; return EstudioDia.atualizar(); }); assert.deepEqual(await ve(p), { botao: 0, faixa: "" });
  assert.deepEqual(erros, []); await c.close();
});
