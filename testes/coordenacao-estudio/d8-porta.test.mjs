// D8 · a PORTA de verdade (porta-coordenacao.js), sem nada injetado na página: o Estúdio é servido no endereço oficial, DENTRO do navegador de teste, com data-ligado="1";
// as chamadas saem por fetch para o host do HML e são atendidas aqui pela rota, pelo SQL e pela conferência de passkey REAIS do D4 @7935869.
// A digital é a do autenticador virtual do Chrome (navigator.credentials.get de verdade), com a chave FICTÍCIA de teste do D4. Nada sai da máquina.
import { test, before, after } from "node:test"; import assert from "node:assert/strict"; import { createHash, createPrivateKey, createPublicKey, createECDH } from "node:crypto"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path"; import { ligar, desligar, navegador, TELAS, SESSAO, TIPOS } from "./estudio.mjs";
const { novo, item, CHAVE_TESTE } = await import(process.env.D4_WT + "/coordenacao-d4/testes/lab.mjs");
const RAIZ = new URL("../../", import.meta.url).pathname, SITE = "https://rf-sistemas.github.io", FN = "/functions/v1";
// a mesma chave determinística de joana-estudio-d4/testes/apoio/assinar.mjs, conferida abaixo contra a pública dele
const d = createHash("sha256").update("D4 · Demanda 20 · passkey FICTÍCIA de laboratório (sem valor real)").digest(), e = createECDH("prime256v1"); e.setPrivateKey(d); const pub = e.getPublicKey(), u = (b) => Buffer.from(b).toString("base64url");
const privada = createPrivateKey({ key: { kty: "EC", crv: "P-256", x: u(pub.subarray(1, 33)), y: u(pub.subarray(33)), d: u(d) }, format: "jwk" });
// o rótulo da credencial de teste do D4 não é base64url canônico: o navegador devolve a forma canônica. Só o rótulo é trocado, dos dois lados; a assinatura não o cobre
const CRED = u(Buffer.from(CHAVE_TESTE.credencial, "base64url"));
before(ligar); after(desligar);
async function cena({ ligado = "1", usuario = "renato.couto", fixada = true, digital = true, privadaDe = privada, x } = {}) {
  const l = await novo(), conv = await l.pedir("Joana, deixe o botão Consultar azul."); await l.responde(conv.prot, "A proposta está logo abaixo."); const pr = await l.propor(conv, [item(6)], x); assert.equal(pr.status, 201);
  const c = await navegador().newContext({ ...TELAS["galaxy-paisagem"], serviceWorkers: "block" }), rede = [], s = { cair: null, status: null };
  await c.route(() => true, async (r) => {
    const q = r.request(), x = new URL(q.url());
    if (x.origin === SITE) { const rel = decodeURIComponent(x.pathname).replace("/solutions-estudio/", ""), f = join(RAIZ, rel); if (rel.includes("..") || !existsSync(f) || !extname(f)) return r.fulfill({ status: 404, body: "" });
      let b = readFileSync(f); if (rel === "index.html") { const h = b.toString(), n = h.replace(/(porta-coordenacao\.js" data-ligado=)"0"/, `$1"${ligado}"`); if (ligado === "1") assert.notEqual(n, h, "a porta tem de estar desligada no index.html"); b = n; }
      return r.fulfill({ status: 200, contentType: TIPOS[extname(f)] || "application/octet-stream", body: b }); }
    if (!x.hostname.endsWith(".supabase.co")) return r.abort();
    const coord = /\/ordens(\/|$)|\/custodia\/|\/maestro\//.test(x.pathname); if (coord) rede.push({ m: q.method(), p: x.pathname, corpo: q.postData(), aut: q.headers().authorization });
    if (x.pathname === FN + "/pts-hml/pts/v1/custodia/situacao") return r.fulfill({ json: { fixada: fixada ? { impressao: "x", credencial: CRED, humano: "renato.couto" } : null, falha: "" } });
    const m = /^\/functions\/v1\/estudio-joana(\/estudio\/v1\/pedidos.*)$/.exec(x.pathname);
    if (m) { if (m[1] === "/estudio/v1/pedidos" && q.method() === "GET") return r.fulfill({ json: { pedidos: x.searchParams.get("projeto") === "teste" ? [{ protocolo: conv.prot, projeto: "teste", criado_em: new Date().toISOString() }] : [] } });
      const corpo = q.postData() ? JSON.parse(q.postData()) : undefined; if (corpo?.assinatura?.credencial === CRED) corpo.assinatura.credencial = CHAVE_TESTE.credencial;
      if (s.status && q.method() === "POST") { const st = s.status; s.status = null; return r.fulfill({ status: st, json: { erro: "teste" } }); }
      const { status, ...b } = await l.http(q.method(), m[1].replace("/estudio/v1/pedidos", "") + x.search, corpo); if (s.cair && q.method() === "POST") { s.cair = null; return r.abort(); } return r.fulfill({ status, json: b }); }
    if (x.pathname.startsWith("/rest/v1/projetos")) return r.fulfill({ json: [{ id: "teste", nome: "Projeto de teste", codigo: "TST", sigla: "TS", cor: "#334155", ativo: true, ordem: 0 }] });
    return r.fulfill({ json: x.pathname.startsWith("/rest/") ? [] : x.pathname.endsWith("estudio-motor") ? { pedido: null, mensagens: [], versoes: [] } : {} }); });
  const ses = structuredClone(SESSAO); ses.user.user_metadata.usuario = usuario; await c.addInitScript((x) => { if (!sessionStorage.getItem("__t")) { sessionStorage.setItem("__t", "1"); sessionStorage.setItem("sol_sessao", x); localStorage.setItem("sol_projeto", '"teste"'); } }, JSON.stringify(ses));
  const p = await c.newPage(), erros = []; p.on("pageerror", (x) => erros.push(x.message)); const cdp = await c.newCDPSession(p); await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasUserVerification: true, isUserVerified: digital, hasResidentKey: true, automaticPresenceSimulation: true } });
  await cdp.send("WebAuthn.addCredential", { authenticatorId, credential: { credentialId: Buffer.from(CRED, "base64url").toString("base64"), isResidentCredential: false, rpId: "rf-sistemas.github.io", privateKey: privadaDe.export({ type: "pkcs8", format: "der" }).toString("base64"), signCount: 1 } });
  await p.goto(SITE + "/solutions-estudio/index.html"); await p.waitForFunction(() => E.projeto?.id === "teste", null, { timeout: 20000 });
  return { l, conv, prp: pr.proposta, p, s, rede, card: p.locator(".co-cartao"), f: p.locator("#coFolha"), ok: p.locator("#coFolha .co-pe .bt").first(), sup: () => l.http("GET", `/${conv.prot}/ordens`).then((v) => v.propostas[0]), fim: async () => { assert.deepEqual(erros, []); await c.close(); await l.rot.fechar(); } };
}
test("D-00 a chave do autenticador é a de teste do D4, não a do Renato", () => { assert.equal(u(createPublicKey(privada).export({ type: "spki", format: "der" })), CHAVE_TESTE.spki); });
test("D-01 ciclo inteiro pela porta: assinar com a passkey do navegador, a rota e o BANCO do D4 aceitam, o coordenador liga a tarefa; suspender; assinar de novo com o ato 3", async () => {
  const z = await cena(); await z.card.locator('[data-co="autorizar"]').click(); await z.ok.click(); await z.f.waitFor({ state: "hidden" }); assert.equal((await z.sup()).estado, "autorizada");
  const r = await z.l.rodar(); assert.equal(r.ligadas.length, 1, JSON.stringify(r.recusas)); const posts = z.rede.filter((x) => x.m === "POST"); assert.equal(posts.length, 1); assert.ok(z.rede.every((x) => /^Bearer h\./.test(x.aut)));
  await z.p.locator('#coFaixa [data-co="suspender"]').click(); await z.f.locator("textarea").fill("Parar para rever"); await z.ok.click(); await z.f.getByText("Proposta suspensa").waitFor(); await z.f.getByText("Entendi").click(); assert.equal((await z.sup()).estado, "suspensa"); assert.equal((await z.l.rodar()).emitidas.length, 0);
  await z.card.locator('[data-co="autorizar"]').click(); assert.match(await z.f.locator(".co-pe").innerText(), /Ato nº 3/); await z.ok.click(); await z.f.waitFor({ state: "hidden" }); assert.deepEqual((await z.sup()).atos.map((a) => a.tipo), ["autorizar", "suspender", "autorizar"]); assert.equal(z.rede.filter((x) => x.p.endsWith("custodia/situacao")).length, 1, "a passkey é procurada uma vez"); await z.fim(); });
test("D-02 desligada (como está no index.html): sem porta, sem cartão, sem faixa e nenhuma chamada da coordenação", async () => {
  const z = await cena({ ligado: "0" }); await z.p.waitForTimeout(2500); assert.equal(await z.p.evaluate(() => "COORDENACAO_PORTA" in window), false); assert.equal(await z.p.locator(".co-cartao, #coFaixa").count(), 0); assert.deepEqual(z.rede, []); await z.fim(); });
test("D-03 outra pessoa não vê a coordenação; digital recusada e passkey não cadastrada não registram nada e dizem o motivo", async () => {
  let z = await cena({ usuario: "outra.pessoa" }); await z.p.waitForTimeout(1500); assert.equal(await z.p.evaluate(() => COORDENACAO_PORTA.podeDecidir), false); assert.equal(await z.p.locator("[data-co]").count(), 0); await z.fim();
  z = await cena({ fixada: false }); await z.card.locator('[data-co="autorizar"]').click(); await z.ok.click(); await z.f.getByText("cadastre e fixe a sua passkey no Painel de homologação").waitFor(); assert.equal(z.rede.filter((x) => x.m === "POST").length, 0); await z.fim();
  z = await cena({ digital: false }); await z.card.locator('[data-co="autorizar"]').click(); await z.ok.click(); await z.f.getByText("Assinatura cancelada ou tempo esgotado").waitFor({ timeout: 70000 }); assert.equal((await z.sup()).estado, "proposta"); await z.fim(); });
test("D-04 a resposta se perde depois de o servidor registrar: tentar de novo não pede outra digital nem registra duas vezes; 503 e 401 não mudam nada", async () => {
  const z = await cena(); await z.card.locator('[data-co="autorizar"]').click(); z.s.status = 503; await z.ok.click(); await z.f.getByText("Não foi registrado. Nada mudou.").waitFor(); z.s.status = 401; await z.ok.click(); await z.f.getByText("Entre de novo no Estúdio.").waitFor(); assert.equal((await z.sup()).estado, "proposta");
  z.s.cair = true; await z.ok.click(); await z.f.getByText("Sem resposta").waitFor(); const n = z.rede.filter((x) => x.m === "POST").length; await z.ok.click(); await z.f.waitFor({ state: "hidden" }); const b = z.rede.filter((x) => x.m === "POST"); assert.equal(b.length, n + 1); assert.equal(b.at(-1).corpo, b.at(-2).corpo, "mesmo corpo, mesma assinatura"); assert.equal((await z.sup()).atos.length, 1); await z.fim(); });
test("D-05 a porta só fala com as rotas da coordenação", async () => {
  const z = await cena(); const r = await z.p.evaluate(async () => { const o = []; for (const [v, m, c] of [["estudio", "POST", "/estudio/v1/pedidos"], ["estudio", "GET", "/estudio/v1/pedidos/DEM-20261223-ABCDEFGH/ordens/../../x"], ["central", "POST", "/pts/v1/painel/ordens"], ["central", "POST", "/pts/v1/painel/central/janela"], ["central", "POST", "/pts/v1/maestro/decisoes"]]) o.push(await COORDENACAO_PORTA[v](m, c, {}).then(() => "passou", (e) => e.message)); return o; });
  assert.deepEqual([...new Set(r)], ["rota fora da porta da coordenação"]); await z.fim(); });
test("D-06 complemento pela porta: o teto acaba, a passkey do navegador assina o ato 2, o BANCO do D4 aceita e o trabalho volta a andar", async () => {
  const z = await cena({ x: { teto_ordens: 2 } }), anda = async () => { await z.l.passar(15); await z.l.rodar(); }, reler = () => z.p.evaluate(() => EstudioCoordenacao.atualizar()); await z.card.locator('[data-co="autorizar"]').click(); await z.ok.click(); await z.f.waitFor({ state: "hidden" });
  await z.l.rodar(); await z.l.janela(z.prp); await z.l.rodar(); await z.l.entrega(); await anda(); await z.l.parecer("CORRIGIR"); await anda(); await reler();
  await z.card.locator('[data-co="complementar"]').click(); assert.match(await z.f.locator(".co-pe").innerText(), /Ato nº 2/); await z.f.locator('[name="ordens"]').fill("3"); await z.p.waitForFunction(() => /mais 3 ordens/.test(document.querySelector("#coResumo").textContent)); await z.ok.click(); await z.f.waitFor({ state: "hidden" });
  const b = z.rede.filter((r) => r.m === "POST").at(-1); assert.match(b.p, /\/ordens\/complementar$/); assert.match(JSON.parse(b.corpo).corpo, /mais_ordens=3 .* ato=2 em=/); const v = await z.sup(); assert.deepEqual([v.teto_ordens, ...v.atos.map((a) => a.tipo)], [5, "autorizar", "complementar"]);
  await anda(); await reler(); assert.match(await z.card.innerText(), /3 de 5[^]*Correção 1 · D6/); await z.fim(); });
