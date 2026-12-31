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
const topo = (p) => p.evaluate(() => { const n = document.getElementById("edHojeN"); return n && !n.hidden ? n.textContent : ""; }), REG = /\/pts-hml\/pts\/v1\/painel\/resumo/;
const PED = [{ id: 1, projeto: "teste", titulo: "Versão de exemplo", versao: 7, etapa: 4, status: "aguardando" }];
/** guarda tudo o que o botão chegou a mostrar desde a abertura da página */
const vigiar = (c) => c.addInitScript(() => { window.__viu = []; const olha = () => { const n = document.getElementById("edHojeN"), t = n && !n.hidden ? n.textContent : ""; if (t && window.__viu.at(-1) !== t) window.__viu.push(t); requestAnimationFrame(olha); }; requestAnimationFrame(olha); });
test("HA-04 o caso das 20h26: ao abrir, enquanto a lista da homologação não chega o botão mostra “…”, nunca um número menor; quando ela chega, conta na hora", async () => {
  const { c } = await aparelho(); let solta; const espera = new Promise((ok) => (solta = ok)); await vigiar(c);
  await c.route(REG, async (r) => { await espera; await r.fulfill({ json: { tarefas: [], agentes: [], decisoes: REAL } }); }); await c.route(/\/rest\/v1\/pedidos\?select=id,projeto,titulo,versao,etapa/, (r) => r.fulfill({ json: PED }));
  const { p, erros } = await aba(c); await quieto(p, 12); await p.waitForTimeout(1200); assert.equal(await topo(p), "…"); assert.match(await p.innerText("#edFaixa"), /1 para aprovar · carregando o resto…/); await foto(p, "abrindo");
  await p.evaluate(() => EstudioDia.abrir()); assert.match(await p.innerText("#edSub"), /^Carregando a lista completa… · 1 até agora/); assert.match(await p.innerText('#edResumo [data-k="aprovacoes"]'), /^…/); await p.evaluate(() => EstudioDia.fechar());
  solta(); await p.waitForFunction(() => document.getElementById("edHojeN").textContent === "33", null, { timeout: 2500 }); assert.deepEqual(await ve(p), { botao: 33, faixa: "Hoje: 6 para aprovar · 27 alertas" });
  assert.deepEqual(await p.evaluate(() => window.__viu), ["…", "33"]); assert.deepEqual(erros, []); await c.close();
});
test("HA-05 leitura que falha: o botão diz “1+” e a faixa avisa; tenta de novo e completa; quem não tem acesso ao registro não fica com aviso", async () => {
  const { c } = await aparelho(); let ok = false; await c.route(REG, (r) => (ok ? r.fulfill({ json: { tarefas: [], agentes: [], decisoes: REAL } }) : r.fulfill({ status: 500, json: {} }))); await c.route(/\/rest\/v1\/pedidos\?select=id,projeto,titulo,versao,etapa/, (r) => r.fulfill({ json: PED }));
  const { p } = await aba(c); await quieto(p, 12); await p.waitForTimeout(1000); await p.evaluate(() => EstudioDia.atualizar()); assert.equal(await topo(p), "1+"); assert.match(await p.innerText("#edFaixa"), /1 para aprovar · lista incompleta, tentando de novo/);
  ok = true; await p.waitForTimeout(500); await p.evaluate(() => EstudioDia.atualizar()); await p.waitForFunction(() => document.getElementById("edHojeN").textContent === "33", null, { timeout: 4000 }); await c.close();
  const b = await aparelho(); await b.c.route(REG, (r) => r.fulfill({ status: 403, json: {} })); const x = await aba(b.c); await quieto(x.p, 12); await x.p.waitForTimeout(1500); await x.p.evaluate(() => EstudioDia.atualizar()); assert.deepEqual(await ve(x.p), { botao: 0, faixa: "" }); await b.c.close();
});
test("HA-06 o caso das 20h21: a resposta chega, a pessoa vai a outro aplicativo e volta (com ou sem recarregar) sem tocar: o aviso aparece logo na volta; sem sair, com 1 min; só tocar em Ler o tira", async () => {
  const vis = (p, v) => p.evaluate((v) => { for (const [k, x] of [["visibilityState", v], ["hidden", v === "hidden"]]) Object.defineProperty(document, k, { configurable: true, get: () => x }); document.dispatchEvent(new Event("visibilitychange")); }, v), avanca = (p, ms) => p.evaluate((ms) => { const r = Date.now; Date.now = () => r() + ms; }, ms);
  for (const caso of ["volta", "recarrega", "antes", "fica"]) {
    const { c } = await aparelho(), { p, erros } = await aba(c); await quieto(p, 12); await p.waitForTimeout(500); await p.fill("#txt", "que dia é hoje?"); await p.locator("#btEnv").tap(); if (caso === "antes") await vis(p, "hidden"); else await quieto(p, 14); await p.waitForTimeout(1500); await p.evaluate(() => EstudioJoana.buscar());
    assert.equal(await p.locator("#edFaixa").count(), 0, "não pula na frente de quem conversa");
    if (caso === "recarrega") { await c.addInitScript(() => { const r = Date.now; Date.now = () => r() + 240e3; }); await p.reload(); await pronta(p); }
    else if (caso === "fica") { await p.evaluate(() => EstudioDia.atualizar()); await avanca(p, 58e3); await p.evaluate(() => EstudioDia.atualizar()); }
    else { await vis(p, "hidden"); await avanca(p, 240e3); await vis(p, "visible"); }
    await p.waitForFunction(() => /1 resposta nova da Joana/.test(document.getElementById("edNova")?.textContent || ""), null, { timeout: 5000 }).catch(() => assert.fail("sem aviso: " + caso)); if (caso === "volta") await foto(p, "volta");
    await p.touchscreen.tap(700, 400); await p.waitForTimeout(700); await p.evaluate(() => EstudioDia.atualizar()); assert.equal(await p.locator("#edNova").count(), 1, "um toque na conversa não tira: " + caso);
    await p.locator("#edNova").tap(); await p.waitForFunction(() => !document.getElementById("edNova") && EstudioDia.estado().ultimo.joana.length === 0, null, { timeout: 5000 }); assert.deepEqual(erros, []); await c.close();
  }
});
test("HA-07 menu, Painel geral e Aprovações usam o número do Hoje; os alertas têm lista própria, com os mesmos botões, e nada some", async () => {
  const { c } = await aparelho(); await c.route(REG, (r) => r.fulfill({ json: { tarefas: [], agentes: [], decisoes: [...REAL, { id: 999, tarefa: "T", motivo: "agente_parado", titulo: "teste técnico" }] } })); await c.route(/\/rest\/v1\/aprovacoes_classe/, (r) => r.fulfill({ json: [{ id: 1, decisao: 999, classe: "teste_tecnico", motivo: "exemplo", por: "D3", em: "2026-12-30T12:00:00Z" }] })); await c.route(/\/rest\/v1\/pedidos\?select=id[^&]*(titulo|&etapa=eq\.4)/, (r) => r.fulfill({ json: PED }));
  const { p, erros } = await aba(c); await quieto(p, 12); await p.waitForFunction(() => document.getElementById("edHojeN").textContent === "33"); assert.equal(await p.textContent('#menuGestao [data-v="aprovacoes"] .n'), "6");
  await p.evaluate(() => ir("painel")); assert.equal(await p.textContent("#conteudo .kpi b"), "6"); assert.match(await p.innerText('#conteudo [data-ap="alertas"]'), /27 alertas dos trabalhos/); await foto(p, "painel");
  await p.locator('#conteudo [data-ap="alertas"]').click(); await p.waitForSelector("#apf"); const abas = () => p.evaluate(() => [...document.querySelectorAll("#apf button")].map((b) => b.textContent + (b.classList.contains("at") ? "*" : "")));
  assert.deepEqual(await abas(), ["Precisam de você (6)", "Alertas (27)*", "Testes técnicos (1)"]); assert.equal(await p.locator("#apc .apv").count(), 27); assert.deepEqual(await p.evaluate(() => [...document.querySelector("#apc .apv .acoes").children].map((b) => b.textContent)), ["Ver", "Liberar", "Cancelar", "É teste"]); await foto(p, "alertas");
  await p.locator('#apf [data-f="minhas"]').click(); assert.equal(await p.locator("#apc .apv").count(), 5); assert.match(await p.innerText("#apc"), /Impedimento/); assert.equal(await p.locator("#apc [data-proj]").count(), 1); await p.locator('#apf [data-f="tec"]').click(); assert.equal(await p.locator("#apc .apv").count(), 1);
  await p.evaluate(() => EstudioDia.abrir()); await p.locator("#edCorpo .ed-alerta [data-acao]").click(); await p.waitForFunction(() => document.querySelector("#apf .at")?.dataset.f === "alertas"); await p.evaluate(() => ir("aprovacoes")); assert.equal((await abas())[0], "Precisam de você (6)*"); assert.deepEqual(erros, []); await c.close();
});
test("HA-08 (R-03 do D8) a rede cai no envio: conta uma falha só, depois de 30 s; quando a mensagem chega, volta a zero sem tocar em Dispensar", async () => {
  const { c, d4 } = await aparelho(), { p, erros } = await aba(c); await quieto(p, 12); d4.postFalha = true; await p.fill("#txt", "mensagem sem rede"); await p.locator("#btEnv").tap(); await p.waitForFunction(() => /Sem conexão agora/.test(document.getElementById("aviso").textContent)); await p.waitForTimeout(400);
  await p.evaluate(() => EstudioDia.atualizar()); assert.equal((await ve(p)).botao, 0); await p.evaluate(() => { const r = Date.now; Date.now = () => r() + 31e3; }); await p.evaluate(() => EstudioDia.atualizar()); assert.deepEqual(await ve(p), { botao: 1, faixa: "Hoje: 1 falha" });
  d4.postFalha = false; await p.evaluate(() => SolCanalJoana.retomar({ projeto: "teste", token: sessao.access_token, func: FUNC, anon: CONFIG.anon })); await p.evaluate(() => EstudioDia.atualizar()); assert.equal((await ve(p)).botao, 0); assert.deepEqual(erros, []); await c.close();
});

test("HA-11 (30/12 22h59, 'se teve, eu não vi') resposta em 3 s e um toque ao sair: na volta o aviso está lá, em 3 telas; responder também o tira; depois de lido, recarregar não o traz de volta", async () => {
  const vis = (p, v) => p.evaluate((v) => { for (const [k, x] of [["visibilityState", v], ["hidden", v === "hidden"]]) Object.defineProperty(document, k, { configurable: true, get: () => x }); document.dispatchEvent(new Event("visibilitychange")); }, v);
  for (const [tela, fim] of [["tablet-paisagem", "ler"], ["tablet-retrato", "responder"], ["notebook-1366", "ler"]]) {
    const { c } = await aparelho(tela), { p, erros } = await aba(c); await quieto(p, 12); await p.waitForTimeout(500); await p.fill("#txt", "que dia da semana é hoje?"); await p.click("#btEnv"); await quieto(p, 14); await p.waitForTimeout(500);
    await p.evaluate(() => document.getElementById("msgs").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))); await vis(p, "hidden"); await p.evaluate(() => { const r = Date.now; Date.now = () => r() + 120e3; }); await vis(p, "visible");
    await p.waitForSelector("#edNova", { timeout: 5000 }); await foto(p, "fica-" + tela); const cx = await p.locator("#edNova").boundingBox(); assert.ok(cx.height >= 44 && cx.width >= 300, "alvo grande para o dedo"); assert.equal(await p.locator("#edHojeN").isHidden(), true, "não entra no número do Hoje");
    const antiga = await p.evaluate(() => EstudioDia.estado().ultimo.joana[0].id);
    if (fim === "ler") { await p.click("#edNova"); await p.waitForFunction(() => document.querySelector(".m.joana.ed-lida")); } else { await p.fill("#txt", "obrigado"); await p.click("#btEnv"); }
    // ao responder, só a resposta antiga sai: a que chega para o "obrigado" é outra (e o relógio da página está 2 min à frente do servidor da bancada)
    await p.waitForFunction((id) => !EstudioDia.estado().ultimo.joana.some((m) => m.id === id), antiga, { timeout: 8000 }); if (fim === "ler") assert.equal(await p.locator("#edNova").count(), 0);
    if (fim === "ler") { await p.reload(); await pronta(p); await quieto(p, 14); await p.waitForTimeout(1000); await p.evaluate(() => EstudioDia.atualizar()); assert.equal(await p.locator("#edNova").count(), 0, "já lida"); }
    assert.deepEqual(erros, []); await c.close();
  }
});
test("HA-12 (D3) abriu a conversa vindo de outro projeto ou de outra tela, mandou logo, a resposta veio antes da leitura seguinte do Hoje e saiu sem ler: na volta o aviso está lá", async () => {
  const vis = (p, v) => p.evaluate((v) => { for (const [k, x] of [["visibilityState", v], ["hidden", v === "hidden"]]) Object.defineProperty(document, k, { configurable: true, get: () => x }); document.dispatchEvent(new Event("visibilitychange")); }, v);
  for (const de of ["projeto", "tela"]) {
    const { c } = await aparelho("tablet-paisagem"), { p, erros } = await aba(c); await quieto(p, 12); await p.evaluate(() => EstudioDia.atualizar()); await p.waitForTimeout(500);
    if (de === "projeto") { await projeto(p, "outro"); await p.waitForTimeout(500); await p.evaluate(() => EstudioDia.atualizar()); await projeto(p, "teste"); }
    else { await p.evaluate(() => ir("painel")); await p.waitForTimeout(500); await p.evaluate(() => EstudioDia.atualizar()); await p.evaluate(() => ir("conversa")); }
    await p.waitForTimeout(800); await p.fill("#txt", "que dia da semana é hoje?"); await p.click("#btEnv"); await quieto(p, 14); await p.evaluate(() => EstudioJoana.buscar()); await p.waitForTimeout(900);
    await vis(p, "hidden"); await p.evaluate(() => { const r = Date.now; Date.now = () => r() + 120e3; }); await vis(p, "visible"); await p.waitForSelector("#edNova", { timeout: 5000 });
    assert.deepEqual(erros, []); await c.close();
  }
});
test("HA-13 (K-04 do D8) volta com a rede lenta: a leitura passa de 5 s e um toque vem antes dela; o aviso não se perde", async () => {
  const vis = (p, v) => p.evaluate((v) => { for (const [k, x] of [["visibilityState", v], ["hidden", v === "hidden"]]) Object.defineProperty(document, k, { configurable: true, get: () => x }); document.dispatchEvent(new Event("visibilitychange")); }, v);
  const { c, d4 } = await aparelho("tablet-paisagem", { atraso: 2000 }), { p, erros } = await aba(c); await quieto(p, 12); await p.waitForTimeout(500); await p.fill("#txt", "que dia da semana é hoje?"); await p.click("#btEnv"); await quieto(p, 14);
  await vis(p, "hidden"); await p.evaluate(() => { const r = Date.now; Date.now = () => r() + 120e3; });
  let lenta = true; d4.getEspera = 7000; await c.route(/\/rest\/v1\/pedidos\?/, async (r) => { if (lenta) await new Promise((f) => setTimeout(f, 7000)); await r.fulfill({ json: [] }).catch(() => {}); });
  await vis(p, "visible"); await p.waitForTimeout(5600); await p.touchscreen.tap(700, 400); await p.waitForTimeout(300); lenta = false; d4.getEspera = 0; await p.waitForSelector("#edNova", { timeout: 45000 }); assert.deepEqual(erros, []); await c.close();
});
