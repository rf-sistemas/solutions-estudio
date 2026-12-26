// D8 · 26/12/2026 · erro "invalid column for filter protocolo": reprodução e prova da correção com o Realtime verdadeiro. Rodar por rodar.sh.
// O módulo "antes" é o blob publicado (c91f753); o "depois" é o deste ramo. Todo o resto é igual nos dois.
import { test, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createServer, request } from "node:http";
import { createHmac, randomUUID } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

const RAIZ = new URL("../../", import.meta.url).pathname, MODULO = "/paineis/estudio-joana-rapida.js", PUBLICADO = "c91f753";
const { LAB_DB, LAB_SEGREDO, LAB_PORTA_RT, LAB_SDK } = process.env;
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const { chromium } = await import(PW), CHROME = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
const ERRO = "invalid column for filter protocolo", BATIDA = 25000;   // intervalo da batida do supabase-js 2.120.0
const RENATO = "00000000-0000-4000-8000-0000000000a1", OUTRA = "00000000-0000-4000-8000-0000000000b2";
const antes = execFileSync("git", ["-C", RAIZ, "show", PUBLICADO + ":" + MODULO.slice(1)]).toString(), depois = readFileSync(join(RAIZ, MODULO), "utf8");

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (c) => { const x = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600, ...c }); return x + "." + createHmac("sha256", LAB_SEGREDO).update(x).digest("base64url"); };
const login = (sub, extra = {}) => jwt({ role: "authenticated", sub, ...extra });
const sql = (q) => execFileSync("docker", ["exec", "-e", "PGPASSWORD=postgres", LAB_DB, "psql", "-h", "localhost", "-U", "supabase_admin", "-d", "postgres", "-XAtq", "-v", "ON_ERROR_STOP=1", "-c", q]).toString().trim();
const erros = () => { const r = spawnSync("docker", ["logs", LAB_DB], { encoding: "utf8", maxBuffer: 1 << 28 }); return (r.stdout + r.stderr).split(`ERROR:  ${ERRO}`).length - 1; };
const inscritos = () => sql("select coalesce(string_agg(distinct claims->>'role', ','), '') from realtime.subscription where entity = 'joana_memoria.rascunhos'::regclass");
const quantos = () => Number(sql("select count(*) from realtime.subscription where entity = 'joana_memoria.rascunhos'::regclass"));
const gravar = (prot, seq, texto, dono = RENATO, final = false) => sql(`insert into joana_memoria.rascunhos (protocolo, seq_origem, solicitante, texto, final) values ('${prot}', ${seq}, '${dono}', '${texto}', ${final})
  on conflict (protocolo, seq_origem) do update set texto = excluded.texto, final = excluded.final, atualizado_em = now()`);
const dorme = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function ate(f, ms = 20000) { const t = Date.now(); for (;;) { if (await f()) return true; if (Date.now() - t > ms) return false; await dorme(250); } }
const novoProt = () => "DEM-20261226-" + randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();

let srv, base, nav, modulo = depois; const sockets = new Set();
before(async () => {
  // página + a porta /realtime/v1 do Supabase: a chave pública do endereço vira o papel anon (como no serviço hospedado); as mensagens passam sem mudança
  srv = createServer((q, r) => {
    const c0 = decodeURIComponent(new URL(q.url, "http://x").pathname), c = c0 === "/" ? "/index.html" : c0, f = join(RAIZ, c);
    if (c.includes("..") || !existsSync(f)) { r.writeHead(404); return r.end(); }
    let b = c === MODULO ? modulo : readFileSync(f);
    if (c === "/index.html") { const h = b.toString(); b = h.replace(/(const CONFIG = \{ url: ")[^"]+/, "$1" + base); assert.notEqual(b, h); }
    r.writeHead(200, { "Content-Type": TIPOS[extname(c)] || "application/octet-stream", "Cache-Control": "no-store" }); r.end(b);
  });
  srv.on("upgrade", (q, s, cab) => {
    const u = new URL(q.url, "http://x"); u.pathname = u.pathname.replace("/realtime/v1", "/socket"); u.searchParams.set("apikey", jwt({ role: "anon" }));
    const p = request({ host: "127.0.0.1", port: LAB_PORTA_RT, path: u.pathname + u.search, headers: { ...q.headers, host: "realtime-dev.localhost" } });
    p.on("upgrade", (res, t, cab2) => {
      s.write("HTTP/1.1 101 Switching Protocols\r\n" + Object.entries(res.headers).map(([k, v]) => `${k}: ${v}\r\n`).join("") + "\r\n");
      if (cab2.length) s.write(cab2); if (cab.length) t.write(cab);
      s.pipe(t).pipe(s); sockets.add(s); for (const x of [s, t]) { x.on("error", () => { s.destroy(); t.destroy(); }); x.on("close", () => { sockets.delete(s); s.destroy(); t.destroy(); }); }
    });
    p.on("response", (res) => { s.end(`HTTP/1.1 ${res.statusCode} x\r\n\r\n`); }); p.on("error", () => s.destroy()); p.end();
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); base = `http://127.0.0.1:${srv.address().port}`;
  nav = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
  const s = await sol(depois); await s.p.evaluate((x) => EstudioJoanaRapida.assinar(x, () => {}), novoProt());   // servidor quente nas RP-01 a RP-04
  assert.ok(await ate(() => quantos() === 1, 60000), "o laboratório não subiu"); await soltar();
});
// cada prova começa sem inscrição de outra
const soltar = async () => { for (const c of nav.contexts()) await c.close(); assert.ok(await ate(() => quantos() === 0, 60000), "inscrições não foram desfeitas"); };
afterEach(soltar);
after(async () => { await nav?.close(); for (const s of sockets) s.destroy(); srv?.close(); });

/** index.html com login fictício; a rota da Joana fica em memória e NÃO devolve trecho: texto progressivo na tela só pode ter vindo do Realtime */
async function sol(codigo, token = login(RENATO)) {
  modulo = codigo;
  const c = await nav.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" }), ev = [], falhas = []; let seq = 0;
  await c.route((u) => u.href.startsWith("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/"), (r) => r.fulfill({ body: readFileSync(LAB_SDK), contentType: "text/javascript", headers: { "Access-Control-Allow-Origin": "*" } }));
  await c.route((u) => !u.href.startsWith(base) && !u.href.includes("cdn.jsdelivr.net/npm/@supabase/"), (r) => r.abort());
  await c.route((u) => u.href.startsWith(base) && /^\/(functions|rest|auth)\//.test(u.pathname), (r) => {
    const q = r.request(), u = new URL(q.url()), m = /^\/functions\/v1\/estudio-joana\/estudio\/v1\/pedidos(?:\/(DEM-[^/]+))?(\/\w+)?$/.exec(u.pathname);
    if (m && q.method() === "POST") {
      const prot = m[1] || novoProt(); ev.push({ prot, seq: ++seq, tipo: m[1] ? "mensagem_solicitante" : "pedido", autor: "solicitante", texto: JSON.parse(q.postData()).texto, em: new Date().toISOString() });
      return r.fulfill({ status: 201, json: { protocolo: prot, situacao: "recebido" } });
    }
    if (m && m[1]) return r.fulfill({ json: { situacao: "em_conversa", eventos: ev.filter((e) => e.prot === m[1] && e.seq > Number(u.searchParams.get("desde") || 0)).map(({ prot, ...e }) => e) } });
    if (m) return r.fulfill({ json: { pedidos: [...new Set(ev.map((e) => e.prot))].map((x) => ({ protocolo: x, projeto: "teste", criado_em: ev.find((e) => e.prot === x).em })) } });
    if (u.pathname.startsWith("/rest/v1/projetos")) return r.fulfill({ json: [{ id: "teste", nome: "Projeto de teste", codigo: "TST", sigla: "TS", cor: "#334155", ativo: true, ordem: 1 }] });
    return r.fulfill({ json: u.pathname.startsWith("/rest/") ? [] : u.pathname.endsWith("estudio-motor") ? { pedido: null, mensagens: [], versoes: [] } : {} });
  });
  const sessao = { access_token: token, user: { id: RENATO, email: "renato.couto@teste.invalid", user_metadata: { usuario: "renato.couto", nome: "Renato Couto" } } };
  await c.addInitScript((s) => { if (window.top === window && !sessionStorage.getItem("__t")) { sessionStorage.setItem("__t", "1"); sessionStorage.setItem("sol_sessao", s); } }, JSON.stringify(sessao));
  const p = await c.newPage(); p.on("pageerror", (e) => falhas.push(e.message));
  await p.goto(base + "/index.html"); await p.waitForSelector("#menuGestao [data-v]", { state: "attached", timeout: 20000 }); await p.waitForFunction(() => E.projeto && document.getElementById("txt") && SolCanalJoana.decidir({ ia: "auto", projeto: "teste", token: "x" }), null, { timeout: 20000 });
  const mandar = async (t) => { const n = ev.length; await p.evaluate(() => { E.ia = "joana"; }); await p.fill("#txt", t); await p.click("#btEnv"); assert.ok(await ate(() => ev.length > n), "o envio não chegou à rota: " + await p.evaluate(() => document.getElementById("fio").innerText.slice(-300))); return ev.at(-1); };
  const escrevendo = () => p.evaluate(() => [...document.querySelectorAll("#fio .ec-bolha.ec-escrevendo .corpo")].map((x) => x.textContent).join("|"));
  const subscrito = (prot) => ate(() => p.evaluate((x) => EstudioJoanaRapida.canais().some((k) => k.protocolo === x && k.estado === "subscribed"), prot));
  return { c, p, ev, falhas, mandar, escrevendo, subscrito };
}

/** o mesmo percurso nos dois: uma conversa do histórico já aberta e uma mensagem nova, enviada pela tela */
async function percurso(codigo) {
  const e0 = erros(), s = await sol(codigo), historico = novoProt();
  await s.p.evaluate((x) => EstudioJoanaRapida.assinar(x, () => {}), historico); assert.ok(await ate(() => quantos() === 1), "a 1ª inscrição é aceita nos dois"); await dorme(1000);
  const m = await s.mandar("Mensagem nova para a Joana"); assert.ok(await s.subscrito(m.prot), "a tela se considera inscrita nos dois"); await dorme(2000);
  gravar(m.prot, m.seq, "Olá, Renato."); await dorme(1500); const t1 = await s.escrevendo();
  gravar(m.prot, m.seq, "Olá, Renato. Estou montando a resposta"); await dorme(2500); const t2 = await s.escrevendo();
  return { s, m, t1, t2, novos: erros() - e0, aceitas: quantos(), papeis: inscritos() };
}
const medida = (n, r) => console.log(`# medida ${n}: erros ${r.novos}; inscrições aceitas ${r.aceitas} de 2 (${r.papeis}); texto na tela: "${r.t1}" e depois "${r.t2}"`);

test("RP-01 ANTES (publicado c91f753): só a 1ª conversa é aceita; a mensagem nova dá o erro do HML e o texto progressivo não aparece", async () => {
  const r = await percurso(antes); medida("ANTES", r);
  assert.ok(r.novos >= 1, "o erro do HML não foi reproduzido"); assert.equal(r.aceitas, 1); assert.equal(r.t1 + r.t2, "");
});

test("RP-02 DEPOIS (este ramo), mesmo percurso: zero erro, as duas conversas inscritas como authenticated e o texto aparece aos poucos", async () => {
  const r = await percurso(depois); medida("DEPOIS", r);
  assert.equal(r.novos, 0); assert.equal(r.aceitas, 2); assert.equal(r.papeis, "authenticated");
  assert.equal(r.t1, "Olá, Renato."); assert.equal(r.t2, "Olá, Renato. Estou montando a resposta"); assert.deepEqual(r.s.falhas, []);
});

test("RP-03 DEPOIS: 12 conversas juntas, batida do SDK, queda da conexão e login renovado continuam sem erro e entregando", async () => {
  const e0 = erros(), s = await sol(depois), prots = Array.from({ length: 12 }, novoProt);
  await s.p.evaluate((l) => { window.__r = {}; for (const x of l) EstudioJoanaRapida.assinar(x, (ev) => { window.__r[x] = ev.at(-1).texto; }); }, prots);
  const todas = () => ate(() => quantos() === 12 && inscritos() === "authenticated", 30000);
  const chegaEm = async (texto) => ate(async () => { sql(`insert into joana_memoria.rascunhos (protocolo, seq_origem, solicitante, texto) select x, 1, '${RENATO}', '${texto}' from unnest('{${prots}}'::text[]) x on conflict (protocolo, seq_origem) do update set texto = excluded.texto`);
    await dorme(500); return s.p.evaluate(([l, t]) => l.every((x) => window.__r[x] === t), [prots, texto]); });
  assert.ok(await todas(), "nem todas foram inscritas: " + quantos()); assert.ok(await chegaEm("inicio"));
  await dorme(BATIDA + 3000); assert.ok(await todas()); assert.ok(await chegaEm("depois da batida"));
  await s.p.evaluate((t) => { sessao.access_token = t; }, login(RENATO, { marca: "renovado" }));
  const renovadas = () => Number(sql("select count(*) from realtime.subscription where claims->>'marca' = 'renovado'"));
  assert.ok(await ate(() => renovadas() === 12, BATIDA + 15000), "o login renovado não chegou às inscrições: " + renovadas()); assert.ok(await chegaEm("login renovado"));
  for (const x of sockets) x.destroy(); await dorme(1500);
  assert.ok(await todas(), "não voltou depois da queda"); assert.ok(await chegaEm("depois da queda"));
  console.log(`# medida DEPOIS, 12 conversas (batida, renovação e queda): ${erros() - e0} erros`);
  assert.equal(erros() - e0, 0); assert.deepEqual(s.falhas, []);
});

test("RP-04 a proteção não mudou: outra pessoa não recebe o rascunho, anon continua sem acesso e Sair desfaz a inscrição", async () => {
  const e0 = erros(), s = await sol(depois, login(OUTRA)), x = novoProt();
  await s.p.evaluate((x) => { window.__r = []; EstudioJoanaRapida.assinar(x, (ev) => window.__r.push(...ev)); }, x);
  assert.ok(await ate(() => quantos() === 1));
  // a linha da própria pessoa chega (o canal está vivo); a do Renato, gravada antes dela no mesmo protocolo, não
  assert.ok(await ate(async () => { gravar(x, 1, "segredo do Renato", RENATO); gravar(x, 2, "da propria pessoa", OUTRA); await dorme(400); return (await s.p.evaluate(() => window.__r.length)) > 0; }));
  const textos = await s.p.evaluate(() => window.__r.map((e) => e.texto)); assert.ok(textos.includes("da propria pessoa")); assert.ok(!textos.includes("segredo do Renato"));
  assert.equal(sql("select has_table_privilege('anon', 'joana_memoria.rascunhos', 'select') or has_schema_privilege('anon', 'joana_memoria', 'usage')"), "f");
  await s.p.evaluate(() => { sessao = null; EstudioJoanaRapida.limpar(); }); assert.ok(await ate(() => quantos() === 0)); await dorme(BATIDA + 3000);
  assert.equal(quantos(), 0); assert.equal(erros() - e0, 0);
});

test("RP-05 queda da conexão com UMA conversa aceita: ANTES ela volta recusada, com o erro do HML, e para de entregar; DEPOIS volta e entrega, sem erro", async () => {
  const cair = async (codigo) => {
    const e0 = erros(), s = await sol(codigo), x = novoProt();
    await s.p.evaluate((x) => { window.__r = ""; EstudioJoanaRapida.assinar(x, (ev) => { window.__r = ev.at(-1).texto; }); }, x);
    const chega = async (t, ms) => ate(async () => { gravar(x, 1, t); await dorme(400); return (await s.p.evaluate(() => window.__r)) === t; }, ms);
    assert.ok(await ate(() => quantos() === 1)); assert.ok(await chega("antes da queda"), "a 1ª inscrição entrega nos dois");
    for (const k of sockets) k.destroy(); await dorme(5000);
    const r = { entregou: await chega("depois da queda", 12000), erros: erros() - e0 }; await soltar(); return r;
  };
  const a = await cair(antes), d = await cair(depois);
  console.log(`# medida QUEDA, 1 conversa: antes ${a.erros} erro(s), texto ${a.entregou ? "chegou" : "não chegou"}; depois ${d.erros} erro(s), texto ${d.entregou ? "chegou" : "não chegou"}`);
  assert.ok(a.erros >= 1); assert.equal(a.entregou, false); assert.deepEqual(d, { entregou: true, erros: 0 });
});
