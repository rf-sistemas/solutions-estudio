// "Comunicação da Joana" no navegador real (Chrome). Rede externa bloqueada; rota do D4 SIMULADA em memória.
// Uso: node --test aprovacao-visual/comunicacao/teste/comunicacao-e2e.mjs      (SALVAR_IMAGENS=1 grava ../saidas/*.png · ESTUDIO=<outra base> testa a ponte em outra versão da SOL)
//  P = prévia (moldura + ponte e painel da entrega) em Galaxy Tab e Dell · S = index.html REAL da SOL com a linha do patch, D5, D7 e D8 reais.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
const RAIZ = new URL("../../../", import.meta.url).pathname, SOL = process.env.ESTUDIO || RAIZ, PASTA = "/aprovacao-visual/comunicacao/";
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const { chromium } = await import(PW), CHROME = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const IMG = process.env.SALVAR_IMAGENS === "1", foto = (p, n) => IMG && p.screenshot({ path: join(RAIZ, PASTA, "saidas", n + ".png") });
const LINHA = readFileSync(join(RAIZ, PASTA, "integracao/sol-v18-comunicacao.patch"), "utf8").split("\n").find((l) => l.startsWith("+<script")).slice(1);
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const AP = { "galaxy-paisagem": { viewport: { width: 1138, height: 712 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, "galaxy-retrato": { viewport: { width: 712, height: 1138 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  "dell-notebook": { viewport: { width: 1280, height: 800 }, hasTouch: true, deviceScaleFactor: 1.5 }, "dell-tablet": { viewport: { width: 800, height: 1280 }, hasTouch: true, deviceScaleFactor: 1.5 }, celular: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } };
let srv, base, nav, comLinha = true, linha = LINHA;
before(async () => {
  srv = createServer((q, r) => {
    const c = decodeURIComponent(new URL(q.url, "http://x").pathname); if (c.includes("..")) { r.writeHead(400); return r.end(); }
    const f = join(c.startsWith(PASTA) ? RAIZ : SOL, c); if (!existsSync(f)) { r.writeHead(404); return r.end(); }
    let b = readFileSync(f);
    if (c === "/index.html") { let s = b.toString().split("\n").filter((l) => !l.includes("comunicacao-no-estudio.js")); if (comLinha) s.splice(s.findIndex((l) => l.startsWith('<script src="paineis/estudio-joana-rapida.js"')) + 1, 0, linha); b = s.join("\n"); }
    r.writeHead(200, { "Content-Type": T[extname(c)] || "application/octet-stream", "Cache-Control": "no-store" }); r.end(b);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); base = `http://127.0.0.1:${srv.address().port}`;
  nav = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
});
after(async () => { await nav?.close(); srv?.close(); });
const painel = async (p) => { const f = await (await p.waitForSelector('iframe[title="Comunicação da Joana"]')).contentFrame(); await f.waitForSelector("#corpo:not([hidden])", { timeout: 15000 }); return f; };
const lateral = (f) => f.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

for (const [nome, ap] of Object.entries(AP)) test(`P-${nome}: painel com servidor e tela separados, filtros, etapas, toque ≥ 44 px, sem rolagem lateral`, async () => {
  const c = await nav.newContext(ap), p = await c.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(base + PASTA + "previa-estudio.html"); const f = await painel(p);
  await f.selectOption("#periodo", "3600000");
  await f.waitForFunction(() => /Última leitura às/.test(document.getElementById("sub").textContent));   assert.ok(await lateral(f)); assert.ok(await lateral(p));
  assert.equal(await f.locator(".msg").count(), 14);
  assert.match(await f.textContent("#estado"), /Nenhum alerta[\s\S]*8 de 10 respostas dentro da meta de 15\ss · 3 mensagens com vínculo não comprovado, fora da meta/);
  assert.deepEqual(await f.$$eval("#vinculos button b", (b) => b.map((x) => Number(x.textContent))), [10, 1, 2, 1]);
  assert.match(await f.textContent("#tempos"), /Servidor[\s\S]*mediana de 10 respostas · pior 21 s[\s\S]*Processamento[\s\S]*mediana de 10 respostas · pior 21 s[\s\S]*Tela e rede[\s\S]*mediana de 9 respostas · pior 17 s/);
  assert.match(await f.textContent("#lista"), /por causa da tela/); assert.match(await f.textContent("#lista"), /por causa do processamento/); assert.match(await f.textContent("#lista"), /1 anexo/); assert.equal(await f.locator(".pista i.p").count(), 10);
  assert.deepEqual(await f.evaluate(() => [...document.querySelectorAll("button,select")].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 44).map((b) => b.textContent)), []);
  await foto(p, "previa-" + nome);
  await f.locator('[data-f="atrasadas"]').tap(); assert.equal(await f.locator(".msg").count(), 2);
  await f.locator('[data-f="sem_resposta"]').tap(); assert.equal(await f.locator(".msg").count(), 1); await f.locator('[data-f="estimada"]').tap(); assert.equal(await f.locator(".msg").count(), 1); await f.locator(".linha").first().tap(); assert.match(await f.textContent("#lista"), /Vínculo não comprovado[\s\S]*estimada por ordem[\s\S]*Não conta na meta nem como respondida/); await f.locator(".linha").first().tap(); await f.locator('[data-f="indeterminada"]').tap(); assert.equal(await f.locator(".msg").count(), 2); await f.locator(".linha").first().tap(); assert.match(await f.textContent(".det"), /situação indeterminada[\s\S]*não recebe tempo próprio/); await f.locator(".linha").first().tap(); await f.locator('[data-f="todas"]').tap();
  await f.locator(".linha").nth(2).tap(); await foto(p, "previa-" + nome + "-lista"); assert.match(await f.textContent(".det"), /Servidor: mensagem gravada[\s\S]*processamento: modelo[\s\S]*Tela e rede[\s\S]*exibição no aparelho[\s\S]*Protocolo DEM-[\s\S]*vínculo comprovado/); assert.ok(await lateral(f));
  assert.deepEqual(erros, []); await c.close();
});

test("P-situações: cada botão da prévia chega à situação certa e a conversa só tem mensagens", { timeout: 120000 }, async () => {
  const c = await nav.newContext(AP["dell-notebook"]), p = await c.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(base + PASTA + "previa-estudio.html"); await painel(p);
  const sit = () => p.evaluate(() => ComunicacaoNoEstudio.analise().mensagens.slice(0, 1).map((x) => [x.situacao, x.causa])[0]);
  const ate = async (s, ms = 30000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await sit(); if (v && v[0] === s) return v; await p.waitForTimeout(200); } assert.fail(`esperava ${s}, ficou ${v}`); };
  const n = () => p.evaluate(() => Number(document.querySelector('[data-v="comunicacao"] .n')?.textContent || 0));
  await p.click('[data-c="rapida"]'); await p.waitForTimeout(2600); await ate("no_prazo");
  const m = await p.evaluate(() => ComunicacaoNoEstudio.analise().mensagens[0]); assert.ok(m.tela_ms > 100 && m.tela_ms < 1500 && m.servidor_ms >= 1650, JSON.stringify(m));
  await foto(p, "previa-conversa-limpa");
  await p.click('[data-c="falha"]'); await ate("falha"); assert.equal(await n(), 1);
  await p.click('[data-c="naoaparece"]'); await ate("nao_exibida", 40000); assert.equal(await n(), 2);
  await p.click('[data-v="comunicacao"]'); await (await painel(p)).waitForFunction(() => /não apareceu na conversa/.test(document.getElementById("estado").textContent)); await foto(p, "previa-alertas");
  await p.click('[data-v="conversa"]'); await p.click('[data-c="sem"]'); await ate("atraso_em_curso", 40000); await ate("sem_resposta", 45000);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll("#fio > *")].filter((x) => !x.classList.contains("m")).length), 0, "nada além das mensagens na conversa");
  await p.click('[data-c="rota"]'); await p.waitForFunction(() => ComunicacaoNoEstudio.analise().quedas.some((q) => !q.ate), null, { timeout: 25000 }); await p.waitForFunction(() => ComunicacaoNoEstudio.analise().quedas.every((q) => q.ate), null, { timeout: 40000 });
  assert.deepEqual(erros, []); await c.close();
});

test("P-vínculos: duas seguidas (2ª perdida, fora de ordem, sem vínculo) e com anexo", { timeout: 90000 }, async () => {
  const c = await nav.newContext(AP["galaxy-paisagem"]), p = await c.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message)); await p.goto(base + PASTA + "previa-estudio.html"); await painel(p);
  const dois = () => p.evaluate(() => ComunicacaoNoEstudio.analise().mensagens.slice(0, 2).reverse().map((x) => [x.situacao, x.vinculo])), n = () => p.evaluate(() => ComunicacaoNoEstudio.analise().alertas);
  const ate = async (quer, ms = 30000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await dois(); if (JSON.stringify(v) === JSON.stringify(quer)) return; await p.waitForTimeout(200); } assert.fail(JSON.stringify(v)); };
  await p.click('[data-c="troca"]'); await ate([["no_prazo", "responde_a"], ["no_prazo", "responde_a"]]); const [a, b] = await p.evaluate(() => ComunicacaoNoEstudio.analise().mensagens.slice(0, 2).map((x) => x.resposta_seq)); assert.ok(a < b, "a 2ª foi respondida antes da 1ª"); assert.equal(await n(), 0);
  await p.click('[data-c="perdida"]'); await ate([["no_prazo", "responde_a"], ["sem_propria", null]]); assert.equal(await n(), 1);
  await p.click('[data-c="anexo"]'); await p.waitForFunction(() => { const m = ComunicacaoNoEstudio.analise().mensagens[0]; return m.anexos === 1 && m.situacao === "no_prazo"; }, null, { timeout: 15000 });
  await p.click('[data-c="semprova"]'); await ate([["incerta", "incerto"], ["incerta", "incerto"]]); await ate([["incerta_falta", "incerto"], ["incerta_falta", "incerto"]], 60000); assert.equal(await n(), 2);
  await p.click('[data-v="comunicacao"]'); const f = await painel(p); await f.waitForFunction(() => /2 mensagens seguidas e 1 resposta: ao menos 1 ficou sem resposta própria/.test(document.getElementById("estado").textContent) && /resposta de outra mensagem/.test(document.getElementById("estado").textContent)); await foto(p, "previa-vinculos");
  assert.ok(await lateral(f)); assert.deepEqual(erros, []); await c.close();
});

/* ---------- SOL real ---------- */
const SESSAO = { access_token: "h." + Buffer.from('{"sub":"u-1"}').toString("base64") + ".TOKEN-NAO-PODE-VAZAR", user: { id: "u-1", email: "renato.couto@teste.invalid", user_metadata: { usuario: "renato.couto", nome: "Teste" } } };
const SEGREDO = "TEXTO-DA-CONVERSA-NAO-PODE-IR-AO-PAINEL";
async function sol({ prova = true, v54 = null, sessao = SESSAO, espera = 1500, ap = "dell-notebook", responder = true, demo = false } = {}) {
  const c = await nav.newContext({ ...AP[ap], serviceWorkers: "block" }), ev = [], est = { cai: false, metodos: [], painel: [], outras: [] }; let seq = 0;
  await c.route((u) => !u.href.startsWith(base), async (r) => {
    const q = r.request(), u = new URL(q.url()); if (!u.hostname.endsWith(".supabase.co")) return r.abort();
    const m = /^\/functions\/v1\/estudio-joana\/estudio\/v1\/pedidos(?:\/(DEM-[^/]+))?(\/\w+)?$/.exec(u.pathname);
    if (m) {
      est.metodos.push(q.method() + (q.headers().authorization === "Bearer " + SESSAO.access_token ? "" : " sem-sessao")); if (est.cai) return r.abort();
      if (q.method() === "POST") { const b = JSON.parse(q.postData()), prot = m[1] || "DEM-20261221-TESTE001", s = ++seq; ev.push({ prot, seq: s, tipo: m[1] ? "mensagem_solicitante" : "pedido", autor: "solicitante", texto: b.texto, em: new Date().toISOString() });
        if (v54) v54(ev, ev[ev.length - 1], () => ++seq); else if (responder) setTimeout(() => ev.push({ prot, seq: ++seq, tipo: "resposta_joana", autor: "joana", ...(prova ? { responde_a: s } : {}), texto: SEGREDO + " resposta fixa do teste", em: new Date().toISOString() }), espera);
        return r.fulfill({ status: 201, json: { protocolo: prot, situacao: "recebido" } }); }
      if (m[1]) return r.fulfill({ json: { situacao: "em_conversa", eventos: ev.filter((e) => e.prot === m[1] && e.seq > Number(u.searchParams.get("desde") || 0)).map(({ prot, ...e }) => e) } });
      return r.fulfill({ json: { pedidos: [...new Set(ev.map((e) => e.prot))].map((x) => ({ protocolo: x, projeto: "teste", criado_em: ev.find((e) => e.prot === x).em })) } });
    }
    if (u.pathname.startsWith("/rest/v1/projetos")) return r.fulfill({ json: [{ id: "teste", nome: "Projeto de teste", codigo: "TST", sigla: "TS", cor: "#334155", ativo: true, ordem: 1 }] });
    if (q.method() !== "GET" && u.pathname.startsWith("/rest/")) est.outras.push(q.method() + " " + u.pathname);
    return r.fulfill({ json: u.pathname.startsWith("/rest/") ? [] : u.pathname.endsWith("estudio-motor") ? { pedido: null, mensagens: [], versoes: [] } : {} });
  });
  if (!demo) await c.addInitScript((s) => { if (window.top === window && !sessionStorage.getItem("__t")) { sessionStorage.setItem("__t", "1"); sessionStorage.setItem("sol_sessao", s); } }, JSON.stringify(sessao));
  await c.exposeBinding("__msg", (_, m) => est.painel.push(m)); await c.addInitScript(() => { if (window.top !== window) window.addEventListener("message", (e) => window.__msg(JSON.stringify(e.data))); });
  const p = await c.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(base + "/index.html" + (demo ? "?demo=1" : "")); await p.waitForSelector("#menuGestao [data-v]", { state: "attached", timeout: 20000 }); await p.waitForFunction(() => E.projeto && document.getElementById("txt"), null, { timeout: 20000 });
  return { c, p, erros, est, ev };
}
const mandar = async (p, t) => { await p.waitForFunction(() => SolCanalJoana.decidir({ ia: "auto", projeto: "teste", token: "x" }), null, { timeout: 20000 }); await p.evaluate(() => { E.ia = "joana"; }); await p.fill("#txt", t); await p.click("#btEnv"); };
const abrir = async (p) => { await p.evaluate(() => document.querySelector('#menuGestao [data-v="comunicacao"]').click()); return painel(p); };

test("S-01 SOL real: envio de verdade pela tela, medição do D7, painel separa servidor e tela; nem token nem texto chegam ao painel", async () => {
  const x = await sol(); const { p } = x;
  const menu = await p.$$eval("#menuGestao [data-v]", (b) => b.map((y) => y.dataset.v)); assert.equal(menu[menu.indexOf("conversas") + 1], "comunicacao"); assert.equal(menu.filter((m) => m === "comunicacao").length, 1);
  await mandar(p, SEGREDO + " pergunta do teste"); await p.waitForFunction(() => EstudioJoanaRapida.medidas().length === 1, null, { timeout: 25000 });
  await p.waitForFunction(() => { const a = ComunicacaoNoEstudio.analise(); return a && a.mensagens.length === 1 && a.mensagens[0].total_ms !== null; }, null, { timeout: 15000 });
  const [m, d7] = await p.evaluate(() => [ComunicacaoNoEstudio.analise().mensagens[0], EstudioJoanaRapida.medidas()[0]]);
  assert.equal(m.total_ms, Math.round(d7.resposta_visivel_ms)); assert.ok(Math.abs(m.servidor_ms - 1500) < 300, m.servidor_ms); assert.equal(m.tela_ms, m.total_ms - m.servidor_ms); assert.equal(m.situacao, "no_prazo");
  assert.deepEqual(await p.evaluate(() => [ComunicacaoNoEstudio.analise().alertas, ComunicacaoNoEstudio.analise().quedas]), [0, []]); const f = await abrir(p); assert.match(await f.textContent("#lista"), /Dentro da meta/); assert.ok(await f.evaluate(() => innerWidth) > 600); await foto(p, "sol-real-dell");
  assert.ok(x.est.painel.length && !x.est.painel.some((m) => m.includes("NAO-PODE") ), "sem token e sem texto no painel");
  const local = await p.evaluate(() => localStorage.getItem("sol-d6-comunicacao-v1:u-1")); assert.ok(local && !local.includes("NAO-PODE") && !local.includes("pessoa"));
  assert.deepEqual(x.est.metodos.filter((y) => y !== "GET"), ["POST"], "o único POST é o envio da própria conversa"); assert.deepEqual(x.est.outras, []);
  await f.click("[data-l]"); await f.click(".det [data-abrir]"); await p.waitForFunction(() => E.vista === "conversa"); 
  assert.deepEqual(x.erros, []); await x.c.close();
});
test("S-02 conversa limpa: o fio fica igual com e sem o monitoramento", async () => {
  const foto = async (com) => { comLinha = com; const x = await sol({ espera: 700 }); await mandar(x.p, "Mensagem de comparação do teste"); await x.p.waitForFunction(() => EstudioJoanaRapida.medidas().length === 1, null, { timeout: 25000 }); await x.p.waitForTimeout(1500);
    const r = await x.p.evaluate(() => ({ fio: [...document.querySelectorAll("#fio *")].map((e) => e.tagName + "." + [...e.classList].join(".")), corpo: [...document.body.children].map((e) => e.tagName + "#" + e.id).filter((t) => !t.startsWith("SCRIPT")) })); await x.c.close(); return r; };
  const com = await foto(true), sem = await foto(false); comLinha = true; assert.ok(sem.fio.length > 5); assert.deepEqual(com, sem);
});
test("S-03 conversa limpa (ligada no patch): a linha técnica do D7 sai da conversa e a medição continua no painel", async () => {
  assert.match(LINHA, /data-conversa-limpa="1"/); const x = await sol({ espera: 700 }); await mandar(x.p, "Mensagem de teste da conversa limpa");
  await x.p.waitForSelector(".ejr-medida", { state: "attached", timeout: 25000 }); assert.equal(await x.p.isVisible(".ejr-medida"), false); assert.equal(await x.p.evaluate(() => EstudioJoanaRapida.medidas().length), 1); await x.c.close();
});
test("S-04 resposta gravada que não aparece na conversa vira alerta no menu (sem tocar na conversa) e some quando aparece", async () => {
  const x = await sol(); await x.p.evaluate(() => { EstudioConversa.desligar(); SolCanalJoana.novidades = async () => []; }); await mandar(x.p, "Mensagem cuja resposta não aparece");
  await x.p.waitForFunction(() => ComunicacaoNoEstudio.analise()?.mensagens[0]?.situacao === "nao_exibida", null, { timeout: 35000 });
  await x.p.evaluate(() => { const d = document.createElement("i"); d.dataset.joanaId = "DEM-20261221-TESTE001#2"; document.getElementById("fio").appendChild(d); });
  await x.p.waitForFunction(() => ComunicacaoNoEstudio.analise().alertas === 0, null, { timeout: 5000 }); assert.equal(await x.p.locator('#menuGestao [data-v="comunicacao"] .n').count(), 0); assert.deepEqual(x.erros, []); await x.c.close();
});
test("S-05 rota fora do ar: alerta na 2ª falha seguida, última leitura mantida, recuperação sozinha", async () => {
  const x = await sol({ responder: false }); await mandar(x.p, "Mensagem sem resposta do teste"); const f = await abrir(x.p); await f.waitForSelector(".msg"); x.est.cai = true;
  await f.waitForFunction(() => /rota da Joana não responde/.test(document.getElementById("estado").textContent), null, { timeout: 25000 }); assert.equal(await f.locator(".msg").count(), 1, "mantém a última leitura");
  x.est.cai = false; await f.waitForFunction(() => !/não responde/.test(document.getElementById("estado").textContent), null, { timeout: 25000 }); assert.deepEqual(x.erros, []); await x.c.close();
});
test("S-06 conta fora do teste da Joana e modo demonstração: nenhuma leitura, aviso no painel", async () => {
  for (const o of [{ sessao: { ...SESSAO, user: { id: "u-2", email: "outra.pessoa@teste.invalid", user_metadata: { usuario: "outra.pessoa" } } } }, { demo: true }]) {
    const x = await sol(o); await x.p.waitForTimeout(4500); await x.p.evaluate(() => document.querySelector('#menuGestao [data-v="comunicacao"]').click());
    const f = await (await x.p.waitForSelector('iframe[title="Comunicação da Joana"]')).contentFrame(); await f.waitForSelector("#nota:not([hidden])"); assert.match(await f.textContent("#nota"), o.demo ? /demonstração/ : /não está ligado/);
    assert.deepEqual(x.est.metodos, []); assert.deepEqual(x.erros, []); await x.c.close();
  }
});
test("S-07 Sair apaga a medição guardada no aparelho", async () => {
  const x = await sol({ espera: 500 }); await mandar(x.p, "Mensagem antes de sair do Estúdio"); await x.p.waitForFunction(() => localStorage.getItem("sol-d6-comunicacao-v1:u-1"), null, { timeout: 25000 });
  await x.p.evaluate(() => { document.getElementById("txt").value = ""; sair("Sessão encerrada no teste."); }); await x.p.waitForTimeout(2500); assert.equal(await x.p.evaluate(() => localStorage.getItem("sol-d6-comunicacao-v1:u-1")), null); await x.c.close();
});
test("S-08 SOL real, duas mensagens seguidas com a rota do D4 v5.4: cada uma com a sua resposta, texto e anexo fora do painel", async () => {
  // as respostas só saem depois das duas mensagens, e a da 2ª vem primeiro; o acompanhamento muda na mensagem já lida pela ponte
  const v54 = (ev, m, prox) => { m.acompanhamento = { estado: "enviada" }; m.anexos = [{ nome: SEGREDO + ".png", sha256: "NAO-PODE" }]; const minhas = ev.filter((e) => e.autor === "solicitante"); if (minhas.length !== 2) return;
    const responde = (q, ms) => setTimeout(() => { const s = prox(); ev.push({ prot: q.prot, seq: s, tipo: "resposta_joana", autor: "joana", natureza: "resposta_definitiva", definitiva: true, responde_a: q.seq, texto: SEGREDO + " resposta " + q.seq, em: new Date().toISOString() }); q.acompanhamento = { estado: "respondida", resposta: s }; }, ms); responde(minhas[1], 5000); responde(minhas[0], 7000); };
  const x = await sol({ v54 }); const { p } = x; await mandar(p, "Primeira mensagem do teste"); await p.waitForFunction(() => document.getElementById("txt").value === "", null, { timeout: 15000 });
  await p.waitForFunction(() => { const a = ComunicacaoNoEstudio.analise(); return a && a.mensagens.length === 1; }, null, { timeout: 15000 }); await mandar(p, "Segunda mensagem do teste");
  await p.waitForFunction(() => { const a = ComunicacaoNoEstudio.analise(); return a && a.mensagens.length === 2 && a.mensagens.every((m) => m.vinculo === "responde_a"); }, null, { timeout: 40000 });
  const m = await p.evaluate(() => ComunicacaoNoEstudio.analise().mensagens.reverse().map((y) => [y.protocolo, y.seq, y.resposta_seq, y.anexos, y.total_ms])); assert.equal(new Set(m.map((y) => y[0])).size, 1, "mesmo protocolo"); assert.ok(m[0][2] > m[1][2], "fora de ordem"); assert.deepEqual(m.map((y) => y[3]), [1, 1]);
  const med = await p.evaluate(() => EstudioJoanaRapida.medidas().map((y) => [y.seq_mensagem ?? null, y.seq_resposta ?? null])); assert.ok(m.every((y) => y[4] === null || med.some((z) => z[0] === y[1] && z[1] === y[2])), "só medição comprovadamente desta resposta: " + JSON.stringify({ med, m }));
  await abrir(p); await p.waitForTimeout(500); assert.ok(x.est.painel.length && !x.est.painel.some((y) => y.includes("NAO-PODE"))); assert.deepEqual(x.erros, []); await x.c.close();
});
test("S-09 acompanhamento que muda depois de lido: a ponte relê a mensagem aberta e acusa a 2ª fechada sem resposta própria (C-3b)", async () => {
  const v54 = (ev, m, prox) => { m.acompanhamento = { estado: "recebida_tecnicamente" }; const minhas = ev.filter((e) => e.autor === "solicitante"); if (minhas.length !== 2) return;
    setTimeout(() => { const s = prox(); ev.push({ prot: m.prot, seq: s, tipo: "resposta_joana", autor: "joana", responde_a: minhas[0].seq, texto: "Resposta da primeira", em: new Date().toISOString() }); for (const q of minhas) q.acompanhamento = { estado: "respondida", resposta: s }; }, 5000); };
  const x = await sol({ v54 }); const { p } = x; await mandar(p, "Primeira mensagem do teste"); await p.waitForFunction(() => document.getElementById("txt").value === "" && ComunicacaoNoEstudio.analise()?.mensagens.length === 1, null, { timeout: 20000 }); await mandar(p, "Segunda mensagem do teste");
  await p.waitForFunction(() => ComunicacaoNoEstudio.analise()?.mensagens[0]?.situacao === "sem_propria", null, { timeout: 40000 }); assert.deepEqual(await p.evaluate(() => [ComunicacaoNoEstudio.analise().alertas, ComunicacaoNoEstudio.analise().mensagens[1].vinculo]), [1, "responde_a"]); assert.deepEqual(x.erros, []); await x.c.close();
});
test("S-10 rota de hoje, sem responde_a nem acompanhamento: vira estimativa, fora da meta oficial, sem alerta falso", async () => {
  const x = await sol({ prova: false, espera: 700 }); const { p } = x; await mandar(p, "Mensagem de teste sem vínculo"); await p.waitForFunction(() => ComunicacaoNoEstudio.analise()?.mensagens[0]?.situacao === "estimada", null, { timeout: 25000 });
  const f = await abrir(p); assert.deepEqual(await f.$$eval("#vinculos button b", (b) => b.map((y) => Number(y.textContent))), [0, 1, 0, 0]); assert.match(await f.textContent("#estado"), /Nenhum alerta[\s\S]*sem cálculo: nenhuma resposta com vínculo comprovado/);
  assert.equal(await p.evaluate(() => ComunicacaoNoEstudio.analise().alertas), 0); assert.deepEqual(x.erros, []); await x.c.close();
});
