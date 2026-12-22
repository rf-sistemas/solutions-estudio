// D7 · histórico das mensagens da pessoa, caixa de mensagem (ocultar/mostrar, rascunho e anexos) e formatação das respostas da Joana (22/12/2026).
// SOL real deste ramo, login simulado e rota do D4 simulada em memória, no formato de estudio_joana._para_tela. Nada sai da máquina.
// Uso: node --test --test-concurrency=1 testes/joana-rapida/historico-caixa.test.mjs      (FOTOS=<pasta> grava os PNGs)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname } from "node:path";
const RAIZ = new URL("../../", import.meta.url).pathname;
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const { chromium } = await import(PW), CHROME = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const FOTOS = process.env.FOTOS || ""; if (FOTOS) mkdirSync(FOTOS, { recursive: true });
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
let srv, base, nav;
before(async () => {
  srv = createServer((q, r) => {
    const c0 = decodeURIComponent(new URL(q.url, "http://x").pathname), c = c0 === "/" ? "/index.html" : c0, f = join(RAIZ, c);
    if (c.includes("..") || !existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "Content-Type": T[extname(c)] || "application/octet-stream", "Cache-Control": "no-store" }); r.end(readFileSync(f));
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); base = `http://127.0.0.1:${srv.address().port}`;
  nav = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
});
after(async () => { await nav?.close(); srv?.close(); });

const TELAS = { "tablet-paisagem": { viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1.5 }, "tablet-retrato": { viewport: { width: 800, height: 1280 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1.5 }, "notebook-1366": { viewport: { width: 1366, height: 768 } } };
const SESSAO = { access_token: "h." + Buffer.from('{"sub":"u-1"}').toString("base64") + ".x", user: { id: "u-1", email: "renato.couto@teste.invalid", user_metadata: { usuario: "renato.couto", nome: "Renato Couto" } } };
const FORMATADA = "**Resultado (exemplo):**  \nNa tela “**Aprovações pendentes**”, a coluna *Situação* ficou em **“Aguardando”**.\n\n### O que pode causar\n- **Fluxo**: o item não muda.\n- Conta de 2 * 3 * 4 = 24 e o campo `^[a-z*]{3}$`.\n\n1) Conferir a regra da TST v12.\n2) Avisar.";
/** 4 protocolos, como no HML: o 1º continua depois de o 2º abrir; textos repetidos; anexo; resposta formatada */
function semente() {   // a mesma pergunta duas vezes no mesmo protocolo (caso do pacote Historico-Joana)
  const ev = [], t0 = Date.parse("2026-12-21T20:00:00Z"), p = (n) => "DEM-20261221-HIST000" + n; let seq = 10;
  const eu = (n, texto, tipo, anexos) => ev.push({ prot: p(n), seq: ++seq, tipo, autor: "solicitante", por: "Renato", texto, em: new Date(t0 + seq * 60e3).toISOString(), ...(anexos ? { anexos } : {}) });
  const ela = (n, texto) => ev.push({ prot: p(n), seq: ++seq, tipo: "resposta_joana", autor: "joana", por: "joana", texto, em: new Date(t0 + seq * 60e3).toISOString() });
  eu(1, "Pergunta 1 do Renato", "pedido"); ela(1, "Resposta 1"); eu(2, "Pergunta 2 do Renato", "pedido"); ela(2, "Resposta 2");
  eu(1, "Pergunta 3, de volta ao primeiro protocolo", "mensagem_solicitante"); ela(1, "Resposta 3");
  eu(3, "Joana, veja o print.", "pedido", [{ nome: "p1.png", tipo: "image/png", tamanho: 40766, sha256: "a".repeat(64), origem: "anexo" }]); ela(3, "Resposta 4");
  eu(3, "Joana, veja o print.", "mensagem_solicitante"); ela(3, "Resposta 5"); eu(5, "Qual é o erro desta tela?", "pedido"); ela(5, FORMATADA);
  return { ev, seq };
}
async function aparelho(tela = "tablet-paisagem", { vazio = false, atraso = 700 } = {}) {
  const c = await nav.newContext({ ...TELAS[tela], serviceWorkers: "block" }), s = semente();
  const d4 = { ev: vazio ? [] : s.ev, seq: s.seq, n: 0, atraso, postFalha: false, getFalha: false, espera: 0, posts: [], recebidos: 0, responder: (t) => "Resposta da Joana a: " + t };
  await c.route((u) => !u.href.startsWith(base), async (r) => {
    const q = r.request(), u = new URL(q.url()), post = q.method() === "POST"; if (!u.hostname.endsWith(".supabase.co")) return r.abort();
    if (u.pathname === "/functions/v1/estudio-joana/estudio/v1/anexos" && post) {
      if (d4.postFalha) return r.abort();
      const b = JSON.parse(q.postData()), by = Buffer.from(b.dados, "base64"); return r.fulfill({ status: 201, json: { anexo: { sha256: createHash("sha256").update(by).digest("hex"), nome: b.nome, tipo: b.tipo, tamanho: by.length } } });
    }
    const m = /^\/functions\/v1\/estudio-joana\/estudio\/v1\/pedidos(?:\/(DEM-[^/]+))?(\/\w+)?$/.exec(u.pathname);
    if (m && post) {
      d4.recebidos++; if (d4.espera) await new Promise((ok) => setTimeout(ok, d4.espera));
      if (d4.postFalha) return r.abort();
      const b = JSON.parse(q.postData()), prot = m[1] || "DEM-20261222-NOVA" + String(++d4.n).padStart(4, "0"); d4.posts.push({ prot, ...b });
      d4.ev.push({ prot, seq: ++d4.seq, tipo: m[1] ? "mensagem_solicitante" : "pedido", autor: "solicitante", por: "Renato", texto: b.texto, em: new Date().toISOString(), ...(b.anexos ? { anexos: b.anexos } : {}) });
      setTimeout(() => d4.ev.push({ prot, seq: ++d4.seq, tipo: "resposta_joana", autor: "joana", por: "joana", texto: d4.responder(b.texto), em: new Date().toISOString() }), d4.atraso);
      return r.fulfill({ status: 201, json: { protocolo: prot, situacao: "recebido" } });
    }
    if (m) {
      if (d4.getEspera) await new Promise((ok) => setTimeout(ok, d4.getEspera));
      if (d4.getFalha) return r.fulfill({ status: 503, json: {} });
      if (m[1]) return r.fulfill({ json: { situacao: "em_conversa", eventos: d4.ev.filter((e) => e.prot === m[1] && e.seq > Number(u.searchParams.get("desde") || 0)).map(({ prot, ...e }) => e) } });
      const lista = u.searchParams.get("projeto") === "outro" ? [] : [...new Set(d4.ev.map((e) => e.prot))];
      return r.fulfill({ json: { pedidos: lista.map((x) => ({ protocolo: x, projeto: "teste", criado_em: d4.ev.find((e) => e.prot === x).em })).reverse() } });
    }
    if (u.pathname.startsWith("/rest/v1/projetos")) return r.fulfill({ json: [{ id: "teste", nome: "Projeto de teste", codigo: "TST", sigla: "TS", cor: "#334155", ativo: true, ordem: 1 }, { id: "outro", nome: "Outro projeto", codigo: "OUT", sigla: "OU", cor: "#475569", ativo: true, ordem: 2 }] });
    return r.fulfill({ json: u.pathname.startsWith("/rest/") ? [] : u.pathname.endsWith("estudio-motor") ? { pedido: null, mensagens: [], versoes: [] } : {} });
  });
  await c.addInitScript((x) => { if (window.top === window && !sessionStorage.getItem("__t")) { sessionStorage.setItem("__t", "1"); sessionStorage.setItem("sol_sessao", x); localStorage.setItem("sol_projeto", '"teste"'); } }, JSON.stringify(SESSAO));
  return { c, d4 };
}
const pronta = async (p) => { await p.waitForFunction(() => E.projeto && E.projeto.id === "teste" && document.getElementById("btCaixa") && SolCanalJoana.decidir({ ia: "auto", projeto: "teste", token: "x" }), null, { timeout: 20000 }); };
async function aba(c) { const p = await c.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message)); await p.goto(base + "/index.html"); await pronta(p); return { p, erros }; }
/** o que se lê no fio: [quem, texto visível] */
const fio = (p) => p.evaluate(() => [...document.querySelectorAll("#fio > .m")].filter((x) => x.getBoundingClientRect().height > 0).map((x) => [x.classList.contains("c") ? x.querySelector(".q").innerText.trim() : "Joana", x.querySelector(".corpo").innerText.trim()]));
const quieto = async (p, n) => { await p.waitForFunction((n) => { const m = [...document.querySelectorAll("#fio > .m")].filter((x) => x.getBoundingClientRect().height > 0); return m.length === n && m.every((x) => { const c = x.querySelector(".corpo"); return !c.dataset.alvo || c.dataset.alvo === c.textContent; }); }, n, { timeout: 20000 }); await p.waitForTimeout(400); };
const projeto = (p, id) => p.evaluate((x) => document.querySelector(`#listaProj [data-p="${x}"]`).click(), id);
const foto = async (p, n) => { if (FOTOS) await p.screenshot({ path: join(FOTOS, n + ".png") }); };
const PNG = { name: "print-ficticio.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") };
const ORDEM = ["Pergunta 1 do Renato", "Resposta 1", "Pergunta 2 do Renato", "Resposta 2", "Pergunta 3, de volta ao primeiro protocolo", "Resposta 3", "Joana, veja o print.", "Resposta 4", "Joana, veja o print.", "Resposta 5", "Qual é o erro desta tela?"];

for (const tela of Object.keys(TELAS)) test(`H-01 ${tela}: ao abrir e ao recarregar, as mensagens do Renato voltam com o nome dele, na ordem e sem repetição`, async () => {
  const { c } = await aparelho(tela), { p, erros } = await aba(c);
  for (const vez of ["abrir", "recarregar", "reabrir o projeto"]) {
    if (vez === "recarregar") { await p.reload(); await pronta(p); } else if (vez !== "abrir") await projeto(p, "teste");
    await quieto(p, 12); const f = await fio(p);
    assert.equal(await p.locator("#fio .m.c [data-joana-id], #fio .m.c[data-joana-id]").count(), 0, "pergunta com marca de resposta: o painel de comunicação a contaria como resposta");
    assert.deepEqual(f.slice(0, 11).map((x) => x[1]), ORDEM, vez); assert.deepEqual(f.map((x) => x[0]), Array(6).fill(["Renato", "Joana"]).flat(), vez);
  }
  assert.equal(await p.locator("#fio .m.c .chip").innerText(), "p1.png");
  const m = await p.evaluate(() => { const x = document.getElementById("msgs"); return x.scrollHeight - x.scrollTop - x.clientHeight; }); assert.ok(m < 80, "não abriu no fim da conversa: " + m);
  await foto(p, "historico-" + tela);
  assert.deepEqual(erros, []); await c.close();
});

test("H-02 enviar (com texto igual a um antigo) não duplica; recarregar mostra a mesma conversa; '+ Nova' não traz a anterior", async () => {
  const { c, d4 } = await aparelho("notebook-1366"), { p, erros } = await aba(c); await quieto(p, 12);
  await p.fill("#txt", "Joana, veja o print."); await p.click("#btEnv"); await quieto(p, 14);
  await p.fill("#txt", "Qual é o erro desta tela?"); await p.click("#btEnv"); await quieto(p, 16);   // (o encaixe do D8 não reenvia o MESMO texto em menos de 10 min)
  const antes = (await fio(p)).map((x) => x[1]); assert.deepEqual(antes.slice(12), ["Joana, veja o print.", "Resposta da Joana a: Joana, veja o print.", "Qual é o erro desta tela?", "Resposta da Joana a: Qual é o erro desta tela?"]);
  await p.reload(); await pronta(p); await quieto(p, 16); assert.deepEqual((await fio(p)).map((x) => x[1]), antes);
  await p.click("#btNova"); await p.waitForTimeout(500); assert.equal((await fio(p)).length, 0);
  await p.fill("#txt", "Primeira da conversa nova"); await p.click("#btEnv"); await quieto(p, 2);
  assert.notEqual(d4.posts[2].prot, d4.posts[1].prot);
  assert.deepEqual(erros, []); await c.close();
});

test("H-03 mensagem enviada em outra aba aparece junto com a resposta; rota fora do ar avisa e 'Tentar de novo' recupera", async () => {
  const { c, d4 } = await aparelho("tablet-paisagem"), { p, erros } = await aba(c); await quieto(p, 12);
  d4.ev.push({ prot: "DEM-20261222-OUTRA001", seq: ++d4.seq, tipo: "pedido", autor: "solicitante", por: "Renato", texto: "Enviada pelo notebook", em: new Date().toISOString() }, { prot: "DEM-20261222-OUTRA001", seq: ++d4.seq, tipo: "resposta_joana", autor: "joana", por: "joana", texto: "Recebi do notebook", em: new Date().toISOString() });
  await p.evaluate(() => EstudioJoana.buscar()); await quieto(p, 14);
  assert.deepEqual((await fio(p)).slice(-2), [["Renato", "Enviada pelo notebook"], ["Joana", "Recebi do notebook"]]);
  d4.getFalha = true; await p.reload(); await p.waitForSelector(".ejh-falha", { timeout: 40000 }); d4.getFalha = false;
  await p.click(".ejh-falha button"); await p.waitForFunction(() => document.querySelectorAll("#fio > .m.c").length === 7); assert.equal(await p.locator(".ejh-falha").count(), 0);
  assert.deepEqual(erros, []); await c.close();
});

test("H-05 resposta tardia da rota: trocou de conta ou de projeto no meio, nada da outra conversa é desenhado", async () => {
  for (const troca of ["conta", "projeto"]) {
    const { c, d4 } = await aparelho("notebook-1366"), { p, erros } = await aba(c); await quieto(p, 12);
    d4.getEspera = 800; await p.evaluate(() => { EstudioConversa.desligar(); EstudioJoanaHistorico.limpar(); desenharMsgs([]); });
    if (troca === "conta") await p.evaluate(() => { sessao.user = { ...sessao.user, id: "u-2" }; }); else await projeto(p, "outro");
    await p.waitForTimeout(2600); assert.equal(await p.locator("#fio .m.c").count(), 0, troca); assert.deepEqual(erros, []); await c.close();
  }
});

test("X-05 com a caixa oculta: a mensagem guardada sem rede é reenviada sozinha, a caixa esvazia e a conversa mostra envio e resposta; o ditado ligado aparece na barra", async () => {
  const { c, d4 } = await aparelho("tablet-paisagem", { vazio: true }), { p, erros } = await aba(c);
  d4.postFalha = true; await p.fill("#txt", "guardada com a caixa oculta"); await p.click("#btEnv"); await p.waitForFunction(() => SolCanalJoana.pendentes("teste").length === 1 && !document.getElementById("btEnv").disabled);
  await p.tap("#btCaixa"); assert.match(await p.innerText("#btCaixa"), /rascunho guardado/); assert.match(await p.innerText("#aviso"), /Sem conexão agora/);
  d4.postFalha = false; await p.evaluate(() => dispatchEvent(new Event("online"))); await quieto(p, 2);
  assert.deepEqual((await fio(p)).map((x) => x[1]), ["guardada com a caixa oculta", "Resposta da Joana a: guardada com a caixa oculta"]); assert.equal(d4.posts.length, 1);
  await p.evaluate(() => document.getElementById("tMic").classList.add("grav")); assert.match(await p.innerText("#btCaixa"), /ditado ligado/); await p.evaluate(() => document.getElementById("tMic").classList.remove("grav"));
  assert.doesNotMatch(await p.innerText("#btCaixa"), /ditado|rascunho/);
  await p.tap("#btCaixa"); assert.equal(await p.inputValue("#txt"), ""); assert.deepEqual(erros, []); await c.close();
});

/* encontro do histórico e da caixa (D7) com as correções da consolidação do D1 (C-10, C-11 e item 5 da RC2) */
const visiveis = (p, n) => p.waitForFunction((n) => [...document.querySelectorAll("#fio > .m.joana")].filter((x) => x.getBoundingClientRect().height > 0).length === n, n, { timeout: 15000 });
const liberado = (p) => p.waitForFunction(() => !impedeNovaConversa(), null, { timeout: 15000 });
const anexar = async (p, nome = PNG.name) => { await p.setInputFiles("#fArquivo", { ...PNG, name: nome, buffer: Buffer.concat([PNG.buffer, Buffer.from(nome)]) }); await p.waitForFunction(() => E.pendentes.length === 1); };
const semRede = async (p, d4, envia) => {   // guarda sem rede e deixa o encaixe reenviar sozinho
  d4.postFalha = true; await envia(); await p.waitForFunction(() => SolCanalJoana.pendentes("teste").length === 1 && !document.getElementById("btEnv").disabled);
  d4.postFalha = false; await p.evaluate(() => dispatchEvent(new Event("online"))); await p.waitForFunction(() => !SolCanalJoana.pendentes("teste").length);
};

test("E-01 só imagem, sem texto (C-10): uma mensagem no fio, depois da resposta e ao recarregar", async () => {
  const { c, d4 } = await aparelho("tablet-paisagem", { vazio: true }), { p, erros } = await aba(c);
  await anexar(p); await p.click("#btEnv"); await visiveis(p, 1); await p.waitForTimeout(1500);
  assert.equal(d4.posts[0].texto, "Imagem enviada sem texto."); assert.deepEqual((await fio(p)).map((x) => x[0]), ["Renato", "Joana"]);
  await p.reload(); await pronta(p); await quieto(p, 2); assert.deepEqual((await fio(p)).map((x) => x[0]), ["Renato", "Joana"]);
  assert.deepEqual(erros, []); await c.close();
});

test("E-02 '+ Nova', 1ª mensagem sem rede e reenviada sozinha: a 2ª continua no mesmo protocolo", async () => {
  const { c, d4 } = await aparelho("tablet-paisagem", { vazio: true }), { p, erros } = await aba(c);
  await p.fill("#txt", "Conversa anterior aberta"); await p.click("#btEnv"); await quieto(p, 2); await liberado(p); await p.click("#btNova");
  await semRede(p, d4, async () => { await p.fill("#txt", "Primeira da conversa nova, sem rede"); await p.click("#btEnv"); }); await quieto(p, 2); await liberado(p);
  await p.fill("#txt", "Segunda da conversa nova"); await p.click("#btEnv"); await quieto(p, 4);
  assert.notEqual(d4.posts[1].prot, d4.posts[0].prot); assert.equal(d4.posts[2].prot, d4.posts[1].prot, "a conversa nova se dividiu em dois protocolos");
  assert.deepEqual(erros, []); await c.close();
});

for (const texto of ["Veja o print, por favor", ""]) test(`E-03 anexo ${texto ? "com" : "sem"} texto reenviado sozinho: sai da caixa e o nome do arquivo aparece na mensagem`, async () => {
  const { c, d4 } = await aparelho("tablet-paisagem", { vazio: true }), { p, erros } = await aba(c);
  await semRede(p, d4, async () => { await anexar(p, "sem-rede.png"); await p.fill("#txt", texto); await p.click("#btEnv"); }); await visiveis(p, 1); await p.waitForTimeout(1500);
  const f = await fio(p); assert.equal(f.length, 2); assert.match(f[0][1], /sem-rede\.png/); assert.equal(d4.posts.length, 1);
  assert.equal(await p.evaluate(() => E.pendentes.length), 0, "o anexo já enviado ficou na caixa e iria de novo na próxima mensagem"); assert.equal(await p.inputValue("#txt"), "");
  assert.deepEqual(erros, []); await c.close();
});

test("H-04 quem está lendo mais acima não é puxado quando o histórico chega", async () => {
  const { c, d4 } = await aparelho("notebook-1366"), { p } = await aba(c); await quieto(p, 12);
  await p.mouse.move(600, 400); await p.mouse.wheel(0, -5000); await p.waitForTimeout(400);
  const y = () => p.evaluate(() => [...document.querySelectorAll("#fio > .m")].find((x) => /^Resposta 2/.test(x.querySelector(".corpo").textContent)).getBoundingClientRect().top); const a = await y();
  d4.ev.push({ prot: "DEM-20261222-OUTRA001", seq: ++d4.seq, tipo: "pedido", autor: "solicitante", por: "Renato", texto: "Nova de outra aba", em: new Date().toISOString() }, { prot: "DEM-20261222-OUTRA001", seq: ++d4.seq, tipo: "resposta_joana", autor: "joana", por: "joana", texto: "Ok", em: new Date().toISOString() });
  await p.evaluate(() => EstudioConversa.acompanhar("DEM-20261222-OUTRA001")); await quieto(p, 14);
  assert.ok(Math.abs((await y()) - a) < 3, `pulou ${await y()} × ${a}`); await c.close();
});

for (const tela of Object.keys(TELAS)) test(`X-01 ${tela}: ocultar dá mais espaço à conversa; mostrar traz a caixa com o mesmo texto e o mesmo anexo; vale depois de recarregar`, async () => {
  const { c, d4 } = await aparelho(tela), { p, erros } = await aba(c); await quieto(p, 12); const toque = tela !== "notebook-1366", tocar = (s) => (toque ? p.tap(s) : p.click(s));
  await p.fill("#txt", "rascunho que não pode sumir"); await p.setInputFiles("#fArquivo", PNG); await p.waitForFunction(() => E.pendentes.length === 1);
  await foto(p, "caixa-visivel-" + tela);
  const alt = () => p.evaluate(() => document.getElementById("msgs").clientHeight), antes = await alt();
  await tocar("#btCaixa"); assert.equal(await p.isVisible("#txt"), false); assert.ok((await alt()) > antes + 60, "a conversa não cresceu");
  assert.match(await p.innerText("#btCaixa"), /Mostrar caixa de mensagem\s*rascunho guardado · 1 anexo/); assert.equal(await p.getAttribute("#btCaixa", "aria-expanded"), "false");
  if (toque) assert.ok((await p.locator("#btCaixa").boundingBox()).height >= 44);
  await foto(p, "caixa-oculta-" + tela);
  await tocar("#btCaixa"); assert.equal(await p.inputValue("#txt"), "rascunho que não pode sumir"); assert.equal(await p.innerText("#pend .chip span"), "print-ficticio.png");
  await tocar("#btCaixa"); await p.reload(); await pronta(p); assert.equal(await p.isVisible("#txt"), false, "a escolha não ficou guardada");
  assert.match(await p.innerText("#aviso"), /Anexe de novo: print-ficticio\.png/);
  await tocar("#btCaixa"); assert.equal(await p.inputValue("#txt"), "rascunho que não pode sumir");
  await p.setInputFiles("#fArquivo", PNG); await tocar("#btEnv"); await quieto(p, 14); assert.equal(d4.posts[0].anexos.length, 1); assert.equal(await p.inputValue("#txt"), "");
  await p.reload(); await pronta(p); assert.equal(await p.inputValue("#txt"), "", "o rascunho enviado voltou");
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "rolagem lateral");
  assert.deepEqual(erros, []); await c.close();
});

test("X-02 cada projeto guarda o seu rascunho e o seu anexo; outra tela não apaga; envio concluído em outra tela não volta nem apaga o rascunho do outro projeto", async () => {
  const { c, d4 } = await aparelho("tablet-paisagem"), { p, erros } = await aba(c); await quieto(p, 12);
  await p.fill("#txt", "rascunho do teste"); await p.setInputFiles("#fArquivo", PNG); await p.waitForFunction(() => E.pendentes.length === 1);
  await projeto(p, "outro"); await p.waitForFunction(() => E.projeto.id === "outro"); assert.deepEqual([await p.inputValue("#txt"), await p.evaluate(() => E.pendentes.length)], ["", 0]);
  await p.fill("#txt", "rascunho do outro"); await p.click('#menuGestao [data-v]'); await projeto(p, "teste"); await p.waitForFunction(() => E.projeto.id === "teste");
  assert.deepEqual([await p.inputValue("#txt"), await p.evaluate(() => E.pendentes.map((x) => x.f.name))], ["rascunho do teste", ["print-ficticio.png"]]);
  d4.espera = 1200; await p.click("#btEnv"); await p.waitForTimeout(400); await projeto(p, "outro"); await p.waitForFunction(() => E.projeto.id === "outro"); await p.waitForTimeout(2000);
  assert.equal(d4.posts.length, 1); assert.equal(await p.inputValue("#txt"), "rascunho do outro"); assert.equal(await p.locator("#fio .registro-joana").count(), 0);
  await projeto(p, "teste"); await p.waitForFunction(() => E.projeto.id === "teste"); assert.deepEqual([await p.inputValue("#txt"), await p.evaluate(() => E.pendentes.length)], ["", 0]);
  await quieto(p, 14); assert.deepEqual((await fio(p)).slice(-2).map((x) => x[1]), ["rascunho do teste", "Resposta da Joana a: rascunho do teste"]);
  assert.deepEqual(erros, []); await c.close();
});

test("X-03 falha no envio mantém texto e anexo; o que se escreve durante o envio não é apagado; Sair apaga o rascunho", async () => {
  const { c, d4 } = await aparelho("notebook-1366", { vazio: true }), { p, erros } = await aba(c);
  d4.postFalha = true; await p.fill("#txt", "mensagem sem rede agora"); await p.setInputFiles("#fArquivo", PNG); await p.waitForFunction(() => E.pendentes.length === 1); await p.click("#btEnv");
  await p.waitForFunction(() => SolCanalJoana.pendentes("teste").length === 1 && !document.getElementById("btEnv").disabled); assert.deepEqual([await p.inputValue("#txt"), await p.evaluate(() => E.pendentes.length)], ["mensagem sem rede agora", 1]);
  d4.postFalha = false; d4.espera = 1000; await p.click("#btEnv"); await p.waitForTimeout(300); await p.fill("#txt", "já escrevendo a próxima"); await quieto(p, 2);
  assert.deepEqual([await p.inputValue("#txt"), await p.evaluate(() => E.pendentes.length), d4.posts.length], ["já escrevendo a próxima", 0, 1]);
  await p.evaluate(() => sair()); await p.waitForTimeout(800); assert.deepEqual(await p.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith("sol_caixa_v1:"))), []);
  assert.deepEqual(erros, []); await c.close();
});

test("X-04 sessão vencida: o texto volta para a mesma pessoa; outra pessoa não vê e ele é apagado", async () => {
  for (const mesma of [true, false]) {
    const { c } = await aparelho("notebook-1366", { vazio: true }), { p } = await aba(c); await p.fill("#txt", "texto de quem estava escrevendo");
    await Promise.all([p.waitForEvent("load"), p.evaluate(() => { sair("Sessão vencida."); sair("Sessão vencida."); })]); await p.waitForSelector("#login", { state: "visible" });
    await p.evaluate(([s, m]) => { if (!m) { s.user.id = "u-2"; s.user.email = "outra@teste.invalid"; s.user.user_metadata = { usuario: "outra.pessoa" }; } sessionStorage.setItem("sol_sessao", JSON.stringify(s)); }, [SESSAO, mesma]);
    await p.reload(); await p.waitForSelector("#btCaixa"); await p.waitForTimeout(500);
    assert.equal(await p.inputValue("#txt"), mesma ? "texto de quem estava escrevendo" : ""); assert.equal(await p.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith("sol_caixa_v1:")).length), mesma ? 1 : 0); await c.close();
  }
});

test("F-01 asteriscos: negrito, itálico, lista, título e código formatados; contas e o texto registrado ficam intactos; Copiar sai limpo", async () => {
  const { c } = await aparelho("notebook-1366"), { p, erros } = await aba(c); await quieto(p, 12);
  const r = await p.evaluate(() => { const b = [...document.querySelectorAll("#fio .m.joana")].pop(), k = b.querySelector(".corpo"), l = (s) => [...k.querySelectorAll(s)].map((x) => x.innerText); return { bruto: k.textContent, visto: k.innerText, forte: l("strong"), em: l("em"), cod: l("code"), itens: l(".ef-item").length, tit: l(".ef-titulo"), tag: l(".tag"), limpo: EstudioFormatacao.limpo(k.textContent) }; });
  assert.equal(r.bruto, FORMATADA, "o texto registrado mudou"); assert.doesNotMatch(r.visto, /\*\*|###|`/); assert.match(r.visto, /2 \* 3 \* 4 = 24/);
  assert.deepEqual([r.forte, r.em, r.cod, r.itens, r.tit, r.tag], [["Resultado (exemplo):", "Aprovações pendentes", "“Aguardando”", "Fluxo"], ["Situação"], ["^[a-z*]{3}$"], 2, ["O que pode causar"], ["TST v12"]]);
  assert.match(r.limpo, /\n- Fluxo: o item não muda\.\n- Conta de 2 \* 3 \* 4/); assert.doesNotMatch(r.limpo, /\*\*|###/);
  // nada vira HTML; textos sem par e sinais comuns continuam como foram escritos
  const x = await p.evaluate(() => ["<img src=x onerror=alert(1)> **a<b>**", "a * b", "5*3*2", "** solto", "**sem fim", "/^\\[a-z\\3]-\\[0-9]{24}$/", "", "***", "nome_com_traço *", "**a** e **b*c** fim"].map((t) => { const d = document.createElement("div"); d.append(EstudioFormatacao.montar(t, false)); const y = [d.textContent === t, d.querySelectorAll("img,b").length]; d.querySelectorAll(".ef-sinal").forEach((s) => s.remove()); return [...y, d.textContent]; }));
  assert.ok(x.every((y) => y[0] && y[1] === 0), JSON.stringify(x)); assert.deepEqual(x.map((y) => y[2]).slice(1), ["a * b", "5*3*2", "** solto", "**sem fim", "/^\\[a-z\\3]-\\[0-9]{24}$/", "", "***", "nome_com_traço *", "a e b*c fim"]);
  assert.deepEqual(erros, []); await c.close();
});

test("F-02 durante a resposta progressiva o ** não pisca na tela e a medição do D7 continua fechando", async () => {
  const { c, d4 } = await aparelho("tablet-paisagem", { vazio: true }), { p, erros } = await aba(c); d4.responder = () => FORMATADA;
  await p.evaluate(() => { window.vistos = []; const laco = () => { const k = [...document.querySelectorAll("#fio .m.joana .corpo")].pop(); if (k) vistos.push(k.innerText); requestAnimationFrame(laco); }; laco(); });
  await p.fill("#txt", "Responda com formatação, por favor"); await p.click("#btEnv"); await quieto(p, 2);
  const v = await p.evaluate(() => [...new Set(vistos)]); assert.ok(v.length > 5, "não foi progressiva: " + v.length); assert.deepEqual(v.filter((t) => /\*\*|\*$/.test(t)), []);
  await p.waitForFunction(() => EstudioJoanaRapida.medidas().length === 1, null, { timeout: 5000 });
  assert.deepEqual(erros, []); await c.close();
});
