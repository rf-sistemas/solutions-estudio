// Tela: Chromium + supabase-js 2.120.0 de verdade contra o banco real do laboratório (Realtime e PostgREST simulados em laboratorio.mjs).
import test, { after, afterEach } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import { createRequire } from "node:module"; import { execFileSync } from "node:child_process"; import path from "node:path"; import os from "node:os";
import { abrir, PESSOAS, RAIZ } from "./laboratorio.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const lab = await abrir(), nav = await chromium.launch(); const abertos = [];
after(async () => { await nav.close(); await lab.fechar(); });
afterEach(async () => { while (abertos.length) await abertos.pop().close(); Object.assign(lab.rt, { ligado: true, atrasoSystem: 0, repetir: 1, recusar: false }); lab.calar = false; Object.assign(lab.rpc, { falhar: false, atraso: 0, status: null }); lab.rpc.vencidos.clear(); });
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function contexto() { const c = await nav.newContext({ viewport: { width: 1366, height: 768 } }); abertos.push(c); return c; }
async function entrar(quem, { ctx, tempos = {}, ligado = true } = {}) {
  const p = await (ctx || await contexto()).newPage(); p.erros = []; p.on("pageerror", (e) => p.erros.push(e.message)); await p.goto(lab.url + "/lab");
  await p.evaluate(([q, id, t]) => entrar(q, id, t), [quem, PESSOAS[quem], tempos]);
  if (ligado) await p.waitForFunction(() => EstudioAvisoImediato.estado()?.ligado); await espera(150); return p;
}
const card = (p, id) => p.locator(`.avim-c[data-atividade="${id}"]`);
const visivel = (p, id, ms = 2000) => card(p, id).waitFor({ state: "visible", timeout: ms });
const concluir = async (o = {}, fase = "conclusao") => { const ord = await lab.ordem(o); return { ...ord, at: await lab.atividade(ord, fase) }; };

test("T01 conclusão real aparece com agente, fase, hora e ordem; o PTS fica separado", async () => {
  const p = await entrar("ana"), a = await concluir(); await visivel(p, a.at); const t = await card(p, a.at).innerText();
  for (const x of ["Ordem concluída", "Desenvolvedor 1", "Projeto de teste", a.codigo, "Tarefa no PTS: atribuída (" + a.tarefa + ")"]) assert.ok(t.includes(x), x + " em: " + t);
  assert.match(t, /\d\d\/\d\d, \d\d:\d\d:\d\d/); assert.doesNotMatch(t, /tarefa conclu|SEGREDO/i); assert.deepEqual(p.erros, []);
  assert.match(await p.locator(".avim-fala").textContent(), /Ordem concluída\. Desenvolvedor 1, ORD-/); });
test("T02 impedimento aparece como impedimento", async () => { const p = await entrar("ana"), a = await concluir({ estado: "impedida" }, "impedimento"); await visivel(p, a.at); assert.match(await card(p, a.at).innerText(), /^Impedimento na ordem/); });
test("T03 tempo do fato gravado até o aviso visível: 30 medidas, todas até 2 s", async () => {
  const p = await entrar("ana"), ms = [], ids = [];
  for (let i = 0; i < 30; i++) { const ord = await lab.ordem(); const { rows } = { rows: await lab.sql("insert into pts_hml.ordem_atividade (ordem, agente, fase, por) values ($1, $2, 'conclusao', $2) returning id, extract(epoch from em) * 1000 em", [ord.id, ord.agente]) };
    ids.push(Number(rows[0].id)); const visto = await p.evaluate((id) => new Promise((ok) => { const v = () => { const c = document.querySelector(`.avim-c[data-atividade="${id}"]`); if (c && c.getBoundingClientRect().height > 0) ok(Date.now()); else requestAnimationFrame(v); }; v(); }), Number(rows[0].id));
    ms.push(visto - Number(rows[0].em)); await espera(Math.random() * 100); }
  ms.sort((a, b) => a - b); const q = (f) => Math.round(ms[Math.min(ms.length - 1, Math.floor(ms.length * f))]);
  const m = (await p.evaluate(() => EstudioAvisoImediato.medidas())).filter((x) => ids.includes(x.atividades[0])); assert.ok(m.length === 30 && m.every((x) => x.via === "sinal" && x.min_ms <= x.max_ms && x.max_ms < 2000), JSON.stringify(m.slice(-3)));
  console.log(`MEDIDA laboratório (n=30): mediana ${q(.5)} ms · p95 ${q(.95)} ms · máximo ${Math.round(ms.at(-1))} ms`); assert.ok(ms.at(-1) <= 2000); });
test("T04 sinal repetido, ciclo de recuperação e página recarregada: um aviso só; fechado não volta", async () => {
  lab.rt.repetir = 5; const ctx = await contexto(), p = await entrar("ana", { ctx, tempos: { saudavel: 200 } }), a = await concluir(); await visivel(p, a.at);
  await lab.sql("select public.prova_eventos_ciclo()"); await espera(600); assert.equal(await card(p, a.at).count(), 1);
  assert.equal((await p.evaluate(() => EstudioAvisoImediato.medidas())).filter((m) => m.atividades.includes(a.at)).length, 1);
  await card(p, a.at).locator("button").click(); await espera(600); assert.equal(await card(p, a.at).count(), 0); await p.close();
  const r = await entrar("ana", { ctx }); assert.equal(await card(r, a.at).count(), 0); });
test("T05 isolamento: quem não tem o projeto não recebe nem o sinal", async () => {
  const [ana, bruno, caio] = await Promise.all(["ana", "bruno", "caio"].map((q) => entrar(q))); lab.quadros.length = 0; const a = await concluir(), b = await concluir({ projeto: "sol", agente: "desenvolvedor-2" });
  await Promise.all([visivel(ana, a.at), visivel(bruno, b.at)]); await espera(400);
  assert.equal(await card(ana, b.at).count(), 0); assert.equal(await card(bruno, a.at).count(), 0); assert.equal(await caio.locator(".avim-c").count(), 0);
  const q = lab.quadros.filter((x) => x.event === "postgres_changes").map((x) => [x.quem, x.payload.data.record]);
  assert.deepEqual(q.sort((x, y) => x[0].localeCompare(y[0])), [["ana", { atividade: a.at, fase: "conclusao" }], ["bruno", { atividade: b.at, fase: "conclusao" }]]); });
test("T06 conexão cai, o fato acontece na queda e aparece quando volta", async () => {
  const p = await entrar("ana"), antes = await concluir(); await visivel(p, antes.at); lab.rt.ligado = false; lab.derrubar(); await p.waitForFunction(() => !EstudioAvisoImediato.estado().ligado);
  const a = await concluir(); await espera(700); assert.equal(await card(p, a.at).count(), 0); lab.rt.ligado = true; await visivel(p, a.at, 9000); await p.waitForFunction(() => EstudioAvisoImediato.estado().ligado);
  const c = await concluir(); await visivel(p, c.at); assert.equal(await card(p, antes.at).count(), 1); });
test("T07 fato entre a inscrição e o banco ser mesmo ouvido não se perde", async () => {
  lab.rt.atrasoSystem = 1200; const p = await entrar("ana"), a = await concluir(); await espera(300); assert.equal(await card(p, a.at).count(), 0); await visivel(p, a.at, 2500); });
test("T08 sem Realtime, a leitura periódica traz o aviso", async () => { lab.rt.ligado = false; const p = await entrar("ana", { ligado: false, tempos: { semSinal: 500 } }), a = await concluir(); await visivel(p, a.at, 2500); });
test("T09 leitura falhando: diz que está sem conexão, tenta de novo e não perde o aviso", async () => {
  const p = await entrar("ana", { tempos: { esperas: [150, 300] } }); lab.rpc.falhar = true; const a = await concluir(); await p.locator(".avim-s").waitFor({ state: "visible", timeout: 3000 }); assert.equal(await card(p, a.at).count(), 0);
  lab.rpc.falhar = false; await visivel(p, a.at, 3000); await p.locator(".avim-s").waitFor({ state: "hidden" }); });
test("T10 trocou de pessoa com a leitura no caminho: o aviso da anterior não aparece", async () => {
  const p = await entrar("ana"); lab.rpc.atraso = 700; const a = await concluir(); await espera(350);
  await p.evaluate(([id, at]) => { entrar("caio", id); window.vazou = 0; const v = () => { if (document.querySelector(`.avim-c[data-atividade="${at}"]`)) window.vazou++; }; new MutationObserver(v).observe(document.body, { childList: true, subtree: true }); }, [PESSOAS.caio, a.at]);   // olha o tempo todo, não só no fim
  await espera(1300); assert.equal(await p.evaluate(() => window.vazou), 0); assert.equal(await card(p, a.at).count(), 0); assert.equal(await p.locator(".avim").count(), 1); await p.evaluate(() => EstudioAvisoImediato.parar()); assert.equal(await p.locator(".avim").count(), 0); });
test("T11 gravação desfeita na Central não gera aviso", async () => {
  const p = await entrar("ana"), o = await lab.ordem(), c = await lab.db.connect(); let id;
  try { await c.query("begin"); id = Number((await c.query("insert into pts_hml.ordem_atividade (ordem, agente, fase, por) values ($1, 'dev1-claude', 'conclusao', 'x') returning id", [o.id])).rows[0].id); await c.query("rollback"); } finally { c.release(); }
  const a = await concluir(); await visivel(p, a.at); assert.equal(await card(p, id).count(), 0); });
test("T12 permissão retirada: o aviso sai da tela", async () => {
  const p = await entrar("ana", { tempos: { saudavel: 250 } }), a = await concluir(); await visivel(p, a.at); await lab.sql("update estudio_joana.acessos set revogado_em = now() where pessoa = $1", [PESSOAS.ana]);
  try { await card(p, a.at).waitFor({ state: "detached", timeout: 2000 }); } finally { await lab.sql("update estudio_joana.acessos set revogado_em = null where pessoa = $1", [PESSOAS.ana]); } });
test("T13 ordem que andou depois do impedimento mostra o estado de agora", async () => {
  const p = await entrar("ana", { tempos: { saudavel: 250 } }), a = await concluir({ estado: "impedida" }, "impedimento"); await visivel(p, a.at); await lab.semear([["update pts_hml.ordens set estado = 'em_execucao' where id = $1", [a.id]]]);
  await card(p, a.at).getByText("Ordem agora: em execução").waitFor({ timeout: 2000 }); });
test("T14 HTML em nome de projeto vira texto", async () => {
  await lab.sql("update public.projetos set nome = '<img src=x onerror=window.furo=1>' where id = 'teste'");
  try { const p = await entrar("ana"), a = await concluir(); await visivel(p, a.at); assert.match(await card(p, a.at).innerText(), /<img src=x/); assert.equal(await p.evaluate(() => window.furo), undefined); } finally { await lab.sql("update public.projetos set nome = 'Projeto de teste' where id = 'teste'"); } });
test("T15 muitos avisos: três à vista, o resto sob pedido, fechar todos", async () => {
  const p = await entrar("bruno"); await p.evaluate(() => document.querySelector(".avim-p button:last-child").onclick()); const l = []; for (let i = 0; i < 5; i++) l.push(await concluir({ projeto: "sol" }));
  await visivel(p, l[4].at); await p.waitForFunction(() => EstudioAvisoImediato.estado().avisos >= 5); assert.equal(await p.locator(".avim-c").count(), 3); await p.getByRole("button", { name: "Ver mais 2" }).click(); assert.equal(await p.locator(".avim-c").count(), 5);
  await p.getByRole("button", { name: "Fechar todos" }).click(); assert.equal(await p.locator(".avim-c").count(), 0); });
test("T18 celular: um aviso à vista e o resto sob pedido", async () => { const p = await entrar("bruno"); await p.setViewportSize({ width: 390, height: 844 }); await p.evaluate(() => document.querySelector(".avim-p button:last-child").onclick()); await concluir({ projeto: "sol" }); const b = await concluir({ projeto: "sol" }); await visivel(p, b.at); await p.getByRole("button", { name: "Ver mais 1" }).waitFor(); assert.equal(await p.locator(".avim-c").count(), 1); });
test("T16 só leitura: o navegador chamou apenas a leitura dos avisos", async () => { lab.pedidos.length = 0; const p = await entrar("ana"), a = await concluir(); await visivel(p, a.at); assert.deepEqual([...new Set(lab.pedidos.map((x) => x.metodo + " " + x.caminho))], ["POST /rest/v1/rpc/avisos_imediatos"]); });
test("T17 encaixe no index.html de verdade: o patch aplica, o aviso aparece no Estúdio e Sair limpa", async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "avim-")); fs.copyFileSync(path.join(RAIZ, "index.html"), path.join(d, "index.html")); execFileSync("git", ["apply", path.join(RAIZ, "aviso-imediato/encaixe/index-html.patch")], { cwd: d });
  const html = fs.readFileSync(path.join(d, "index.html"), "utf8"); fs.rmSync(d, { recursive: true }); assert.ok(html.includes("https://lxotkjkthjviuectamtl.supabase.co"));
  lab.rotas.set("/estudio.html", html.replaceAll("https://lxotkjkthjviuectamtl.supabase.co", lab.url));   // só no teste: aponta para o laboratório
  const ctx = await contexto(); await ctx.route((u) => !u.href.startsWith(lab.url), (r) => r.abort());
  await ctx.route("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js", (r) => r.fulfill({ contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }, body: fs.readFileSync(path.join(process.env.DEPS, "node_modules/@supabase/supabase-js/dist/umd/supabase.js")) }));   // o módulo carrega o SDK sozinho, com a integridade conferida pelo navegador
  await ctx.addInitScript((id) => { if (!sessionStorage.getItem("ja")) { sessionStorage.setItem("ja", "1"); sessionStorage.setItem("sol_sessao", JSON.stringify({ access_token: "ana", user: { id, email: "ana@ficticio.test", user_metadata: {} } })); } }, PESSOAS.ana);
  const p = await ctx.newPage(); await p.goto(lab.url + "/estudio.html"); await p.waitForFunction(() => window.EstudioAvisoImediato?.estado()?.ligado, null, { timeout: 10000 });
  const a = await concluir(); await visivel(p, a.at); if (process.env.FOTOS) await p.screenshot({ path: path.join(process.env.FOTOS, "no-estudio.png") });
  await p.evaluate(() => sair()); await p.waitForFunction(() => !document.querySelector(".avim")); });

/* ---------- v1: correções do parecer D3 sobre e1fe74c ---------- */
const VENCIDO = { http: 401, code: "PGRST303", message: "JWT expired" };
test("T19 (V-2) login vencido: avisa a pessoa, limpa os cartões e PARA de ler (nada de tentar para sempre)", async () => {
  const p = await entrar("ana", { tempos: { saudavel: 200, esperas: [100, 100] } }), a = await concluir(); await visivel(p, a.at);
  lab.rpc.status = VENCIDO; lab.pedidos.length = 0; await concluir();
  await p.locator(".avim-v").waitFor({ state: "visible", timeout: 3000 });
  assert.equal(await p.locator(".avim-c").count(), 0); assert.equal(await p.locator(".avim-s", { hasText: "sem conexão" }).isVisible(), false);
  const n = lab.pedidos.length; await espera(1200); assert.equal(lab.pedidos.length, n, "não tenta de novo"); assert.equal((await p.evaluate(() => EstudioAvisoImediato.estado())).sessaoVencida, true); });
test("T20 (V-2) com o Estúdio: o login vencido chama aoSessaoVencida (o index.html usa sair, como o rest())", async () => {
  const p = await entrar("ana", { ligado: true }); await p.evaluate(() => { window.chamou = 0; EstudioAvisoImediato.iniciar({ pessoa: "x", tempos: { saudavel: 200 }, aoSessaoVencida: () => window.chamou++, fonte: EstudioAvisoImediato.fonteSupabase({ url: location.origin, anon: "anon-lab", token: () => "ana" }) }); });
  lab.rpc.status = VENCIDO; await p.waitForFunction(() => window.chamou === 1, null, { timeout: 3000 }); await espera(600);
  assert.equal(await p.evaluate(() => window.chamou), 1, "uma vez só"); assert.equal(await p.locator(".avim-v").isVisible(), false, "a faixa fica com o Estúdio"); });
test("T21 (V-3) quem não é operador (403): sem faixa de erro, sem cartões e leitura rara", async () => {
  lab.pedidos.length = 0; const p = await entrar("fora", { ligado: false, tempos: { esperas: [100, 100], semSinal: 100, raro: 60000 } }); await espera(1200);
  assert.equal(await p.locator(".avim-s, .avim-v").evaluateAll((l) => l.filter((x) => !x.hidden).length), 0); assert.equal(await p.locator(".avim-c").count(), 0);
  const e = await p.evaluate(() => EstudioAvisoImediato.estado()); assert.equal(e.semAcesso, true); assert.equal(e.falhas, 0); assert.ok(lab.pedidos.length <= 2, "leu " + lab.pedidos.length + " vezes"); });
test("T22 (V-3) tela publicada antes do SQL ou SQL desfeito (404): sem faixa permanente; quando a leitura volta, os avisos voltam", async () => {
  lab.rpc.status = { http: 404, code: "PGRST202", message: "Could not find the function" }; const p = await entrar("ana", { tempos: { esperas: [100, 100], raro: 400 } }); await concluir(); await espera(900);
  assert.equal(await p.locator(".avim-s, .avim-v").evaluateAll((l) => l.filter((x) => !x.hidden).length), 0); assert.equal((await p.evaluate(() => EstudioAvisoImediato.estado())).semAcesso, true);
  lab.rpc.status = null; const a = await concluir(); await visivel(p, a.at, 3000); assert.equal((await p.evaluate(() => EstudioAvisoImediato.estado())).semAcesso, false); });
test("T23 (V-3) operador desativado com cartões abertos: os cartões saem sem recarregar", async () => {
  const p = await entrar("ana", { tempos: { saudavel: 250, raro: 60000 } }), a = await concluir(); await visivel(p, a.at);
  await lab.sql("delete from public.operadores where email = 'ana@ficticio.test'");
  try { await card(p, a.at).waitFor({ state: "detached", timeout: 3000 }); assert.equal(await p.locator(".avim-s, .avim-v").evaluateAll((l) => l.filter((x) => !x.hidden).length), 0); }
  finally { await lab.sql("insert into public.operadores (email, nome) values ('ana@ficticio.test', 'Ana')"); } });
test("T24 (V-5) impedimento repetido na mesma ordem: um cartão só, o mais novo", async () => {
  const p = await entrar("ana"), o = await lab.ordem({ estado: "impedida" }), a1 = await lab.atividade(o, "impedimento"); await visivel(p, a1);
  const a2 = await lab.atividade(o, "impedimento"); await visivel(p, a2); await card(p, a1).waitFor({ state: "detached", timeout: 2000 });
  assert.equal(await p.locator(".avim-c", { hasText: o.codigo }).count(), 1); const r = await entrar("ana"); await visivel(r, a2); assert.equal(await r.locator(".avim-c", { hasText: o.codigo }).count(), 1, "também na leitura completa"); assert.equal(await card(r, a1).count(), 0); });
test("T25 (V-4) conexão muda (não fecha): a leitura periódica traz o aviso em até 30 s, por padrão", async () => {
  const p = await entrar("ana"); assert.equal(await p.evaluate(() => (EstudioAvisoImediato.VERSAO)), "0.2.1");
  lab.rt.ligado = true; lab.calar = true; const a = await concluir(); await visivel(p, a.at, 31000); lab.calar = false; });

/* ---------- v1.1: R-1 e R-2 do parecer final do D3 ---------- */
const SEM_SQL = { http: 404, code: "PGRST202", message: "Could not find the function" };
const zerar = () => { lab.inscricoes.length = 0; lab.leituras.length = 0; };
test("T26 (R-1) tela ligada sem o SQL, com os tempos de verdade: não insiste a cada segundo e não mostra faixa", async () => {
  lab.rpc.status = SEM_SQL; lab.rt.recusar = true; zerar(); const p = await entrar("ana", { ligado: false }); await espera(8000);
  console.log(`MEDIDA R-1, 8 s sem o SQL: ${lab.inscricoes.length} inscrições e ${lab.leituras.length} leituras`);
  assert.ok(lab.inscricoes.length >= 1 && lab.inscricoes.length <= 2, "inscrições: " + lab.inscricoes.length); assert.ok(lab.leituras.length >= 1 && lab.leituras.length <= 4, "leituras: " + lab.leituras.length);
  assert.equal(await p.locator(".avim-s, .avim-v").evaluateAll((l) => l.filter((x) => !x.hidden).length), 0); assert.deepEqual(p.erros, []); });
test("T27 (R-1) o SQL chega depois: assim que uma leitura volta a dar certo, o sinal religa na hora, sem esperar o ciclo raro", async () => {
  lab.rpc.status = SEM_SQL; lab.rt.recusar = true; const p = await entrar("ana", { ligado: false, tempos: { raro: 60000, esperas: [100, 100] } }); await espera(1000);
  lab.rpc.status = null; lab.rt.recusar = false; await p.evaluate(() => dispatchEvent(new Event("online")));   // a pessoa volta para a aba ou a rede volta
  await p.waitForFunction(() => { const e = EstudioAvisoImediato.estado(); return e.ligado && !e.semAcesso; }, null, { timeout: 5000 }); await espera(200);
  const a = await concluir(); await visivel(p, a.at); assert.equal((await p.evaluate(() => EstudioAvisoImediato.medidas())).find((m) => m.atividades.includes(a.at)).via, "sinal"); });
test("T28 (R-1) leitura boa e só o Realtime recusando: a espera cresce, e o aviso vem pela leitura", async () => {
  lab.rt.recusar = true; zerar(); const p = await entrar("ana", { ligado: false, tempos: { esperas: [100, 200, 400, 800, 1600, 3200], semSinal: 300 } }), a = await concluir(); await visivel(p, a.at, 3000); await espera(3000);
  assert.ok(lab.inscricoes.length >= 3 && lab.inscricoes.length <= 7, "inscrições: " + lab.inscricoes.length); });
test("T29 (R-2) 401 de leitura que saiu com o login antigo, depois da renovação: a sessão nova continua e o aviso chega", async () => {
  const p = await entrar("ana"); await p.evaluate(() => { window.chamou = 0; EstudioAvisoImediato.iniciar({ pessoa: "x", aoSessaoVencida: () => window.chamou++, fonte: EstudioAvisoImediato.fonteSupabase({ url: location.origin, anon: "anon-lab", token: () => token }) }); });
  await p.waitForFunction(() => EstudioAvisoImediato.estado().ligado); await espera(300); zerar(); lab.rpc.vencidos.add("ana"); lab.rpc.atraso = 600; const a = await concluir(); await espera(350);
  assert.deepEqual(lab.leituras, ["ana"], "a leitura saiu com o login antigo"); await p.evaluate(() => { token = "ana~2"; }); lab.rpc.atraso = 0;
  await visivel(p, a.at, 3000); assert.equal(await p.evaluate(() => window.chamou), 0); assert.equal((await p.evaluate(() => EstudioAvisoImediato.estado())).sessaoVencida, false); assert.equal(lab.leituras[1], "ana~2");
  const b = await concluir(); await visivel(p, b.at); });
test("T30 (R-2) o login renovado também é recusado: aí sim a sessão venceu, uma vez só e sem insistir", async () => {
  const p = await entrar("ana"); await p.evaluate(() => { window.chamou = 0; EstudioAvisoImediato.iniciar({ pessoa: "x", aoSessaoVencida: () => window.chamou++, fonte: EstudioAvisoImediato.fonteSupabase({ url: location.origin, anon: "anon-lab", token: () => token }) }); });
  await p.waitForFunction(() => EstudioAvisoImediato.estado().ligado); await espera(300); zerar(); lab.rpc.vencidos.add("ana").add("ana~2"); lab.rpc.atraso = 600; await concluir(); await espera(350);
  await p.evaluate(() => { token = "ana~2"; }); lab.rpc.atraso = 0; await p.waitForFunction(() => window.chamou === 1, null, { timeout: 3000 }); const n = lab.leituras.length; await espera(800);
  assert.equal(await p.evaluate(() => window.chamou), 1); assert.equal(lab.leituras.length, n); assert.deepEqual(lab.leituras, ["ana", "ana~2"]); });
