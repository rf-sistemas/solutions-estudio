// D7 · abas Prévia, Código e Arquivos com entregas, no index.html de verdade. Nada alcança o HML: login, banco e Motor são simulados.
//   node --test testes/entregas/tela.test.mjs        FOTOS=<pasta> guarda as telas        FUNCAO=<url> usa a estudio-painel de verdade (Deno local)
import test, { after, afterEach } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import http from "node:http"; import path from "node:path"; import { createRequire } from "node:module";
import { abrir, arquivo, listar } from "../../supabase/functions/estudio-painel/entrega.ts"; import { cenario, dep, COMMIT, EST, ORDEM, RAIZ, RAMO, TST } from "./laboratorio.mjs";
const { chromium } = createRequire(process.env.DEPS ? path.join(process.env.DEPS, "x.js") : import.meta.url)("playwright"), FOTOS = process.env.FOTOS || "", FUNCAO = process.env.FUNCAO || "";
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".webmanifest": "application/json" };
const srv = http.createServer((q, r) => { const f = path.join(RAIZ, decodeURIComponent(new URL(q.url, "http://x").pathname)); if (q.url.startsWith("/sw.js") || !f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  let b = fs.readFileSync(f); if (srv.semModulo && f.endsWith("/index.html")) b = String(b).split("\n").filter((l) => !l.includes("paineis/estudio-entregas.js")).join("\n"); r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); r.end(b); });
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); const URL0 = `http://127.0.0.1:${srv.address().port}`;
const nav = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined }), abertos = []; after(async () => { await nav.close(); srv.close(); }); afterEach(async () => { srv.semModulo = false; while (abertos.length) await abertos.pop().close(); });
const TELAS = { notebook: { width: 1366, height: 768 }, tablet: { width: 1280, height: 800 }, celular: { width: 390, height: 844 } };
const PROJ = [["teste", "Projeto interno de teste", "TST", TST], ["sol", "Solutions Estúdio", "SOL", EST], ["mr", "Sistema de cliente", "CPE", "rf-sistemas/contas-por-empresa"]].map(([id, nome, codigo, repo], ordem) => ({ id, nome, codigo, repo, sigla: codigo.slice(0, 2), arquivo: "index.html", ativo: true, ordem, cor: "#2f6bff" }));
async function estudio({ tela = "notebook", projeto = "teste", antiga = false, pedido = null, falhar = 0 } = {}) {
  const ctx = await nav.newContext({ viewport: TELAS[tela], hasTouch: tela !== "notebook" }); abertos.push(ctx); const pediu = [], rt = { falhar };
  await ctx.route((u) => !u.href.startsWith(URL0), async (r) => { const q = r.request(), u = new URL(q.url()), c = u.pathname, corpo = q.postData() ? JSON.parse(q.postData()) : null;
    const ok = (json, status = 200) => r.fulfill({ status, json, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } }); if (q.method() === "OPTIONS") return ok({});
    if (c.endsWith("/estudio-painel") && corpo) { pediu.push(corpo);
      if (/^entrega/.test(corpo.acao)) { if (antiga) return ok({ erro: "ação desconhecida" }, 400); if (rt.falhar > 0) { rt.falhar--; return ok({ erro: "a Central não respondeu" }, 502); } }
      if (FUNCAO) { const x = await fetch(FUNCAO, { method: "POST", headers: { authorization: "Bearer teste", "content-type": "application/json" }, body: JSON.stringify(corpo) }); return ok(await x.json(), x.status); }
      const d = dep(cenario()); try { if (corpo.acao === "entregas") return ok({ entregas: await listar(d, corpo.projeto) }); if (corpo.acao === "entrega") return ok(await abrir(d, corpo.projeto, corpo.ordem));
        if (corpo.acao === "entrega_arquivo") return ok(await arquivo(d, corpo.projeto, corpo.ordem, corpo.caminho)); } catch (e) { return ok({ erro: e.message }, e.status || 500); }
      if (corpo.acao === "codigo") { const p = PROJ.find((x) => x.id === corpo.projeto); return p.repo === TST ? ok({ erro: `GitHub 404: o token de leitura não alcança ${TST} ou o ramo não existe` }, 502) : ok({ repo: p.repo, arquivo: "index.html", ramo: "main", conteudo: "<!doctype html>\noficial" }); } }
    if (c.startsWith("/rest/v1/projetos")) return ok(PROJ); if (c.startsWith("/rest/v1/documentos")) return ok([{ chave: "x", titulo: "Documento fictício", versao: 1, atualizado_em: "2026-12-26T00:00:00Z" }]);
    if (c.endsWith("/estudio-motor")) return ok({ pedido, mensagens: [], versoes: [] }); if (c === "/previa-motor") return r.fulfill({ contentType: "text/html", body: "<h1>prévia do Motor</h1>", headers: { "access-control-allow-origin": "*" } });
    if (c.endsWith("/painel/resumo")) return ok({ tarefas: [], agentes: [], decisoes: [], ancora: null }); if (c.startsWith("/rest/") || c.startsWith("/functions/")) return ok(c.startsWith("/rest/") ? [] : {}); return r.abort(); });
  await ctx.addInitScript(([projeto]) => { if (window.top !== window) return; localStorage.setItem("sol_semdev", "false"); localStorage.setItem("sol_projeto", JSON.stringify(projeto));
    sessionStorage.setItem("sol_sessao", JSON.stringify({ access_token: "teste", refresh_token: "teste", expires_at: 4102444800, user: { id: "00000000-0000-4000-8000-000000000001", email: "renato.couto@usuarios.invalid" } })); }, [projeto]);
  const p = await ctx.newPage(); p.erros = []; p.pediu = pediu; p.on("pageerror", (e) => p.erros.push(e.message)); await p.goto(URL0 + "/index.html"); await p.waitForSelector("#devc > *", { timeout: 15000 }); return p;
}
const aba = (p, a) => p.locator(`#abas [data-a="${a}"]`).click(), foto = async (p, n) => { if (FOTOS) { await p.waitForTimeout(400); await p.screenshot({ path: path.join(FOTOS, n + ".png") }); } };
const quadro = (p) => p.frameLocator("#pvArea iframe");

test("T01 projeto de teste: a prévia, o código e os arquivos são os da entrega certa (critério de aceite)", async () => {
  for (const tela of Object.keys(TELAS)) { const p = await estudio({ tela }); await p.waitForSelector("#pvArea iframe");
    assert.match(await p.textContent("#devc .ent-orig"), new RegExp(`${ORDEM}.*TSK-20261226-VM2QF1.*${EST} · ramo ${RAMO} · commit 6cfc80b`)); await quadro(p).locator("body").waitFor(); assert.ok((await quadro(p).locator("body").innerText()).length > 50); await foto(p, `1-previa-${tela}`);
    await aba(p, "codigo"); await p.waitForSelector("#cod"); assert.equal(await p.inputValue("#entArq"), "previa-ordem/index.html"); assert.match(await p.textContent("#cod"), /<!doctype html>/i); await foto(p, `2-codigo-${tela}`);
    await aba(p, "arquivos"); await p.waitForSelector("#entArqs [data-ent]"); assert.equal(await p.locator("#entArqs .ent-arq").count(), 13); assert.match(await p.textContent("#devc"), /Anexos do projeto[\s\S]*Documento fictício/); await foto(p, `3-arquivos-${tela}`);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), tela + ": sem rolagem lateral"); assert.equal(p.pediu.some((x) => x.acao === "codigo"), false); assert.ok(p.pediu.every((x) => !("repo" in x) && !("commit" in x) && !("ramo" in x))); assert.deepEqual(p.erros, []); } });
test("T02 abrir um arquivo: imagem na janela, HTML na Prévia, texto no Código", async () => {
  const p = await estudio(); await aba(p, "arquivos"); await p.waitForSelector("#entArqs [data-ent]"); const abre = (f) => p.locator(".ent-arq", { hasText: f }).locator("button").click();
  await abre("saidas/tablet-execucao.png"); await p.waitForFunction(() => document.querySelector("#jbox img")?.naturalWidth > 100); await foto(p, "4-imagem-notebook"); await p.locator("#jbox [data-fechar]").click();
  await abre("previa.test.mjs"); await p.waitForSelector("#cod"); assert.equal(await p.inputValue("#entArq"), "previa-ordem/testes/previa.test.mjs"); await aba(p, "arquivos"); await abre("previa-ordem/index.html"); await p.waitForSelector("#pvArea iframe"); assert.deepEqual(p.erros, []); });
test("T03 a página da entrega não alcança a sessão nem o Estúdio", async () => {
  const p = await estudio(); await p.waitForSelector("#pvArea iframe"); assert.equal(await p.getAttribute("#pvArea iframe", "sandbox"), "allow-scripts"); const f = await (await p.$("#pvArea iframe")).contentFrame(); await f.waitForLoadState();
  assert.deepEqual(await f.evaluate(() => { const t = (f) => { try { f(); return "alcançou"; } catch { return "bloqueado"; } }; return [t(() => parent.document.body), t(() => sessionStorage.length), t(() => parent.localStorage.length)]; }), ["bloqueado", "bloqueado", "bloqueado"]); });
test("T04 escolher outra entrega e o próprio projeto; entrega sem HTML explica", async () => {
  const p = await estudio(); await p.waitForSelector("#pvArea iframe"); await p.selectOption("#entSel", "ORD-20261226-SEMHTML1"); await p.getByText("Esta entrega não tem página HTML").waitFor(); await aba(p, "codigo"); await p.waitForSelector("#cod"); assert.match(await p.textContent(".ent-orig"), /ORD-20261226-SEMHTML1/);
  await p.selectOption("#entSel", "projeto"); await p.getByText("Não consegui ler o código").waitFor(); assert.equal(p.pediu.at(-1).acao, "codigo"); assert.deepEqual(p.erros, []); });
test("T05 segregação na tela: cada projeto mostra só as entregas dele; o de cliente não pergunta nada e fica como era", async () => {
  const p = await estudio(); await p.waitForSelector("#entSel"); assert.equal((await p.locator("#entSel option").allInnerTexts()).some((t) => /SOLSOL01|CLIENTE/.test(t)), false);
  await p.locator('[data-p="mr"]').click(); await p.getByText("A prévia aparece aqui quando o Motor").waitFor(); assert.equal(await p.locator("#entBar").count(), 0); await aba(p, "codigo"); await p.waitForSelector("#cod"); assert.match(await p.textContent("#cod"), /oficial/);
  assert.equal(p.pediu.some((x) => x.projeto === "mr" && /^entrega/.test(x.acao)), false); await p.locator('[data-p="sol"]').click(); await p.waitForFunction(() => /SOLSOL01/.test(document.querySelector("#entSel")?.textContent)); assert.doesNotMatch(await p.textContent("#entSel"), /H96NM17H/); assert.deepEqual(p.erros, []); });
test("T06 com prévia do Motor esperando aprovação, ela continua sendo a que abre, com os botões", async () => {
  const p = await estudio({ projeto: "sol", pedido: { id: 7, projeto: "sol", etapa: 4, status: "aguardando", versao: 9, titulo: "Pedido fictício", previa_url: "https://x.invalid/previa-motor" } }); await quadro(p).getByText("prévia do Motor").waitFor();
  assert.equal(await p.locator("#btAprovar").isEnabled(), true); await p.waitForSelector("#entSel"); assert.equal(await p.inputValue("#entSel"), "projeto"); await p.selectOption("#entSel", "ORD-20261226-SOLSOL01"); await p.waitForFunction(() => !document.getElementById("btAprovar")); assert.deepEqual(p.erros, []); });
test("T07 Central sem resposta: diz o motivo e tenta de novo", async () => {
  const p = await estudio({ falhar: 1 }); await p.getByText("Não consegui listar as entregas: a Central não respondeu").waitFor(); await p.locator("#entDeNovo").click(); await p.waitForSelector("#pvArea iframe"); assert.deepEqual(p.erros, []); });
test("T08 reversão: com a função antiga ou sem a linha do módulo, o Estúdio fica como era", async () => {
  for (const modo of ["funcao-antiga", "sem-modulo"]) { srv.semModulo = modo === "sem-modulo"; const p = await estudio({ antiga: true }); await p.getByText("A prévia aparece aqui quando o Motor").waitFor(); assert.equal(await p.locator("#entBar").count(), 0);
    await aba(p, "codigo"); await p.getByText("GitHub 404").waitFor(); if (modo === "sem-modulo") { await foto(p, "0-antes-404-notebook"); assert.equal(p.pediu.some((x) => /^entrega/.test(x.acao)), false); } assert.deepEqual(p.erros, [], modo); await abertos.pop().close(); } });
test("T09 trocar de aba e de projeto depressa não mistura telas", async () => {
  const p = await estudio(); for (const a of ["codigo", "arquivos", "previa", "codigo"]) await aba(p, a); await p.waitForSelector("#cod"); assert.equal(await p.locator("#pvArea").count(), 0); await aba(p, "previa"); await p.locator('[data-p="sol"]').click(); await p.locator('[data-p="mr"]').click(); await p.waitForTimeout(1500);
  assert.equal(await p.locator("#entBar").count(), 0); assert.match(await p.textContent("#devc"), /quando o Motor/); assert.deepEqual(p.erros, []); });
/* D4 (30/12): página com CSS, JavaScript e imagem à parte (prévia do editor de vídeo) */
const EDITOR = "ORD-20261230-L34WSDND", EDC = "1174e3f035f86504033b50c55d5d1a56f78475a7";
/** uma entrega a mais na lista; `arquivos` = conteúdo fictício, ou lido do commit de verdade */
async function comEntrega(p, codigo, arquivos, previas) {
  const lido = []; await p.route((u) => u.pathname.endsWith("/estudio-painel"), async (r) => { const q = r.request(); if (q.method() !== "POST") return r.fallback(); const c = JSON.parse(q.postData()), ok = (json, status = 200) => r.fulfill({ status, json, headers: { "access-control-allow-origin": "*" } });
    const e = { ordem: codigo, tarefa: "TSK-FICT", titulo: "Página com arquivos à parte", agente: "dev1-claude", em: "2026-12-30T14:00:00Z", repo: EST, ramo: "entrega/" + codigo.toLowerCase(), commit: EDC };
    if (c.acao === "entregas") return ok({ entregas: [e] }); if (c.ordem !== codigo) return r.fallback();
    if (c.acao === "entrega") return ok({ ...e, entrega: e, situacao_ramo: "igual", previas, arquivos: Object.keys(arquivos).map((caminho) => ({ caminho, situacao: "added" })) });
    lido.push(c.caminho); const a = arquivos[c.caminho]; return a === undefined ? ok({ erro: "este arquivo não faz parte da entrega" }, 404) : ok(Buffer.isBuffer(a) ? { mime: "image/png", base64: a.toString("base64") } : { conteudo: a }); });
  await p.reload(); await p.waitForSelector("#pvArea iframe", { timeout: 15000 }); const f = await (await p.$("#pvArea iframe")).contentFrame(); await f.waitForLoadState(); return { f, lido };
}
test("T10 editor de vídeo entregue: a prévia abre com o CSS e o JavaScript dele, sem aviso de arquivo que falta, e continua isolada", async () => {
  const { execFileSync } = await import("node:child_process"), git = (...a) => execFileSync("git", ["-C", RAIZ, ...a], { maxBuffer: 1e8 }), arqs = {};
  for (const f of ["index.html", "editor.css", "editor-core.js", "editor.js"]) arqs["editor-video/" + f] = git("show", `${EDC}:editor-video/${f}`).toString();
  for (const tela of ["notebook", "tablet"]) { const p = await estudio({ tela }), logs = []; p.on("console", (m) => m.type() === "error" && logs.push(m.text())); const { f, lido } = await comEntrega(p, EDITOR, arqs, ["editor-video/index.html"]);
    assert.equal(await p.locator("#entNota .ent-aviso").count(), 0); assert.deepEqual(lido.sort(), Object.keys(arqs).sort()); assert.equal(await p.getAttribute("#pvArea iframe", "sandbox"), "allow-scripts");
    assert.deepEqual(await f.evaluate(() => [document.querySelectorAll("script[src],link[rel=stylesheet]").length, [...document.styleSheets].some((s) => s.cssRules.length > 10), typeof document.querySelector("header") === "object"]), [0, true, true]);
    assert.deepEqual(logs.filter((t) => /Content Security|Refused|Uncaught/i.test(t)), []); assert.deepEqual(p.erros, []); await foto(p, "6-editor-" + tela); } });
test("T11 o que entra, o que não entra e a regra de segurança da página", async () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"), p = await estudio();
  const { f, lido } = await comEntrega(p, "ORD-20261230-FICTICIA", {
    "a/b/index.html": `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'"><script defer src="tarde.js"></script><script src="../comum/cedo.js?v=2"></script><link rel="stylesheet" href="e.css"></head><body><img id="i" src="p.png"><p id="t">x</p><script>window.solto = 1</script><script src="modulo.js" type="module"></script><script src="nao-e-da-entrega.js"></script><script src="../../../fora.js"></script><script src="https://exemplo.invalid/x.js"></script></body></html>`,
    "a/b/tarde.js": "window.ordem.push('tarde', !!document.getElementById('t'));", "a/comum/cedo.js": "window.ordem = ['cedo', '</script><b>', '<!--'];\r\n", "a/b/e.css": "#t{color:rgb(1,2,3)}", "a/b/p.png": png, "a/b/modulo.js": "import { x } from './y.js'; window.mod = 1;" }, ["a/b/index.html"]);
  assert.deepEqual(await f.evaluate(() => window.ordem), ["cedo", "</script><b>", "<!--", "tarde", true]); assert.equal(await f.evaluate(() => getComputedStyle(document.getElementById("t")).color), "rgb(1, 2, 3)"); assert.equal(await f.evaluate(() => document.getElementById("i").naturalWidth), 1);
  assert.deepEqual(await f.evaluate(() => [typeof window.solto, typeof window.mod]), ["undefined", "undefined"], "a regra da página continua valendo para o que ela já bloqueava");
  assert.match(await p.textContent("#entNota"), /^3 arquivo\(s\) desta página não carregam aqui \(modulo\.js, nao-e-da-entrega\.js, \.\.\/\.\.\/\.\.\/fora\.js\)/); assert.equal(lido.some((x) => /fora|nao-e/.test(x)), false); assert.deepEqual(p.erros, []); });
