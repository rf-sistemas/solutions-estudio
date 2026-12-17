// TSK-20261217-NZ1PNT — testes sintéticos do perfil, troca e recuperação de senha (SOL v6, hml 6, redefinir red 1).
// Páginas reais servidas em 127.0.0.1; o Supabase Auth é SIMULADO aqui (contas de teste, nenhuma chamada ao servidor real);
// o SDK supabase-js 2.120.0 vem do pacote do npm (mesmos bytes do jsDelivr) e passa pela conferência de integridade (SRI).
// Uso: SDK_JS=<caminho do dist/umd/supabase.js> node --test testes/conta/conta.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { chromium } from "/opt/npm-tools/node_modules/playwright/index.mjs";

const RAIZ = new URL("../../", import.meta.url).pathname;
const SDK_JS = process.env.SDK_JS; if (!SDK_JS || !existsSync(SDK_JS)) throw new Error("defina SDK_JS");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".png": "image/png", ".css": "text/css" };
let srv, BASE, browser;

// ---------- Supabase Auth simulado (contas de teste) ----------
const auth = {
  contas: new Map(), tokens: new Map(), fluxos: new Map(), chamadas: [], correio: [], falharRede: false, recover429: false,
  reset() {
    this.contas = new Map([["teste.um@rflogistica.com.br", { id: "u1", senha: "SenhaAntiga2026x" }], ["joana.teste@rflogistica.com.br", { id: "u2", senha: "JoanaSenha2026y" }]]);
    this.tokens.clear(); this.fluxos.clear(); this.chamadas = []; this.correio = []; this.falharRede = false; this.recover429 = false;
  },
  sessao(email) { const t = "tk_" + randomUUID(); this.tokens.set(t, email); return { access_token: t, token_type: "bearer", expires_in: 3600, refresh_token: "rt_" + randomUUID(), user: { id: this.contas.get(email).id, email, user_metadata: {} } }; },
};
const b64u = (b) => Buffer.from(b).toString("base64url");
async function rotaAuth(route) {
  const req = route.request(), u = new URL(req.url()), p = u.pathname.replace("/auth/v1/", ""), corpo = req.postDataJSON?.() ?? null;
  const tok = (req.headers()["authorization"] || "").replace("Bearer ", ""), quem = auth.tokens.get(tok);
  auth.chamadas.push({ metodo: req.method(), rota: p + (u.search || ""), quem: quem || null, corpo });
  const R = (status, j) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(j ?? {}) });
  if (auth.falharRede) return route.abort("failed");
  if (p === "token" && u.searchParams.get("grant_type") === "password") {
    const c = auth.contas.get(String(corpo?.email || "").toLowerCase());
    return c && c.senha === corpo.password ? R(200, auth.sessao(corpo.email.toLowerCase())) : R(400, { error_code: "invalid_credentials", msg: "Invalid login credentials" });
  }
  if (p === "user" && req.method() === "PUT") {
    if (!quem) return R(401, { error_code: "bad_jwt" });
    if (Object.keys(corpo || {}).some((k) => !["password", "code_challenge", "code_challenge_method", "nonce"].includes(k))) return R(422, { error_code: "campo_nao_permitido" });   // nada de e-mail, telefone ou dados
    const c = auth.contas.get(quem); if (corpo.password === c.senha) return R(422, { error_code: "same_password", msg: "New password should be different" });
    if (String(corpo.password).length < 6) return R(422, { error_code: "weak_password", weak_password: { reasons: ["length"] } });
    c.senha = corpo.password; return R(200, { id: c.id, email: quem });
  }
  if (p === "user" && req.method() === "GET") return quem ? R(200, { id: auth.contas.get(quem).id, email: quem }) : R(401, {});
  if (p === "logout") { if (!quem) return R(401, {}); return route.fulfill({ status: 204, body: "" }); }
  if (p === "recover") {
    if (auth.recover429) return R(429, { error_code: "over_email_send_rate_limit", msg: "email rate limit exceeded" });
    const email = String(corpo?.email || "").toLowerCase();
    if (auth.contas.has(email)) { const code = randomUUID(); auth.fluxos.set(code, { email, desafio: corpo.code_challenge, metodo: corpo.code_challenge_method, usado: false, vence: Date.now() + 5 * 60e3 });
      auth.correio.push({ para: email, link: `${BASE}/redefinir.html?code=${code}`, code, redirect: u.searchParams.get("redirect_to") || corpo?.redirect_to || null }); }
    return R(200, {});   // o Supabase responde igual para conta inexistente
  }
  if (p === "token" && u.searchParams.get("grant_type") === "pkce") {
    const f = auth.fluxos.get(corpo?.auth_code);
    if (!f || f.usado) return R(404, { error_code: "flow_state_not_found", msg: "invalid flow state, no valid flow state found" });
    if (Date.now() > f.vence) return R(403, { error_code: "flow_state_expired", msg: "flow state has expired" });
    const ok = f.metodo === "s256" ? b64u(createHash("sha256").update(String(corpo.code_verifier || "")).digest()) === f.desafio : corpo.code_verifier === f.desafio;
    if (!ok) return R(403, { error_code: "bad_code_verifier", msg: "code challenge does not match previously saved code verifier" });
    f.usado = true; return R(200, auth.sessao(f.email));
  }
  return R(404, { error_code: "rota_nao_simulada" });
}

before(async () => {
  srv = createServer((q, r) => { const f = join(RAIZ, decodeURIComponent(new URL(q.url, "http://x").pathname)); if (!f.startsWith(RAIZ) || !existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "Content-Type": TIPOS[extname(f)] || "application/octet-stream" }); r.end(readFileSync(f)); });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); BASE = `http://127.0.0.1:${srv.address().port}`;
  browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
});
after(async () => { await browser?.close(); srv?.close(); });

async function abrir(pagina, { ctx = null, sessao = null } = {}) {
  ctx = ctx || await browser.newContext({ locale: "pt-BR", viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage(); const log = [];
  p.on("console", (m) => log.push(m.text())); p.on("pageerror", (e) => log.push("ERRO " + e.message));
  await ctx.route("https://lxotkjkthjviuectamtl.supabase.co/auth/v1/**", rotaAuth);
  await ctx.route("https://lxotkjkthjviuectamtl.supabase.co/rest/v1/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "[]" }));
  await ctx.route("https://lxotkjkthjviuectamtl.supabase.co/functions/v1/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await ctx.route("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js", (r) => r.fulfill({ status: 200, contentType: "text/javascript", headers: { "Access-Control-Allow-Origin": "*" }, body: readFileSync(SDK_JS) }));
  await ctx.route(/^https:\/\/(?!lxotkjkthjviuectamtl\.supabase\.co|cdn\.jsdelivr\.net)/, (r) => r.abort());
  if (sessao) await ctx.addInitScript((s) => sessionStorage.setItem("sol_sessao", JSON.stringify(s)), sessao);
  await p.goto(BASE + "/" + pagina); await p.waitForTimeout(300);
  return { ctx, p, log };
}
const entrar = async (p, usuario, senha) => { await p.fill("#lEmail", usuario); await p.fill("#lSenha", senha); await p.click("#lEntrar"); await p.waitForTimeout(250); };
const loginOk = (email, senha) => auth.contas.get(email)?.senha === senha;
const semSegredo = (texto, segredos) => segredos.filter((s) => s && String(texto).includes(s));

test("PS-01 avatar abre o menu de perfil com a conta da sessão; Esc fecha; Configurações tem 'Alterar minha senha'", async () => {
  auth.reset(); const { ctx, p } = await abrir("index.html");
  await entrar(p, "teste.um", "SenhaAntiga2026x");
  await p.click("#avatar"); assert.equal(await p.isVisible("#perfil"), true);
  assert.equal(await p.textContent("#pEmail"), "teste.um@rflogistica.com.br"); assert.equal(await p.getAttribute("#avatar", "aria-expanded"), "true");
  await p.keyboard.press("Escape"); assert.equal(await p.isVisible("#perfil"), false);
  await p.click("#avatar"); await p.click("#pConfig"); await p.waitForTimeout(300);
  assert.equal(await p.isVisible("#cfSenha"), true); await ctx.close();
});

test("PS-02 senha atual errada: mensagem clara e nada muda", async () => {
  auth.reset(); const { ctx, p } = await abrir("index.html"); await entrar(p, "teste.um", "SenhaAntiga2026x");
  await p.click("#avatar"); await p.click("#pSenha");
  await p.fill("#tsAtual", "errada-123456"); await p.fill("#tsNova", "NovaSenhaForte2027"); await p.fill("#tsNova2", "NovaSenhaForte2027"); await p.click("#tsSalvar"); await p.waitForTimeout(250);
  assert.match(await p.textContent("#tsErro"), /senha atual não confere/);
  assert.ok(loginOk("teste.um@rflogistica.com.br", "SenhaAntiga2026x")); assert.equal(auth.chamadas.filter((c) => c.metodo === "PUT").length, 0); await ctx.close();
});

test("PS-03 regras de força: fraca, sem número, com o usuário, igual à atual ou diferente na repetição → botão travado", async () => {
  auth.reset(); const { ctx, p } = await abrir("index.html"); await entrar(p, "teste.um", "SenhaAntiga2026x");
  await p.click("#avatar"); await p.click("#pSenha"); await p.fill("#tsAtual", "SenhaAntiga2026x");
  for (const [n1, n2] of [["curta1", "curta1"], ["SemNumeroNenhum", "SemNumeroNenhum"], ["testeum2026XYZ", "testeum2026XYZ"], ["SenhaAntiga2026x", "SenhaAntiga2026x"], ["NovaSenhaForte2027", "NovaSenhaForte2028"]]) {
    await p.fill("#tsNova", n1); await p.fill("#tsNova2", n2); assert.equal(await p.isDisabled("#tsSalvar"), true, n1 + "/" + n2);
  }
  await p.fill("#tsNova", "NovaSenhaForte2027"); await p.fill("#tsNova2", "NovaSenhaForte2027"); assert.equal(await p.isDisabled("#tsSalvar"), false); await ctx.close();
});

test("PS-04 troca com reautenticação: senha antiga deixa de entrar, a nova entra; só a própria conta, só o campo password", async () => {
  auth.reset(); const { ctx, p, log } = await abrir("index.html"); await entrar(p, "teste.um", "SenhaAntiga2026x");
  await p.click("#avatar"); await p.click("#pSenha");
  await p.fill("#tsAtual", "SenhaAntiga2026x"); await p.fill("#tsNova", "NovaSenhaForte2027"); await p.fill("#tsNova2", "NovaSenhaForte2027"); await p.click("#tsSalvar"); await p.waitForTimeout(300);
  const puts = auth.chamadas.filter((c) => c.metodo === "PUT");
  assert.equal(puts.length, 1); assert.equal(puts[0].quem, "teste.um@rflogistica.com.br"); assert.deepEqual(Object.keys(puts[0].corpo), ["password"]);   // a troca pela tela manda SÓ a senha
  const reauth = auth.chamadas.filter((c) => c.rota.startsWith("token?grant_type=password")); assert.equal(reauth.length, 2, "login + reautenticação");
  assert.ok(!loginOk("teste.um@rflogistica.com.br", "SenhaAntiga2026x")); assert.ok(loginOk("teste.um@rflogistica.com.br", "NovaSenhaForte2027"));
  assert.equal(auth.chamadas.some((c) => c.rota.startsWith("logout")), false, "sem marcar, não encerra outras sessões");
  assert.ok(loginOk("joana.teste@rflogistica.com.br", "JoanaSenha2026y"), "a conta da Joana não muda");
  assert.deepEqual(semSegredo(log.join("\n"), ["SenhaAntiga2026x", "NovaSenhaForte2027", ...auth.tokens.keys()]), []);
  assert.deepEqual(semSegredo(await p.evaluate(() => JSON.stringify(localStorage)), ["SenhaAntiga2026x", "NovaSenhaForte2027"]), []);
  // novo login com a senha antiga falha na tela
  const n = await abrir("index.html"); await entrar(n.p, "teste.um", "SenhaAntiga2026x"); assert.match(await n.p.textContent("#lErro"), /Não entrou/);
  await entrar(n.p, "teste.um", "NovaSenhaForte2027"); assert.equal(await n.p.isVisible("#login"), false);
  await n.ctx.close(); await ctx.close();
});

test("PS-05 'Encerrar minhas outras sessões' só quando marcado (logout scope=others com a sessão nova)", async () => {
  auth.reset(); const { ctx, p } = await abrir("index.html"); await entrar(p, "teste.um", "SenhaAntiga2026x");
  await p.click("#avatar"); await p.click("#pSenha");
  await p.fill("#tsAtual", "SenhaAntiga2026x"); await p.fill("#tsNova", "NovaSenhaForte2027"); await p.fill("#tsNova2", "NovaSenhaForte2027"); await p.check("#tsOutras"); await p.click("#tsSalvar"); await p.waitForTimeout(300);
  const lo = auth.chamadas.filter((c) => c.rota.startsWith("logout")); assert.equal(lo.length, 1); assert.equal(lo[0].rota, "logout?scope=others"); assert.equal(lo[0].quem, "teste.um@rflogistica.com.br");
  await ctx.close();
});

test("PS-06 conta alheia: trocar a senha de outra conta exige a senha dela; com a minha senha é recusado e nada muda", async () => {
  auth.reset(); const { ctx, p } = await abrir("index.html"); await entrar(p, "teste.um", "SenhaAntiga2026x");
  const r = await p.evaluate(() => SolConta.trocarSenha({ email: "joana.teste@rflogistica.com.br", atual: "SenhaAntiga2026x", nova: "TomadaDeConta2027" }));
  assert.equal(r.ok, false); assert.ok(loginOk("joana.teste@rflogistica.com.br", "JoanaSenha2026y")); assert.equal(auth.chamadas.filter((c) => c.metodo === "PUT").length, 0);
  await ctx.close();
});

test("PS-07 erro de rede na troca: mensagem explícita e nada muda", async () => {
  auth.reset(); const { ctx, p } = await abrir("index.html"); await entrar(p, "teste.um", "SenhaAntiga2026x");
  await p.click("#avatar"); await p.click("#pSenha"); auth.falharRede = true;
  await p.fill("#tsAtual", "SenhaAntiga2026x"); await p.fill("#tsNova", "NovaSenhaForte2027"); await p.fill("#tsNova2", "NovaSenhaForte2027"); await p.click("#tsSalvar"); await p.waitForTimeout(300);
  assert.match(await p.textContent("#tsErro"), /Sem conexão/); auth.falharRede = false; assert.ok(loginOk("teste.um@rflogistica.com.br", "SenhaAntiga2026x")); await ctx.close();
});

test("PS-08 'Esqueci minha senha': resposta NEUTRA igual para conta existente e inexistente; PKCE S256; volta para redefinir.html", async () => {
  auth.reset(); const { ctx, p } = await abrir("index.html");
  await p.click("#lEsqueci"); await p.fill("#lEmail", "teste.um"); await p.click("#lEsqEnviar"); await p.waitForTimeout(600); const m1 = await p.textContent("#lEsqMsg");
  await p.fill("#lEmail", "nao.existe"); await p.click("#lEsqEnviar"); await p.waitForTimeout(600); const m2 = await p.textContent("#lEsqMsg");
  assert.equal(m1, m2); assert.match(m1, /Se o usuário existir/);
  const rec = auth.chamadas.filter((c) => c.rota.startsWith("recover")); assert.equal(rec.length, 2);
  assert.equal(rec[0].corpo.code_challenge_method, "s256"); assert.ok(rec[0].corpo.code_challenge?.length >= 43);
  assert.equal(auth.correio.length, 1); assert.equal(auth.correio[0].redirect, "https://rf-sistemas.github.io/solutions-estudio/redefinir.html");
  await ctx.close();
});

test("PS-09 'Esqueci': erro de rede e excesso de tentativas aparecem (sem revelar se a conta existe)", async () => {
  auth.reset(); const { ctx, p } = await abrir("homologacao.html");
  await p.click("#lEsqueci"); await p.fill("#lEmail", "teste.um"); auth.recover429 = true; await p.click("#lEsqEnviar"); await p.waitForTimeout(600);
  assert.match(await p.textContent("#lEsqMsg"), /Muitas tentativas/); auth.recover429 = false; auth.falharRede = true;
  await p.click("#lEsqEnviar"); await p.waitForTimeout(600); assert.match(await p.textContent("#lEsqMsg"), /Sem conexão|carregar o módulo/); await ctx.close();
});

test("PS-10 redefinição completa: link do e-mail no MESMO navegador troca a senha; URL limpa; verificador apagado; nada vaza", async () => {
  auth.reset(); const { ctx, p } = await abrir("homologacao.html");
  await p.click("#lEsqueci"); await p.fill("#lEmail", "teste.um"); await p.click("#lEsqEnviar"); await p.waitForTimeout(600);
  const { link, code } = auth.correio[0]; const r = await ctx.newPage(); const log = []; r.on("console", (m) => log.push(m.text()));
  await r.goto(link); await r.waitForTimeout(300);
  assert.equal(new URL(r.url()).search, "", "o código sai da barra de endereço");
  await r.fill("#s1", "RecuperadaForte2027"); await r.fill("#s2", "RecuperadaForte2027"); await r.click("#salvar"); await r.waitForTimeout(500);
  assert.match(await r.textContent("#txt"), /Senha alterada/, "erro: " + await r.textContent("#erro") + " · chamadas: " + JSON.stringify(auth.chamadas.map((c) => c.metodo + " " + c.rota))); assert.ok(loginOk("teste.um@rflogistica.com.br", "RecuperadaForte2027"));
  const ls = await r.evaluate(() => JSON.stringify(localStorage)); assert.equal(ls.includes("sol-recuperacao"), false, "verificador e sessão curta apagados");
  assert.deepEqual(semSegredo(log.join("\n") + ls, ["RecuperadaForte2027", code, ...auth.tokens.keys()]), []);
  await ctx.close();
});

test("PS-11 link usado de novo → 'já foi usado'; senha não muda de novo", async () => {
  auth.reset(); const { ctx, p } = await abrir("index.html");
  await p.click("#lEsqueci"); await p.fill("#lEmail", "teste.um"); await p.click("#lEsqEnviar"); await p.waitForTimeout(600);
  const { link } = auth.correio[0]; auth.fluxos.get(auth.correio[0].code).usado = true;
  const r = await ctx.newPage(); await r.goto(link); await r.fill("#s1", "OutraForte2027abc"); await r.fill("#s2", "OutraForte2027abc"); await r.click("#salvar"); await r.waitForTimeout(500);
  assert.match(await r.textContent("#erro"), /já foi usado|outro navegador/); assert.ok(loginOk("teste.um@rflogistica.com.br", "SenhaAntiga2026x")); await ctx.close();
});

test("PS-12 link vencido → 'venceu'; senha não muda", async () => {
  auth.reset(); const { ctx, p } = await abrir("index.html");
  await p.click("#lEsqueci"); await p.fill("#lEmail", "teste.um"); await p.click("#lEsqEnviar"); await p.waitForTimeout(600);
  auth.fluxos.get(auth.correio[0].code).vence = Date.now() - 1000;
  const r = await ctx.newPage(); await r.goto(auth.correio[0].link); await r.fill("#s1", "OutraForte2027abc"); await r.fill("#s2", "OutraForte2027abc"); await r.click("#salvar"); await r.waitForTimeout(500);
  assert.match(await r.textContent("#erro"), /venceu/); assert.ok(loginOk("teste.um@rflogistica.com.br", "SenhaAntiga2026x"));
  assert.equal((await r.evaluate(() => Object.keys(localStorage))).some((k) => k.startsWith("sol-recuperacao")), false, "link vencido também apaga o verificador");
  await ctx.close();
});

test("PS-13 link aberto em OUTRO navegador (sem o verificador) → recusado; senha não muda", async () => {
  auth.reset(); const a = await abrir("index.html");
  await a.p.click("#lEsqueci"); await a.p.fill("#lEmail", "teste.um"); await a.p.click("#lEsqEnviar"); await a.p.waitForTimeout(600);
  const b = await abrir("index.html"); await b.p.goto(auth.correio[0].link);
  await b.p.fill("#s1", "Interceptada2027x"); await b.p.fill("#s2", "Interceptada2027x"); await b.p.click("#salvar"); await b.p.waitForTimeout(500);
  assert.match(await b.p.textContent("#erro"), /outro navegador|já foi usado/); assert.ok(loginOk("teste.um@rflogistica.com.br", "SenhaAntiga2026x"));
  await a.ctx.close(); await b.ctx.close();
});

test("PS-14 link antigo com token na URL (#access_token) e código malformado → recusados sem usar nada", async () => {
  auth.reset(); const { ctx, p } = await abrir("redefinir.html#access_token=abc.def.ghi&type=recovery");
  assert.match(await p.textContent("#erro"), /formato antigo/); assert.equal(await p.isVisible("#form"), false);
  await p.goto(BASE + "/redefinir.html?code=../../etc"); await p.waitForTimeout(200); assert.match(await p.textContent("#erro"), /Link inválido/);
  assert.equal(auth.chamadas.length, 0, "nenhuma chamada ao Auth"); await ctx.close();
});

test("PS-15 código que cai na página inicial (URL de retorno não cadastrada) é levado para redefinir.html", async () => {
  auth.reset(); const { ctx, p } = await abrir("index.html?code=11111111-2222-3333-4444-555555555555");
  assert.match(p.url(), /redefinir\.html$/); await ctx.close();
});

test("PS-16 o código novo não usa service_role, rota de administração, SQL nem as rotas da passkey/Joana", () => {
  const t = ["conta.js", "redefinir.html"].map((f) => readFileSync(join(RAIZ, f), "utf8")).join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1");   // só código, sem comentários
  for (const proibido of [/service_role/i, /\/auth\/v1\/admin/i, /auth\.users/i, /\/rest\/v1\//, /custodia/i, /oauth-consent|\/oauth\/|authorize\?/i, /console\.log\([^)]*(senha|token|password)/i])
    assert.equal(proibido.test(t), false, String(proibido));
  assert.match(readFileSync(join(RAIZ, "conta.js"), "utf8"), /integrity: "sha384-/);
});

test("PS-17 identificação: SOL v6, hml 6 e red 1 nos 4 lugares", () => {
  const idx = readFileSync(join(RAIZ, "index.html"), "utf8"), hml = readFileSync(join(RAIZ, "homologacao.html"), "utf8"), red = readFileSync(join(RAIZ, "redefinir.html"), "utf8");
  assert.match(idx, /rf-versao" content="6"/); assert.match(idx, /versao: 6, data: "2026-12-17"/);
  assert.match(hml, /rf-versao" content="hml 6"/); assert.match(hml, /versao: "hml 6"/);
  assert.match(red, /rf-versao" content="red 1"/); assert.match(red, /versao: "red 1"/);
});
