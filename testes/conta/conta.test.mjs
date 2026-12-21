// TSK-20261217-NZ1PNT — testes sintéticos do perfil, troca e recuperação de senha (SOL v7, hml 7, redefinir red 2 — delta D3 S-1..S-5).
// Páginas reais servidas em 127.0.0.1; o Supabase Auth é SIMULADO aqui (contas de teste, nenhuma chamada ao servidor real);
// o SDK supabase-js 2.120.0 vem do pacote do npm (mesmos bytes do jsDelivr) e passa pela conferência de integridade (SRI).
// Uso: SDK_JS=<caminho do dist/umd/supabase.js> node --test testes/conta/conta.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { createHash, randomUUID } from "node:crypto";
const { chromium } = await import(process.env.PLAYWRIGHT || ["/opt/npm-tools/node_modules/playwright/index.mjs", "/opt/node-tools/node_modules/playwright/index.mjs"].find(existsSync));   // v14: acha o Playwright nos dois lugares

const RAIZ = new URL("../../", import.meta.url).pathname;
const SDK_JS = process.env.SDK_JS; if (!SDK_JS || !existsSync(SDK_JS)) throw new Error("defina SDK_JS");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".png": "image/png", ".css": "text/css" };
let srv, BASE, browser;

// ---------- Supabase Auth simulado (contas de teste) ----------
const auth = {
  contas: new Map(), tokens: new Map(), fluxos: new Map(), chamadas: [], correio: [], falharRede: false, recover429: false,
  reset() {
    this.contas = new Map([["teste.um@rflogistica.com.br", { id: "u1", senha: "SenhaAntiga2026x" }], ["joana.teste@rflogistica.com.br", { id: "u2", senha: "JoanaSenha2026y" }],
      ["comercial@rflogistica.com.br", { id: "a8900fbb", senha: "RenatoReal2026z", meta: { nome: "Renato", usuario: "renato.couto", primeiro_acesso: false } }]]);
    this.tokens.clear(); this.fluxos.clear(); this.chamadas = []; this.correio = []; this.falharRede = false; this.recover429 = false; this.rpcFalha = false;
  },
  sessao(email) { const t = "tk_" + randomUUID(); this.tokens.set(t, email); return { access_token: t, token_type: "bearer", expires_in: 3600, refresh_token: "rt_" + randomUUID(), user: { id: this.contas.get(email).id, email, user_metadata: this.contas.get(email).meta || {} } }; },
  /** estado ANTES da correção 7789ef5: a conta do Renato ainda com o e-mail fabricado */
  legado() { const c = this.contas.get("comercial@rflogistica.com.br"); this.contas.delete("comercial@rflogistica.com.br"); this.contas.set("renato.couto@rflogistica.com.br", { ...c, meta: { nome: "Renato", primeiro_acesso: false } }); },
};
const b64u = (b) => Buffer.from(b).toString("base64url");
async function rotaAuth(route) {
  const req = route.request(), u = new URL(req.url()), p = u.pathname.replace("/auth/v1/", ""), corpo = req.postDataJSON?.() ?? null;
  const tok = (req.headers()["authorization"] || "").replace("Bearer ", ""), quem = auth.tokens.get(tok);
  auth.chamadas.push({ metodo: req.method(), rota: p + (u.search || ""), quem: quem || null, corpo, token: tok || null });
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
  // OAUTH-1: a função do banco que encerra só as outras sessões de NAVEGADOR (a do ChatGPT fica)
  if (p.endsWith("/rest/v1/rpc/sol_encerrar_outras_sessoes")) { if (!quem) return R(401, {}); if (auth.rpcFalha) return R(404, { message: "function not found" });
    return R(200, { ok: true, encerradas: 1, apps_encerrados: 0, apps_mantidos: 1 }); }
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
  await ctx.route("https://lxotkjkthjviuectamtl.supabase.co/rest/v1/**", (r) => (r.request().url().includes("/rest/v1/rpc/sol_encerrar_outras_sessoes") ? rotaAuth(r) : r.fulfill({ status: 200, contentType: "application/json", body: "[]" })));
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
  const tokenAntes = await p.evaluate(() => JSON.parse(sessionStorage.getItem("sol_sessao")).access_token);
  await p.click("#avatar"); await p.click("#pSenha");
  await p.fill("#tsAtual", "SenhaAntiga2026x"); await p.fill("#tsNova", "NovaSenhaForte2027"); await p.fill("#tsNova2", "NovaSenhaForte2027"); await p.click("#tsSalvar"); await p.waitForTimeout(300);
  const tokenDepois = await p.evaluate(() => JSON.parse(sessionStorage.getItem("sol_sessao")).access_token); assert.notEqual(tokenDepois, tokenAntes, "a tela passa a usar a sessão nova");
  const puts = auth.chamadas.filter((c) => c.metodo === "PUT");
  assert.equal(puts.length, 1); assert.equal(puts[0].quem, "teste.um@rflogistica.com.br"); assert.deepEqual(Object.keys(puts[0].corpo), ["password"]);   // a troca pela tela manda SÓ a senha
  const reauth = auth.chamadas.filter((c) => c.rota.startsWith("token?grant_type=password")); assert.equal(reauth.length, 2, "login + reautenticação");
  assert.ok(!loginOk("teste.um@rflogistica.com.br", "SenhaAntiga2026x")); assert.ok(loginOk("teste.um@rflogistica.com.br", "NovaSenhaForte2027"));
  const lo4 = auth.chamadas.filter((c) => c.rota.startsWith("logout"));
  assert.deepEqual(lo4.map((c) => c.rota), ["logout?scope=local"], "sem marcar: não encerra as outras; só a sessão ANTERIOR desta tela (S-3)");
  assert.equal(lo4[0].token, tokenAntes, "S-3: o logout local é feito com o token da sessão de antes da troca");
  assert.ok(loginOk("joana.teste@rflogistica.com.br", "JoanaSenha2026y"), "a conta da Joana não muda");
  assert.deepEqual(semSegredo(log.join("\n"), ["SenhaAntiga2026x", "NovaSenhaForte2027", ...auth.tokens.keys()]), []);
  assert.deepEqual(semSegredo(await p.evaluate(() => JSON.stringify(localStorage)), ["SenhaAntiga2026x", "NovaSenhaForte2027"]), []);
  // novo login com a senha antiga falha na tela
  const n = await abrir("index.html"); await entrar(n.p, "teste.um", "SenhaAntiga2026x"); assert.match(await n.p.textContent("#lErro"), /Não entrou/);
  await entrar(n.p, "teste.um", "NovaSenhaForte2027"); assert.equal(await n.p.isVisible("#login"), false);
  await n.ctx.close(); await ctx.close();
});

test("PS-05 'Encerrar minhas outras sessões' só quando marcado (OAUTH-1: função do banco com a sessão nova, nunca logout scope=others)", async () => {
  auth.reset(); const { ctx, p } = await abrir("index.html"); await entrar(p, "teste.um", "SenhaAntiga2026x");
  await p.click("#avatar"); await p.click("#pSenha");
  await p.fill("#tsAtual", "SenhaAntiga2026x"); await p.fill("#tsNova", "NovaSenhaForte2027"); await p.fill("#tsNova2", "NovaSenhaForte2027"); await p.check("#tsOutras"); await p.click("#tsSalvar"); await p.waitForTimeout(300);
  const rpc = auth.chamadas.filter((c) => c.rota.endsWith("rpc/sol_encerrar_outras_sessoes")); assert.equal(rpc.length, 1); assert.equal(rpc[0].quem, "teste.um@rflogistica.com.br");
  assert.deepEqual(rpc[0].corpo, { p: {} }, "sem incluir_apps: o ChatGPT fica");
  assert.equal(auth.chamadas.filter((c) => /^logout\?scope=(others|global)/.test(c.rota)).length, 0, "nunca o logout scope=others/global");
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
  await r.goto(link); await r.waitForTimeout(500);
  assert.equal(new URL(r.url()).search, "", "o código sai da barra de endereço");
  assert.match(await r.textContent("#txt"), /teste\.um/, "S-1: a conta aparece antes de criar a senha");
  const lsAberto = await r.evaluate(() => JSON.stringify(localStorage)); assert.equal(lsAberto.includes("sol-recuperacao"), false, "S-1: a sessão curta fica só na memória; o verificador já saiu");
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
  const r = await ctx.newPage(); await r.goto(link); await r.waitForTimeout(500);
  assert.match(await r.textContent("#erro"), /já foi usado|outro navegador/); assert.equal(await r.isVisible("#form"), false, "S-1: recusa já ao abrir, sem formulário"); assert.ok(loginOk("teste.um@rflogistica.com.br", "SenhaAntiga2026x")); await ctx.close();
});

test("PS-12 link vencido → 'venceu'; senha não muda", async () => {
  auth.reset(); const { ctx, p } = await abrir("index.html");
  await p.click("#lEsqueci"); await p.fill("#lEmail", "teste.um"); await p.click("#lEsqEnviar"); await p.waitForTimeout(600);
  auth.fluxos.get(auth.correio[0].code).vence = Date.now() - 1000;
  const r = await ctx.newPage(); await r.goto(auth.correio[0].link); await r.waitForTimeout(500);
  assert.match(await r.textContent("#erro"), /venceu/); assert.ok(loginOk("teste.um@rflogistica.com.br", "SenhaAntiga2026x"));
  assert.equal((await r.evaluate(() => Object.keys(localStorage))).some((k) => k.startsWith("sol-recuperacao")), false, "link vencido também apaga o verificador");
  await ctx.close();
});

test("PS-13 link aberto em OUTRO navegador (sem o verificador) → recusado; senha não muda", async () => {
  auth.reset(); const a = await abrir("index.html");
  await a.p.click("#lEsqueci"); await a.p.fill("#lEmail", "teste.um"); await a.p.click("#lEsqEnviar"); await a.p.waitForTimeout(600);
  const b = await abrir("index.html"); await b.p.goto(auth.correio[0].link); await b.p.waitForTimeout(500);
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
  // OAUTH-1: a ÚNICA rota /rest/v1/ permitida é a função que encerra só as sessões de navegador da própria conta
  assert.equal((t.match(/\/rest\/v1\/[^"'`\s]*/g) || []).filter((x) => x !== "/rest/v1/rpc/sol_encerrar_outras_sessoes").length, 0, "nenhuma outra rota /rest/v1/");
  for (const proibido of [/service_role/i, /\/auth\/v1\/admin/i, /auth\.users/i, /\/rest\/v1\/(?!rpc\/sol_encerrar_outras_sessoes)/, /custodia/i, /oauth-consent|\/oauth\/|authorize\?/i, /console\.log\([^)]*(senha|token|password)/i])
    assert.equal(proibido.test(t), false, String(proibido));
  assert.match(readFileSync(join(RAIZ, "conta.js"), "utf8"), /integrity: "sha384-/);
});

test("PS-17 identificação: SOL v13 (série inteira, N-1; v11 = painéis, v12 = integração visual, v13 = modos de visualização; v10 reservada ao D1), hml 8.1 e red 2 nos 4 lugares", () => {
  const idx = readFileSync(join(RAIZ, "index.html"), "utf8"), hml = readFileSync(join(RAIZ, "homologacao.html"), "utf8"), red = readFileSync(join(RAIZ, "redefinir.html"), "utf8");
  assert.match(idx, /rf-versao" content="15"/); assert.match(idx, /versao: 15, data: "2026-12-20"/);
  assert.match(hml, /rf-versao" content="hml 8.1"/); assert.match(hml, /versao: "hml 8.1"/);
  assert.match(red, /rf-versao" content="red 2"/); assert.match(red, /versao: "red 2"/);
});

// ===================== delta do parecer D3 (17/12): S-1..S-5 =====================
async function linkPara(ctx, p, usuario = "teste.um") {
  await p.click("#lEsqueci"); await p.fill("#lEmail", usuario); await p.click("#lEsqEnviar"); await p.waitForTimeout(600);
  const r = await ctx.newPage(); await r.goto(auth.correio.at(-1).link); await r.waitForTimeout(500); return r;
}
test("PS-18 S-1: regra 'sem o seu usuário' aparece ANTES de salvar; senha recusada não queima o link; depois a válida grava", async () => {
  auth.reset(); const { ctx, p } = await abrir("homologacao.html"); const r = await linkPara(ctx, p);
  assert.match(await r.textContent("#regras"), /sem o seu usuário/);
  await r.fill("#s1", "TesteUm2027forte"); await r.fill("#s2", "TesteUm2027forte"); assert.equal(await r.isDisabled("#salvar"), true, "botão travado pela regra visível");
  const direto = await r.evaluate(() => SolConta.salvarNova("TesteUm2027forte")); assert.equal(direto.ok, false); assert.match(direto.erro, /usuário/); assert.equal(direto.fim, undefined);
  assert.equal(auth.chamadas.filter((c) => c.metodo === "PUT").length, 0, "nada foi ao servidor");
  await r.fill("#s1", "RecuperadaForte2027"); await r.fill("#s2", "RecuperadaForte2027"); await r.click("#salvar"); await r.waitForTimeout(500);
  assert.match(await r.textContent("#txt"), /Senha alterada/); assert.ok(loginOk("teste.um@rflogistica.com.br", "RecuperadaForte2027"));
  const partes = await p.evaluate(() => [SolConta.regras("Renato2027forte", { usuario: "renato.couto" }), SolConta.regras("Couto-2027-forte", { usuario: "renato.couto" }), SolConta.regras("Bahia-Feira-2027", { usuario: "renato.couto" })]);
  assert.ok(partes[0].includes("não pode conter o seu usuário") && partes[1].includes("não pode conter o seu usuário"), "cada parte do usuário (renato, couto) conta");
  assert.deepEqual(partes[2], []); await ctx.close();
});
test("PS-19 S-2: 'encerrar nos outros aparelhos' vem MARCADO; marcado → função do banco (OAUTH-1) com a sessão da recuperação; desmarcado → não", async () => {
  auth.reset(); let { ctx, p } = await abrir("index.html"); let r = await linkPara(ctx, p);
  assert.equal(await r.isChecked("#outras"), true, "marcado por padrão");
  await r.fill("#s1", "RecuperadaForte2027"); await r.fill("#s2", "RecuperadaForte2027"); await r.click("#salvar"); await r.waitForTimeout(500);
  const lo = auth.chamadas.filter((c) => c.rota.startsWith("logout")); assert.deepEqual(lo.map((c) => c.rota), ["logout?scope=local"]);
  const rpc = auth.chamadas.filter((c) => c.rota.endsWith("rpc/sol_encerrar_outras_sessoes")); assert.equal(rpc.length, 1);
  assert.ok([...lo, ...rpc].every((c) => c.quem === "teste.um@rflogistica.com.br")); assert.match(await r.textContent("#txt"), /desconectados/); await ctx.close();
  auth.reset(); ({ ctx, p } = await abrir("index.html")); r = await linkPara(ctx, p); await r.uncheck("#outras");
  await r.fill("#s1", "RecuperadaForte2027"); await r.fill("#s2", "RecuperadaForte2027"); await r.click("#salvar"); await r.waitForTimeout(500);
  assert.deepEqual(auth.chamadas.filter((c) => c.rota.startsWith("logout")).map((c) => c.rota), ["logout?scope=local"]);
  assert.equal(auth.chamadas.filter((c) => c.rota.endsWith("rpc/sol_encerrar_outras_sessoes")).length, 0); await ctx.close();
});
test("PS-20 S-3: com 'encerrar as outras' a sessão anterior cai junto (função do banco, OAUTH-1); sem, cai sozinha (scope=local com o token antigo)", async () => {
  auth.reset(); const { ctx, p } = await abrir("index.html"); await entrar(p, "teste.um", "SenhaAntiga2026x");
  const antes = await p.evaluate(() => JSON.parse(sessionStorage.getItem("sol_sessao")).access_token);
  const r = await p.evaluate((t) => SolConta.trocarSenha({ email: "teste.um@rflogistica.com.br", atual: "SenhaAntiga2026x", nova: "NovaSenhaForte2027", encerrarOutras: true, tokenAtual: t }), antes);
  assert.equal(r.ok, true); assert.equal(r.anteriorEncerrada, true);
  assert.equal(auth.chamadas.filter((c) => c.rota.startsWith("logout")).length, 0, "nenhum logout: nem scope=others");
  const rpc = auth.chamadas.filter((c) => c.rota.endsWith("rpc/sol_encerrar_outras_sessoes")); assert.equal(rpc.length, 1); assert.notEqual(rpc[0].token, antes, "com a sessão NOVA, que encerra a antiga (navegador)");
  await ctx.close();
});
test("PS-21 S-4: verificador de recuperação não concluída vence em 1 h; login com senha também apaga", async () => {
  auth.reset(); const { ctx, p } = await abrir("index.html");
  await p.click("#lEsqueci"); await p.fill("#lEmail", "teste.um"); await p.click("#lEsqEnviar"); await p.waitForTimeout(600);
  const ks = () => p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("sol-recuperacao")).sort());
  const tem = async () => { const k = await ks(); return k.includes("sol-recuperacao-pedido-em") && k.some((x) => x.endsWith("code-verifier")); };
  assert.equal(await tem(), true, "verificador e hora do pedido gravados");
  assert.equal(await p.evaluate(() => SolConta.limparVencida(Date.now() + 30 * 60e3)), false, "30 min: continua"); assert.equal(await tem(), true);
  assert.equal(await p.evaluate(() => SolConta.limparVencida(Date.now() + 61 * 60e3)), true, "61 min: apaga"); assert.deepEqual(await ks(), []);
  await p.click("#lEsqEnviar"); await p.waitForTimeout(600); assert.equal(await tem(), true);
  await p.reload(); await p.waitForTimeout(300); assert.equal(await tem(), true, "recarregar dentro de 1 h não apaga");
  await entrar(p, "teste.um", "SenhaAntiga2026x"); assert.deepEqual(await ks(), [], "login com senha apaga o verificador");
  await p.evaluate(() => localStorage.setItem("sol-recuperacao-code-verifier", "x")); await p.reload(); await p.waitForTimeout(300); assert.deepEqual(await ks(), [], "verificador sem hora registrada é apagado ao carregar");
  await ctx.close();
});
test("PS-22 S-5: limite de 72 BYTES (UTF-8), não 72 caracteres", async () => {
  auth.reset(); const { ctx, p } = await abrir("index.html");
  const r = await p.evaluate(() => ({ asc72: SolConta.regras("a1".repeat(36)), asc73: SolConta.regras("a1".repeat(36) + "b"), acento: SolConta.regras("ção1".repeat(12)),
    bytesAcento: SolConta.bytes("ção1".repeat(12)), chars: "ção1".repeat(12).length }));
  assert.deepEqual(r.asc72.filter((f) => /72/.test(f)), []); assert.equal(r.asc73.filter((f) => /72/.test(f)).length, 1);
  assert.equal(r.chars, 48); assert.equal(r.bytesAcento, 72); assert.deepEqual(r.acento.filter((f) => /72/.test(f)), []);
  const r2 = await p.evaluate(() => SolConta.regras("çãõ1".repeat(13))); assert.equal(r2.filter((f) => /72 bytes/.test(f)).length, 1, "52 caracteres, 91 bytes → recusada");
  await ctx.close();
});

// ===================== correção 7789ef5: usuário ≠ e-mail (renato.couto → comercial@) =====================
const tokens = () => auth.chamadas.filter((c) => c.rota.startsWith("token?grant_type=password")).map((c) => c.corpo.email);
test("PS-23 login pelo usuário renato.couto vai ao e-mail REAL (comercial@), numa tentativa; perfil mostra usuário e e-mail separados", async () => {
  auth.reset(); const { ctx, p } = await abrir("index.html"); await entrar(p, "renato.couto", "RenatoReal2026z");
  assert.equal(await p.isVisible("#login"), false); assert.deepEqual(tokens(), ["comercial@rflogistica.com.br"]);
  assert.equal(await p.textContent("#avatar"), "RC", "iniciais pelo usuário, não pelo e-mail"); await p.click("#avatar"); assert.equal(await p.textContent("#pUsuario"), "renato.couto"); assert.equal(await p.textContent("#pEmail"), "comercial@rflogistica.com.br");
  await ctx.close();
  const h = await abrir("homologacao.html"); auth.chamadas = []; await entrar(h.p, "renato.couto", "RenatoReal2026z");
  assert.equal(await h.p.isVisible("#login"), false); assert.deepEqual(tokens(), ["comercial@rflogistica.com.br"]); await h.ctx.close();
});
test("PS-24 C7 sem transição: o e-mail fabricado NUNCA é tentado (nem se existir conta nele); 1 chamada ao /token por login", async () => {
  auth.reset(); auth.contas.set("renato.couto@rflogistica.com.br", { id: "intruso", senha: "Intrusa2027abcd", meta: { usuario: "renato.couto" } });
  const { ctx, p } = await abrir("index.html"); await entrar(p, "renato.couto", "Intrusa2027abcd");
  assert.equal(await p.isVisible("#login"), true, "a conta criada no e-mail fabricado não entra como renato.couto (T-1)");
  assert.deepEqual(tokens(), ["comercial@rflogistica.com.br"]); await ctx.close();
  auth.chamadas = []; const b = await abrir("index.html"); await entrar(b.p, "renato.couto", "errada1234567"); assert.match(await b.p.textContent("#lErro"), /Não entrou/);
  assert.equal(tokens().length, 1, "senha errada = 1 chamada (T-3)"); await b.ctx.close();
  auth.chamadas = []; const c = await abrir("index.html"); await entrar(c.p, "teste.um", "SenhaAntiga2026x"); assert.deepEqual(tokens(), ["teste.um@rflogistica.com.br"], "quem não está no mapa: uma tentativa só");
  await c.ctx.close();
  auth.chamadas = []; const d = await abrir("index.html"); await entrar(d.p, "teste.um", "errada1234567"); assert.deepEqual(tokens(), ["teste.um@rflogistica.com.br"], "senha errada de quem não está no mapa: sem 2ª tentativa"); await d.ctx.close();
});
test("PS-25 'Esqueci' com renato.couto manda o link para o e-mail REAL; a redefinição mostra a conta renato.couto e barra 'renato'/'couto'", async () => {
  auth.reset(); const { ctx, p } = await abrir("homologacao.html");
  await p.click("#lEsqueci"); await p.fill("#lEmail", "renato.couto"); await p.click("#lEsqEnviar"); await p.waitForTimeout(600);
  assert.equal(auth.correio.length, 1); assert.equal(auth.correio[0].para, "comercial@rflogistica.com.br");
  const r = await ctx.newPage(); await r.goto(auth.correio[0].link); await r.waitForTimeout(500);
  assert.match(await r.textContent("#txt"), /renato\.couto/);
  await r.fill("#s1", "Couto-2027-forte"); await r.fill("#s2", "Couto-2027-forte"); assert.equal(await r.isDisabled("#salvar"), true);
  await r.fill("#s1", "Bahia-Feira-2027"); await r.fill("#s2", "Bahia-Feira-2027"); await r.click("#salvar"); await r.waitForTimeout(500);
  assert.match(await r.textContent("#txt"), /Senha alterada[\s\S]*renato\.couto/); assert.ok(loginOk("comercial@rflogistica.com.br", "Bahia-Feira-2027"));
  const n = await abrir("index.html"); await entrar(n.p, "renato.couto", "Bahia-Feira-2027"); assert.equal(await n.p.isVisible("#login"), false); await n.ctx.close(); await ctx.close();
});
test("PS-26 alterar senha logado como renato.couto: reautentica no e-mail real e as regras usam o usuário", async () => {
  auth.reset(); const { ctx, p } = await abrir("index.html"); await entrar(p, "renato.couto", "RenatoReal2026z"); auth.chamadas = [];
  await p.click("#avatar"); await p.click("#pSenha"); await p.fill("#tsAtual", "RenatoReal2026z");
  await p.fill("#tsNova", "Renato-2027-forte"); await p.fill("#tsNova2", "Renato-2027-forte"); assert.equal(await p.isDisabled("#tsSalvar"), true, "contém 'renato'");
  await p.fill("#tsNova", "Bahia-Feira-2027"); await p.fill("#tsNova2", "Bahia-Feira-2027"); await p.click("#tsSalvar"); await p.waitForTimeout(400);
  assert.deepEqual(tokens(), ["comercial@rflogistica.com.br"]); assert.ok(loginOk("comercial@rflogistica.com.br", "Bahia-Feira-2027")); await ctx.close();
});
test("PS-27 o mapa usuário→e-mail do oauth-consent (Joana) é o MESMO do conta.js; a Joana (renato.couto+joana) não muda", () => {
  const ext = (f) => JSON.parse(readFileSync(join(RAIZ, f), "utf8").match(/USUARIOS = Object\.freeze\((\{[^)]*\})\)/)[1]);
  assert.deepEqual(ext("oauth-consent.html"), ext("conta.js")); assert.deepEqual(ext("conta.js"), { "renato.couto": "comercial@rflogistica.com.br" });
  const oc = readFileSync(join(RAIZ, "oauth-consent.html"), "utf8"); const emailDo = new Function(oc.match(/const USUARIOS = [^\n]*\nconst emailDo = [^\n]*/)[0] + "; return emailDo;")();
  assert.equal(emailDo("renato.couto+joana"), "renato.couto+joana@rflogistica.com.br"); assert.equal(emailDo("renato.couto"), "comercial@rflogistica.com.br");
});
test("PS-28 usuário nunca é deduzido do e-mail real: mapa reverso e metadados", async () => {
  auth.reset(); const { ctx, p } = await abrir("index.html");
  const r = await p.evaluate(() => [SolConta.usuarioDe("comercial@rflogistica.com.br", {}), SolConta.usuarioDe("comercial@rflogistica.com.br", { usuario: "renato.couto" }),
    SolConta.usuarioDe("teste.um@rflogistica.com.br"), SolConta.emailDo("Renato.Couto "), SolConta.emailDo("comercial@rflogistica.com.br"), SolConta.emailDo("renato.couto+joana")]);
  assert.deepEqual(r, ["renato.couto", "renato.couto", "teste.um", "comercial@rflogistica.com.br", "comercial@rflogistica.com.br", "renato.couto+joana@rflogistica.com.br"]); await ctx.close();
});
test("PS-29 C8: schema.sql semeia o operador no e-mail REAL; nenhuma tela ou semente usa o e-mail fabricado", () => {
  const sch = readFileSync(join(RAIZ, "supabase/schema.sql"), "utf8");
  assert.match(sch, /insert into public\.operadores \(email, nome\) values \('comercial@rflogistica\.com\.br', 'Renato'\)/);
  for (const f of ["supabase/schema.sql", "index.html", "homologacao.html", "conta.js", "oauth-consent.html", "redefinir.html"])
    assert.equal(/renato\.couto@rflogistica/.test(readFileSync(join(RAIZ, f), "utf8")), false, f);
});

// ---------- OAUTH-1 (21/12/2026): a conexão do ChatGPT (sessão OAuth) não pode cair por "encerrar as outras sessões" ----------
test("PS-30 OAUTH-1: nenhum caminho de senha chama o logout scope=others ou global (o que apagava a sessão OAuth do ChatGPT)", () => {
  const fonte = readFileSync(join(RAIZ, "conta.js"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  assert.doesNotMatch(fonte, /scope\s*[:=]\s*["']?(others|global)/, "conta.js sem scope others/global no código");
  assert.match(fonte, /rpc\/sol_encerrar_outras_sessoes/);
});
test("PS-31 OAUTH-1: se a função do banco falhar, nada é encerrado e não recai no logout scope=others; a troca da senha vale", async () => {
  auth.reset(); auth.rpcFalha = true; const { ctx, p } = await abrir("index.html"); await entrar(p, "teste.um", "SenhaAntiga2026x");
  const antes = await p.evaluate(() => JSON.parse(sessionStorage.getItem("sol_sessao")).access_token);
  const r = await p.evaluate((t) => SolConta.trocarSenha({ email: "teste.um@rflogistica.com.br", atual: "SenhaAntiga2026x", nova: "NovaSenhaForte2027", encerrarOutras: true, tokenAtual: t }), antes);
  assert.equal(r.ok, true); assert.equal(r.outrasEncerradas, false); assert.equal(auth.contas.get("teste.um@rflogistica.com.br").senha, "NovaSenhaForte2027");
  assert.equal(auth.chamadas.filter((c) => /^logout\?scope=(others|global)/.test(c.rota)).length, 0); await ctx.close();
});
