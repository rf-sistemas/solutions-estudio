// D7 · PIL-03 na Central "Hoje": o index.html deste ramo, com o encaixe LIGADO só aqui, contra o banco do laboratório do D1. Roda por testes/aviso-hoje/rodar.sh.
import test, { after, afterEach } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module";
import { abrir, PESSOAS, RAIZ } from "./laboratorio.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const lab = await abrir(), nav = await chromium.launch(), abertos = [], HTML = fs.readFileSync(path.join(RAIZ, "index.html"), "utf8"), FOTOS = process.env.FOTOS || "";
const SDK = fs.readFileSync(path.join(process.env.DEPS, "node_modules/@supabase/supabase-js/dist/umd/supabase.js"));
after(async () => { await nav.close(); await lab.fechar(); });
afterEach(async () => { while (abertos.length) await abertos.pop().close(); Object.assign(lab.rt, { ligado: true, atrasoSystem: 0, repetir: 1 }); Object.assign(lab.rpc, { falhar: false, atraso: 0, status: null }); await limpar(); });
const limpar = () => lab.semear([["delete from prova_eventos.dev_fila"], ["delete from pts_hml.ordem_atividade"]]);   // cada caso começa sem avisos
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const TELAS = { "notebook-1366": { width: 1366, height: 768 }, "tablet-paisagem": { width: 1280, height: 800 }, "tablet-retrato": { width: 800, height: 1280 }, celular: { width: 390, height: 844 } };
const PEDIDO = { id: 41, projeto: "teste", etapa: 4, status: "aguardando", versao: 7, titulo: "Prévia fictícia", criado_em: "2026-12-23T12:00:00Z" };
const DECISAO = { id: 30, tarefa: "TSK-20261223-FICT01", motivo: "aprovacao", titulo: "Entrega fictícia" };
/** Estúdio com login fictício, uma prévia e uma decisão esperando o Renato */
async function estudio({ tela = "notebook-1366", ligado = true, dev = true, vencido = false } = {}) {
  let html = HTML.replaceAll("https://lxotkjkthjviuectamtl.supabase.co", lab.url);
  assert.ok(html.includes('estudio-aviso.js" data-ligado="1"')); if (!ligado) html = html.replace('estudio-aviso.js" data-ligado="1"', 'estudio-aviso.js" data-ligado="0"');   // ligado, como está no ramo
  lab.rotas.set("/estudio.html", html);
  const ctx = await nav.newContext({ viewport: TELAS[tela], hasTouch: tela !== "notebook-1366", serviceWorkers: "block" }); abertos.push(ctx); const chamadas = [], estado = { vencido };
  await ctx.route((u) => !u.href.startsWith(lab.url), (r) => r.abort());
  await ctx.route("https://cdn.jsdelivr.net/npm/@supabase/**", (r) => r.fulfill({ contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }, body: SDK }));
  await ctx.route((u) => u.href.startsWith(lab.url) && /^\/(rest|functions)\//.test(u.pathname), (r) => {
    const q = r.request(), u = new URL(q.url()), c = u.pathname, corpo = q.postData() ? g(() => JSON.parse(q.postData())) : null; if (c.endsWith("/rpc/avisos_imediatos")) return estado.vencido ? r.fulfill({ status: 401, json: { code: "PGRST303", message: "JWT expired" } }) : r.continue();
    if (q.method() !== "GET") chamadas.push({ c, corpo });
    if (estado.vencido === "tudo" && c.startsWith("/rest/")) return r.fulfill({ status: 401, json: { message: "JWT expired" } });
    if (c.startsWith("/rest/v1/projetos")) return r.fulfill({ json: [{ id: "teste", nome: "Projeto de teste", codigo: "TST", sigla: "TS", cor: "#334155", ativo: true, ordem: 1 }] });
    if (c.startsWith("/rest/v1/pedidos")) return r.fulfill({ json: [PEDIDO] });
    if (c.endsWith("/estudio-motor")) return r.fulfill({ json: corpo?.acao === "aprovar" ? { pedido: { ...PEDIDO, etapa: 5 }, mensagens: [], versoes: [] } : { pedido: PEDIDO, mensagens: [{ de: "cliente", texto: "Mensagem fictícia" }], versoes: [] } });
    if (c.endsWith("/pts/v1/painel/resumo")) return r.fulfill({ json: { tarefas: [], agentes: [], decisoes: [DECISAO], ancora: null } });
    if (/\/pts\/v1\/decisoes\//.test(c)) return r.fulfill({ status: 201, json: {} });
    return r.fulfill({ json: c.startsWith("/rest/") ? [] : {} }); });
  await ctx.addInitScript(([id, dev]) => { if (window.top !== window || sessionStorage.getItem("ja")) return; sessionStorage.setItem("ja", "1"); localStorage.setItem("sol_semdev", String(!dev)); sessionStorage.setItem("sol_sessao", JSON.stringify({ access_token: "ana", user: { id, email: "ana@ficticio.test", user_metadata: { nome: "Ana" } } })); }, [PESSOAS.ana, dev]);
  const p = await ctx.newPage(); p.erros = []; p.chamadas = chamadas; p.estado = estado; p.on("pageerror", (e) => p.erros.push(e.message)); p.on("dialog", (d) => d.accept());
  await p.goto(lab.url + "/estudio.html"); await p.waitForFunction(() => window.EstudioDia?.estado().ultimo, null, { timeout: 15000 });
  if (ligado && !vencido) await p.waitForFunction(() => EstudioAvisoImediato.estado()?.ligado, null, { timeout: 15000 }); await espera(500); return p;
}
const g = (f) => { try { return f(); } catch { return null; } };
const concluir = async (o = {}, fase = "conclusao") => { const ord = await lab.ordem(o); return { ...ord, at: await lab.atividade(ord, fase) }; };
const chip = (p) => p.locator("#edAviso"), chegou = (p, ms = 3000) => chip(p).waitFor({ state: "visible", timeout: ms });
const abertosN = (p, n) => p.waitForFunction((n) => EstudioAvisoHoje.estado()?.abertos === n, n, { timeout: 4000 });
const foto = async (p, n) => { if (FOTOS) { await espera(250); await p.screenshot({ path: path.join(FOTOS, n + ".png") }); } };
/** posição de cada botão e quem está de fato por cima, no centro dele */
const retrato = (p, sels) => p.evaluate((sels) => sels.flatMap((s) => [...document.querySelectorAll(s)]).filter((e) => e.getBoundingClientRect().width).map((e) => { const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, t = document.elementFromPoint(x, y);
  return [e.id || e.dataset.r || e.dataset.acao || e.dataset.a || e.textContent.trim(), Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), y > innerHeight ? "fora da tela" : !!t && (e === t || e.contains(t))]; }), sels);

test("T01 aviso chega com a Central fechada: aparece na barra de cima e no número do Hoje; na Central, o cartão do D1", async () => {
  const p = await estudio(), antes = Number(await p.textContent("#edHojeN")), a = await concluir(); await chegou(p);
  assert.equal(await chip(p).innerText(), "Ordem concluída · Desenvolvedor 1 · Projeto de teste"); assert.equal(Number(await p.textContent("#edHojeN")), antes + 1); assert.equal(await p.locator(".avim-c:visible").count(), 0); await foto(p, "1-aviso-chegou-notebook");
  await chip(p).click(); const c = p.locator(`#edCorpo [data-secao=avisos] .avim-c[data-atividade="${a.at}"]`); await c.waitFor({ state: "visible" }); assert.match(await c.innerText(), new RegExp(a.codigo)); assert.match(await c.innerText(), /Tarefa no PTS: atribuída/);
  assert.match(await p.textContent("#edSub"), /· 1 aviso/); assert.equal(await chip(p).isVisible(), false); await foto(p, "2-central-notebook"); assert.deepEqual(p.erros, []); });
test("T02 botões da prévia (Pedir ajuste, Aprovar, Publicar) não mudam de lugar nem ficam cobertos, e continuam funcionando", async () => {
  for (const tela of Object.keys(TELAS)) { await limpar(); const p = await estudio({ tela }), sels = ["#btAj", "#btAprovar", "#btAp", "#abas button"]; await p.locator("#btAprovar").scrollIntoViewIfNeeded(); await espera(300);
    const antes = await retrato(p, sels), lado = await p.evaluate(() => document.documentElement.scrollWidth); assert.equal(antes.filter((x) => /^bt/.test(x[0]) && x[5] === true).length, 3, tela + ": " + JSON.stringify(antes)); for (let i = 0; i < 4; i++) await concluir(i % 2 ? { estado: "impedida" } : {}, i % 2 ? "impedimento" : "conclusao"); await chegou(p); await abertosN(p, 4); const larg = (await chip(p).boundingBox()).width; assert.ok(larg >= 150, `${tela}: aviso com ${larg} px`); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= lado, tela + ": o aviso alargou a página");
    assert.deepEqual(await retrato(p, sels), antes, tela); await foto(p, "3-aprovar-livre-" + tela);
    await p.locator("#btAprovar").click(); assert.match(await p.textContent("#apEstado"), /Aprovada por/, tela); assert.equal(p.chamadas.filter((x) => x.corpo?.acao === "aprovar").length, 0, "aprovar não publica");
    await p.locator("#btAp").click(); await p.waitForFunction(() => E.pedido.etapa === 5); assert.equal(p.chamadas.filter((x) => x.corpo?.acao === "aprovar").length, 1); assert.deepEqual(p.erros, []); await p.context().close(); } });
test("T03 tela Aprovações: Aprovar, Rejeitar e Cancelar no mesmo lugar; a decisão sai uma vez, para a tarefa certa", async () => {
  for (const tela of ["notebook-1366", "tablet-retrato"]) { await limpar(); const p = await estudio({ tela }); await p.evaluate(() => ir("aprovacoes")); await p.locator("[data-d]").first().waitFor(); await espera(300);
    const antes = await retrato(p, ["[data-d]", "[data-cl]"]); assert.ok(antes.length >= 4 && antes.every((x) => x[5] === true), JSON.stringify(antes)); await concluir(); await chegou(p); assert.deepEqual(await retrato(p, ["[data-d]", "[data-cl]"]), antes);
    await p.locator('[data-d][data-r="aprovada"]').click(); await p.locator("#jSim").click(); await espera(300); const d = p.chamadas.filter((x) => /decisoes/.test(x.c)); assert.equal(d.length, 1); assert.ok(d[0].c.endsWith("/decisoes/30") && d[0].corpo.resultado === "aprovada"); await p.context().close(); } });
test("T04 Central aberta: o aviso entra abaixo de Precisa de você e não empurra Ver prévia e aprovar", async () => {
  const p = await estudio({ tela: "tablet-paisagem" }); await p.evaluate(() => EstudioDia.abrir()); await espera(400); const s = ['[data-acao^="previa:"]', '[data-acao="ir:aprovacoes"]'], antes = await retrato(p, s); assert.ok(antes.length === 2 && antes.every((x) => x[5] === true), JSON.stringify(antes));
  await concluir(); await p.locator("#edCorpo .avim-c").waitFor({ state: "visible" }); assert.deepEqual(await retrato(p, s), antes); assert.equal(await p.locator("#edAviso:visible").count(), 0); await foto(p, "4-central-tablet"); });
test("T05 o redesenho da Central guarda o cartão e o foco; fechar o aviso baixa o número e ele não volta", async () => {
  const p = await estudio(), n = Number(await p.textContent("#edHojeN")), a = await concluir(); await chegou(p); await chip(p).click(); const x = p.locator(`.avim-c[data-atividade="${a.at}"] .avim-x`); await espera(300);   // a Central põe o foco no Fechar dela ao abrir
  await x.focus(); for (let i = 0; i < 5; i++) { await p.evaluate(() => EstudioDia.atualizar()); assert.equal(await x.evaluate((e) => e === document.activeElement), true); }
  await x.click(); await abertosN(p, 0); assert.equal(Number(await p.textContent("#edHojeN")), n); await p.reload(); await p.waitForFunction(() => window.EstudioAvisoImediato?.estado()?.ligado); await espera(500); assert.equal(await p.evaluate(() => EstudioAvisoHoje.estado().abertos), 0); });
test("T06 sistema em tela cheia: o aviso vai para a faixa de cima, sem mexer nos botões dela, e abre a Central", async () => {
  for (const tela of ["notebook-1366", "tablet-paisagem", "tablet-retrato"]) { await limpar(); const p = await estudio({ tela }); await p.evaluate(() => { EstudioModos.definir ? EstudioModos.definir("sistema") : document.dispatchEvent(new KeyboardEvent("keydown", { key: "3", code: "Digit3", altKey: true, bubbles: true })); }); await p.waitForFunction(() => document.body.classList.contains("em-sistema")); await espera(300);
    const s = [".em-faixa button:not(#edAviso)", "#btAprovar", "#btAp"], antes = await retrato(p, s); await concluir(); await p.waitForFunction(() => document.querySelector(".em-esp #edAviso:not([hidden]), .em-voltar[data-avisos='1']")); assert.equal(await p.locator(".em-voltar[data-avisos]").count(), tela === "tablet-retrato" ? 1 : 0, tela); assert.deepEqual(await retrato(p, s), antes, tela); await foto(p, "5-tela-cheia-" + tela);
    if (await chip(p).isVisible()) { await chip(p).click(); await p.locator("#edCorpo .avim-c").first().waitFor({ state: "visible" }); } await p.context().close(); } });
test("T07 em Apresentação o aviso não aparece na barra e a pesquisa continua", async () => {
  const p = await estudio(); await p.evaluate(() => document.body.classList.add("apr")); await concluir(); await abertosN(p, 1); assert.equal(await chip(p).isVisible(), false); assert.equal(await p.isVisible("#busca"), true); });
test("T08 quem está pesquisando não perde o campo; o aviso aparece quando sai dele", async () => {
  const p = await estudio(); await p.focus("#busca"); await concluir(); await abertosN(p, 1); assert.equal(await p.isVisible("#busca"), true); assert.equal(await chip(p).count(), 0); await p.evaluate(() => document.activeElement.blur()); await chegou(p); });
test("T09 login vencido: a leitura dos avisos leva ao login, e Sair limpa tudo", async () => {
  const p = await estudio(); await concluir(); await chegou(p); p.estado.vencido = true; await concluir(); await p.waitForFunction(() => getComputedStyle(document.getElementById("login")).display !== "none", null, { timeout: 8000 });
  assert.equal(await p.locator(".avim-c, #edAviso").count(), 0); await p.waitForFunction(() => /Sessão vencida/.test(document.getElementById("lErro")?.textContent || ""), null, { timeout: 8000 }); });
test("T14 (V-3) sem acesso (403) ou sem a leitura no banco (404): cartões, número e barra se limpam, sem faixa de erro; os botões continuam", async () => {
  for (const recusa of [{ http: 403, code: "42501" }, { http: 404, code: "PGRST202" }]) { await limpar(); lab.rpc.status = null; const p = await estudio(), n = Number(await p.textContent("#edHojeN")); await concluir(); await chegou(p); lab.rpc.status = recusa; await concluir(); await abertosN(p, 0);
    assert.equal(await p.locator("#edAviso:visible").count(), 0); assert.equal(Number(await p.textContent("#edHojeN")), n); await p.evaluate(() => EstudioDia.abrir()); await espera(300); assert.equal(await p.locator(".avim-s:visible, .avim-v:visible, .avim-c").count(), 0); assert.equal(await p.locator('[data-acao^="previa:"]:visible').count(), 1); assert.notEqual(await p.evaluate(() => getComputedStyle(document.getElementById("login")).display), "grid"); await p.context().close(); } });
test("T15 (V-5) impedimento repetido na mesma ordem conta uma vez só no Hoje e na Central", async () => {
  const p = await estudio(), o = await lab.ordem({ estado: "impedida" }), a1 = await lab.atividade(o, "impedimento"); await chegou(p); assert.match(await chip(p).innerText(), /^Impedimento na ordem · Desenvolvedor 1/); await chip(p).click(); await p.locator(`.avim-c[data-atividade="${a1}"]`).waitFor(); const a2 = await lab.atividade(o, "impedimento"); await p.locator(`.avim-c[data-atividade="${a2}"]`).waitFor({ state: "attached", timeout: 3000 }); await abertosN(p, 1);
  assert.equal(await p.locator(`.avim-c[data-atividade="${a1}"]`).count(), 0); assert.equal(await p.textContent("[data-secao=avisos] .ed-q"), "1"); });
test("T10 desligado (data-ligado 0, a volta): não lê, não escuta e a tela fica como era", async () => {
  lab.pedidos.length = 0; lab.quadros.length = 0; const p = await estudio({ ligado: false }); await concluir(); await espera(1500); assert.equal(await p.evaluate(() => EstudioAvisoHoje.estado()), null); assert.equal(lab.pedidos.some((x) => /avisos/.test(x.caminho)), false); assert.equal(lab.quadros.length, 0);
  await p.evaluate(() => EstudioDia.abrir()); assert.equal(await p.locator("[data-secao], .avim, #edAviso").count(), 0); assert.deepEqual(p.erros, []); });
test("T11 EstudioDia.desligar() desliga o aviso junto", async () => { const p = await estudio(); await concluir(); await chegou(p); await p.evaluate(() => EstudioDia.desligar()); assert.equal(await p.locator(".avim, #edAviso, #edCentral").count(), 0); assert.equal(await p.isVisible("#busca"), true); assert.equal(await p.evaluate(() => EstudioAvisoImediato.estado()), null); });
test("T12 o que o encaixe usa do módulo do D1 continua lá (falha aqui = a versão nova mudou o contrato)", async () => {
  const p = await estudio(); for (let i = 0; i < 5; i++) await concluir(); await abertosN(p, 5); await p.evaluate(() => EstudioDia.abrir()); const r = await p.evaluate(() => { const c = document.querySelector(".avim-c"); return { fase: c.dataset.fase, id: Number(c.dataset.atividade) > 0, t: c.querySelector(".avim-t").textContent, l: c.querySelector(".avim-l").textContent, solto: document.querySelectorAll("body > .avim").length }; });
  assert.deepEqual({ ...r, l: r.l.split(" · ")[0] }, { fase: "conclusao", id: true, t: "Ordem concluída", l: "Desenvolvedor 1", solto: 0 }); assert.equal(await p.locator(".avim-c").count(), 3); await p.getByRole("button", { name: "Ver mais 2" }).click(); await espera(200); assert.equal(await p.evaluate(() => EstudioAvisoHoje.estado().abertos), 5); assert.equal(await p.locator(".avim-c").count(), 5);
  await p.getByRole("button", { name: "Fechar todos" }).click(); await abertosN(p, 0); });
test("T13 do fato gravado ao aviso na barra de cima: 20 medidas até 2 s; em 20 s a pesquisa volta e o número fica", async () => {
  const p = await estudio(), ms = []; for (let i = 0; i < 20; i++) { const o = await lab.ordem(), [x] = await lab.sql("insert into pts_hml.ordem_atividade (ordem, agente, fase, por) values ($1, $2, 'conclusao', $2) returning extract(epoch from em) * 1000 em", [o.id, o.agente]);
    ms.push(await p.evaluate((n) => new Promise((ok, falha) => { setTimeout(() => falha(new Error("o aviso não apareceu em 5 s")), 5000); const v = () => (EstudioAvisoHoje.estado().abertos >= n && document.getElementById("edAviso")?.getBoundingClientRect().height ? ok(Date.now()) : requestAnimationFrame(v)); v(); }), i + 1) - Number(x.em)); }
  ms.sort((a, b) => a - b); console.log(`MEDIDA na barra de cima (n=20): mediana ${Math.round(ms[10])} ms · máximo ${Math.round(ms.at(-1))} ms`); assert.ok(ms.at(-1) <= 2000);
  await espera(20800); assert.equal(await chip(p).isVisible(), false); assert.equal(await p.isVisible("#busca"), true); assert.equal(await p.evaluate(() => EstudioAvisoHoje.estado().abertos), 20); });
