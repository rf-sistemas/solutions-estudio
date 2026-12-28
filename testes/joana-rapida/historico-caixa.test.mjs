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
  const d4 = { ev: vazio ? [] : s.ev, seq: s.seq, n: 0, atraso, postFalha: false, getFalha: false, espera: 0, posts: [], recebidos: 0, recusa: 0, perde: false, perdidos: [], repetidos: 0, motor: null, responder: (t) => "Resposta da Joana a: " + t };
  await c.route((u) => !u.href.startsWith(base), async (r) => {
    const q = r.request(), u = new URL(q.url()), post = q.method() === "POST"; if (!u.hostname.endsWith(".supabase.co")) return r.abort();
    if (u.pathname === "/functions/v1/estudio-joana/estudio/v1/anexos" && post) {
      if (d4.postFalha) return r.abort();
      const b = JSON.parse(q.postData()), by = Buffer.from(b.dados, "base64"); return r.fulfill({ status: 201, json: { anexo: { sha256: createHash("sha256").update(by).digest("hex"), nome: b.nome, tipo: b.tipo, tamanho: by.length } } });
    }
    const m = /^\/functions\/v1\/estudio-joana\/estudio\/v1\/pedidos(?:\/(DEM-[^/]+))?(\/\w+)?$/.exec(u.pathname);
    if (m && post) {
      d4.recebidos++; if (d4.espera) await new Promise((ok) => setTimeout(ok, d4.espera));
      if (d4.postFalha) return r.abort(); if (d4.recusa) return r.fulfill({ status: d4.recusa, json: { erro: "recusado no teste" } });
      const b = JSON.parse(q.postData()), feito = d4.perdidos.find((x) => x.texto === b.texto); if (feito) { d4.repetidos++; return r.fulfill({ status: 200, json: { protocolo: feito.prot, situacao: "recebido" } }); }
      const prot = m[1] || "DEM-20261222-NOVA" + String(++d4.n).padStart(4, "0"); d4.posts.push({ prot, ...b });
      d4.ev.push({ prot, seq: ++d4.seq, tipo: m[1] ? "mensagem_solicitante" : "pedido", autor: "solicitante", por: "Renato", texto: b.texto, em: new Date().toISOString(), ...(b.anexos ? { anexos: b.anexos } : {}) });
      setTimeout(() => d4.ev.push({ prot, seq: ++d4.seq, tipo: "resposta_joana", autor: "joana", por: "joana", texto: d4.responder(b.texto), em: new Date().toISOString() }), d4.atraso);
      if (d4.perde) { d4.perde = false; d4.perdidos.push({ prot, texto: b.texto }); return r.abort(); }   // o servidor gravou, a resposta se perdeu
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
    if (d4.motor && u.pathname.endsWith("estudio-motor")) return r.fulfill({ json: await d4.motor(JSON.parse(q.postData())) });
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
  await p.fill("#txt", "Qual é o erro desta tela?"); await p.click("#btEnv"); await quieto(p, 16);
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
  await p.tap("#btCaixa"); assert.doesNotMatch(await p.innerText("#btCaixa"), /rascunho/); assert.equal(await p.locator("#fio > [data-entrega=pendente]").count(), 1); assert.match(await p.innerText("#aviso"), /Sem conexão agora/);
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
  const f = await fio(p); assert.equal(f.length, 2); assert.match(await p.innerText("#fio > .m.c"), /sem-rede\.png/); assert.equal(d4.posts.length, 1);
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

test("X-03 falha no envio guarda texto e anexo na conversa; o que se escreve durante o envio não é apagado; Sair apaga o rascunho", async () => {
  const { c, d4 } = await aparelho("notebook-1366", { vazio: true }), { p, erros } = await aba(c);
  d4.postFalha = true; await p.fill("#txt", "mensagem sem rede agora"); await p.setInputFiles("#fArquivo", PNG); await p.waitForFunction(() => E.pendentes.length === 1); await p.click("#btEnv");
  await p.waitForFunction(() => SolCanalJoana.pendentes("teste").length === 1 && !document.getElementById("btEnv").disabled); assert.deepEqual([await p.inputValue("#txt"), await p.evaluate(() => E.pendentes.length)], ["", 0]); assert.match(await p.innerText("#fio > [data-entrega=pendente]"), /mensagem sem rede agora[\s\S]*print-ficticio\.png/);
  d4.postFalha = false; d4.espera = 1000; await p.click("#fio [data-ee=agora]"); await p.waitForTimeout(300); await p.fill("#txt", "já escrevendo a próxima"); await quieto(p, 2);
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

/* mensagens pendentes, entregues e não enviadas (estudio-envios.js; I-1, I-2, I-3 e T-12 do parecer do D5 701b154, R-2 do D8) */
const estados = (p) => p.evaluate(() => [...document.querySelectorAll("#fio > .m.c")].filter((x) => x.getClientRects().length).map((x) => [x.querySelector(".corpo").textContent.split("\n")[0], x.dataset.entrega || ""]));
const espera = (p, texto, estado) => p.waitForFunction(([t, e]) => [...document.querySelectorAll("#fio > .m.c")].some((x) => x.querySelector(".corpo").textContent.startsWith(t) && x.dataset.entrega === e), [texto, estado], { timeout: 15000 });
const livre = (p) => p.waitForFunction(() => !document.getElementById("btEnv").disabled, null, { timeout: 15000 });
const manda = async (p, t) => { await p.fill("#txt", t); await p.click("#btEnv"); await livre(p); };
const volta = (p) => p.evaluate(() => dispatchEvent(new Event("online")));

test("V-01 I-1: recusada no reenvio fica na conversa como 'Não enviada', com o motivo; sobrevive a recarregar e 'Enviar de novo' entrega uma vez, sem mexer no que já se escreveu", async () => {
  const { c, d4 } = await aparelho("tablet-paisagem", { vazio: true }), { p, erros } = await aba(c); await manda(p, "Mensagem de abertura"); await espera(p, "Mensagem de abertura", "entregue");
  d4.postFalha = true; await manda(p, "Pendente que será recusada"); await espera(p, "Pendente que será recusada", "pendente"); await p.fill("#txt", "rascunho seguinte"); await foto(p, "estado-pendente");
  d4.postFalha = false; d4.recusa = 401; await volta(p); await espera(p, "Pendente que será recusada", "recusada"); assert.match(await p.innerText("#aviso"), /Mensagem não enviada/); assert.match(await p.innerText("#fio [data-entrega=recusada]"), /a sessão venceu/);
  assert.equal(await p.evaluate(() => SolCanalJoana.pendentes("teste").length), 0); await foto(p, "estado-nao-enviada");
  await p.reload(); await pronta(p); await espera(p, "Pendente que será recusada", "recusada"); assert.equal(await p.inputValue("#txt"), "rascunho seguinte");
  await p.waitForTimeout(800); await p.click("#fio [data-ee=denovo]"); await livre(p); await espera(p, "Pendente que será recusada", "recusada"); assert.equal((await estados(p)).length, 2, "recusada de novo não pode virar duas");
  d4.recusa = 0; await p.click("#fio [data-ee=denovo]"); await espera(p, "Pendente que será recusada", "entregue"); await p.waitForTimeout(1500);
  assert.deepEqual(await estados(p), [["Mensagem de abertura", "entregue"], ["Pendente que será recusada", "entregue"]]); assert.equal(d4.posts.filter((x) => x.texto === "Pendente que será recusada").length, 1);
  assert.equal(await p.inputValue("#txt"), "rascunho seguinte"); assert.deepEqual(await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("sol_envios_v1:"))), []); assert.deepEqual(erros, []); await c.close();
});

test("V-02 sessão vencida com mensagem pendente: ela volta só para a mesma pessoa; Sair avisa antes e, confirmado, apaga", async () => {
  for (const mesma of [true, false]) {
    const { c, d4 } = await aparelho("notebook-1366", { vazio: true }), { p } = await aba(c); d4.postFalha = true; await manda(p, "Pendente quando a sessão venceu"); await espera(p, "Pendente quando a sessão venceu", "pendente");
    await Promise.all([p.waitForEvent("load"), p.evaluate(() => { sair("Sessão vencida."); sair("Sessão vencida."); })]); await p.waitForSelector("#login", { state: "visible" });
    await p.evaluate(([s, m]) => { if (!m) { s.user.id = "u-2"; s.access_token = "h." + btoa('{"sub":"u-2"}') + ".x"; } sessionStorage.setItem("sol_sessao", JSON.stringify(s)); }, [SESSAO, mesma]); await p.reload(); await pronta(p);
    if (!mesma) { await p.waitForTimeout(3000); assert.deepEqual(await estados(p), []); await c.close(); continue; }
    await espera(p, "Pendente quando a sessão venceu", "recusada"); assert.match(await p.innerText("#fio [data-entrega=recusada]"), /não chegou à Joana/);
    await p.evaluate(() => sair()); assert.match(await p.innerText("#aviso"), /Há 1 mensagem à Joana que ainda não foi entregue/); assert.ok(await p.evaluate(() => !!sessao));
    await Promise.all([p.waitForEvent("load"), p.evaluate(() => sair())]); assert.deepEqual(await p.evaluate(() => Object.keys(localStorage).filter((k) => /^sol_(envios|joana)/.test(k))), []); await c.close();
  }
});

test("V-03 passou de 24 h ou saiu da fila sem notícia: confere no servidor; não chegou, diz que não foi; chegou, mostra como entregue", async () => {
  for (const chegou of [false, true]) {
    const { c, d4 } = await aparelho("tablet-paisagem", { vazio: true }), { p, erros } = await aba(c); d4[chegou ? "perde" : "postFalha"] = true; await manda(p, "Mensagem que ficou sem notícia"); if (!chegou) await espera(p, "Mensagem que ficou sem notícia", "pendente");
    await p.evaluate((ch) => { if (ch) return localStorage.removeItem("sol_joana:envios"); const k = "sol_joana:envios", f = JSON.parse(localStorage.getItem(k)), v = new Date(Date.now() - 25 * 3600e3).toISOString(); f[0].em = v; localStorage.setItem(k, JSON.stringify(f)); const e = "sol_envios_v1:u-1", R = JSON.parse(localStorage.getItem(e)); for (const x of Object.values(R)) x.em = v; localStorage.setItem(e, JSON.stringify(R)); }, chegou);
    await p.reload(); await pronta(p); await espera(p, "Mensagem que ficou sem notícia", chegou ? "entregue" : "recusada"); await p.waitForTimeout(2500);
    assert.deepEqual(await estados(p), [["Mensagem que ficou sem notícia", chegou ? "entregue" : "recusada"]]); if (!chegou) assert.match(await p.innerText("#fio [data-entrega=recusada]"), /24 horas/); assert.deepEqual(erros, []); await c.close();
  }
});

test("V-04 projeto errado: pendência reenviada com outro projeto aberto (também depois de recarregar) e resposta atrasada do Motor não aparecem nele", async () => {
  const { c, d4 } = await aparelho("tablet-paisagem", { vazio: true }), { p, erros } = await aba(c);
  d4.postFalha = true; await manda(p, "Só do projeto teste"); await projeto(p, "outro"); await p.waitForFunction(() => E.projeto.id === "outro"); assert.deepEqual(await estados(p), []);
  d4.postFalha = false; await p.reload(); await p.waitForFunction(() => E.projeto && E.projeto.id === "outro" && document.getElementById("btCaixa")); await p.waitForFunction(() => !localStorage.getItem("sol_joana:envios"), null, { timeout: 20000 }); await p.waitForTimeout(800);
  assert.deepEqual(await estados(p), []); assert.equal(await p.locator("#fio .registro-joana").count(), 0); await projeto(p, "teste"); await espera(p, "Só do projeto teste", "entregue"); assert.equal(await p.inputValue("#txt"), "", "o texto entregue voltou à caixa (I-3)"); assert.equal(d4.posts.length, 1);
  d4.motor = async (b) => { if (b.projeto === "teste") await new Promise((ok) => setTimeout(ok, 1200)); return { pedido: null, versoes: [], mensagens: [{ de: "cliente", texto: "Mensagem do Motor de " + b.projeto, em: new Date().toISOString() }] }; };
  await projeto(p, "outro"); await p.waitForTimeout(500); await projeto(p, "teste"); await p.waitForTimeout(200); await projeto(p, "outro"); await p.waitForTimeout(2200);
  assert.deepEqual((await estados(p)).map((x) => x[0]), ["Mensagem do Motor de outro"]); assert.deepEqual(erros, []); await c.close();
});

test("V-05 I-2: anexo pendente depois de recarregar pede o arquivo na própria mensagem; anexado, vai uma vez, e a seguinte sai sem ele", async () => {
  const { c, d4 } = await aparelho("tablet-retrato", { vazio: true }), { p, erros } = await aba(c); d4.postFalha = true; await anexar(p, "erro.png"); await manda(p, "Com a imagem do erro"); await espera(p, "Com a imagem do erro", "pendente");
  assert.equal(await p.evaluate(() => E.pendentes.length), 0); await p.reload(); await pronta(p); await espera(p, "Com a imagem do erro", "pendente"); assert.match(await p.innerText("#fio [data-entrega=pendente]"), /falta anexar de novo erro\.png/); assert.equal(await p.locator("#solJoanaReanexar").isVisible(), false, "a faixa cobre a caixa"); await projeto(p, "outro"); await p.waitForFunction(() => E.projeto.id === "outro"); await p.waitForSelector("#solJoanaReanexar", { state: "visible" }); await projeto(p, "teste"); await espera(p, "Com a imagem do erro", "pendente"); await foto(p, "estado-falta-anexo-retrato"); d4.postFalha = false;
  const [e] = await Promise.all([p.waitForEvent("filechooser"), p.click("#fio [data-ee=anexar]")]); await e.setFiles({ ...PNG, name: "erro.png", buffer: Buffer.concat([PNG.buffer, Buffer.from("erro.png")]) });
  await espera(p, "Com a imagem do erro", "entregue"); await livre(p); await manda(p, "Pergunta sem imagem"); await espera(p, "Pergunta sem imagem", "entregue"); await p.waitForTimeout(800);
  assert.deepEqual(d4.posts.map((x) => [x.texto, (x.anexos || []).length]), [["Com a imagem do erro", 1], ["Pergunta sem imagem", 0]]); assert.equal((await estados(p)).length, 2); assert.deepEqual(erros, []); await c.close();
});

test("V-06 'Editar' devolve texto e anexo à caixa vazia e tira da fila; com a caixa ocupada, nada muda; 'Descartar' pede confirmação", async () => {
  const { c, d4 } = await aparelho("tablet-paisagem", { vazio: true }), { p, erros } = await aba(c); d4.postFalha = true; await anexar(p, "a.png"); await manda(p, "Mensagem para corrigir"); await espera(p, "Mensagem para corrigir", "pendente");
  await p.fill("#txt", "outra coisa"); await p.click("#fio [data-ee=editar]"); assert.equal(await p.inputValue("#txt"), "outra coisa"); assert.equal((await estados(p)).length, 1); await p.fill("#txt", ""); await p.click("#fio [data-ee=editar]");
  assert.deepEqual([await p.inputValue("#txt"), await p.evaluate(() => E.pendentes.map((x) => x.f.name)), await p.evaluate(() => SolCanalJoana.pendentes("teste").length), (await estados(p)).length], ["Mensagem para corrigir", ["a.png"], 0, 0]);
  await p.click("#btEnv"); await espera(p, "Mensagem para corrigir", "pendente"); d4.postFalha = false; d4.recusa = 422; await volta(p); await espera(p, "Mensagem para corrigir", "recusada"); await p.click("#fio [data-ee=descartar]"); assert.equal((await estados(p)).length, 1); await p.click("#fio [data-ee=descartar]"); assert.equal((await estados(p)).length, 0);
  // recusa na hora, com a pessoa já escrevendo outra: o texto fica na conversa
  d4.espera = 900; await p.fill("#txt", "Recusada enquanto escrevo"); await p.click("#btEnv"); await p.waitForTimeout(200); assert.deepEqual(await estados(p), [["Recusada enquanto escrevo", "enviando"]]); await p.fill("#txt", "a próxima"); await espera(p, "Recusada enquanto escrevo", "recusada"); assert.equal(await p.inputValue("#txt"), "a próxima");
  assert.equal(d4.posts.length, 0); assert.deepEqual(erros, []); await c.close();
});

test("V-07 duas pendentes e uma nova: saem na ordem em que foram escritas, na mesma conversa; a resposta perdida no caminho não vira mensagem repetida; a outra aba acompanha", async () => {
  const { c, d4 } = await aparelho("notebook-1366", { vazio: true }), { p, erros } = await aba(c), { p: q, erros: e2 } = await aba(c); await manda(p, "Abertura da conversa"); await visiveis(p, 1); d4.postFalha = true; for (const t of ["Primeira escrita sem rede", "Segunda escrita sem rede"]) { await manda(p, t); await espera(p, t, "pendente"); await espera(q, t, "pendente"); }
  d4.postFalha = false; d4.perde = true; await manda(p, "Terceira, com a rede de volta"); for (const t of ["Primeira", "Segunda", "Terceira"]) await espera(p, t, "entregue"); await p.waitForTimeout(1500);
  const l = [["Abertura da conversa", "entregue"], ["Primeira escrita sem rede", "entregue"], ["Segunda escrita sem rede", "entregue"], ["Terceira, com a rede de volta", "entregue"]]; assert.deepEqual(await estados(p), l); for (const [t] of l.slice(1, 3)) await espera(q, t, "entregue");
  assert.deepEqual(d4.posts.map((x) => x.texto), l.map((x) => x[0])); assert.equal(new Set(d4.posts.map((x) => x.prot)).size, 1, "a conversa se dividiu: " + JSON.stringify(d4.posts.map((x) => [x.prot, x.texto]))); assert.ok(!(await estados(q)).some((x) => x[1] !== "entregue"), "a outra aba continua dizendo que está pendente"); await p.reload(); await pronta(p); await p.waitForTimeout(1500); assert.deepEqual(await estados(p), l); assert.deepEqual([...erros, ...e2], []); await c.close();
});

test("V-08 R-2 do D8: a pessoa do 'enviar' e a do '+ Nova' são a mesma, também quando a sessão só traz o id no token; sem id nenhum, avisa e não envia", async () => {
  for (const modo of ["user.id", "token", "nenhum"]) {
    const { c, d4 } = await aparelho("tablet-paisagem", { vazio: true }), { p, erros } = await aba(c);
    await p.evaluate((m) => { if (m !== "user.id") delete sessao.user.id; if (m === "nenhum") sessao.access_token = "sem-token-legivel"; window.ids = []; const S = SolCanalJoana, e = S.enviar, n = S.novaConversa; S.enviar = (o) => { ids.push(["enviar", o.pessoa]); return e(o); }; S.novaConversa = (a, b) => { ids.push(["nova", b]); return n(a, b); }; }, modo);
    await p.fill("#txt", "Mensagem antes da conversa nova"); await p.click("#btEnv");
    if (modo === "nenhum") { await p.waitForTimeout(500); assert.match(await p.innerText("#aviso"), /identificar quem está usando/); assert.equal(await p.inputValue("#txt"), "Mensagem antes da conversa nova"); await p.fill("#txt", ""); await p.click("#btNova"); assert.match(await p.innerText("#aviso"), /identificar quem está usando/); assert.deepEqual([await p.evaluate(() => ids), d4.posts.length], [[], 0]); await c.close(); continue; }
    await visiveis(p, 1); await liberado(p).catch(async () => assert.fail(modo + ": " + await p.evaluate(() => impedeNovaConversa()))); await p.click("#btNova"); await manda(p, "Mensagem antes da conversa nova"); await p.waitForTimeout(600);
    assert.deepEqual(await p.evaluate(() => ids), [["enviar", "u-1"], ["nova", "u-1"], ["enviar", "u-1"]]); assert.equal(d4.posts.length, 2, "o mesmo texto na conversa nova foi tratado como repetido"); assert.notEqual(d4.posts[0].prot, d4.posts[1].prot); assert.deepEqual(erros, []); await c.close();
  }
});

/* ORD-20261227-7N61AYDE: mensagem repetida de propósito não pode ser dada como entregue sem sair; o segundo toque continua valendo um envio */
const TEXTO_R = "Qual é a situação do pedido?", PASSA = 3400;   // PASSA: um pouco mais que os 3 s do segundo toque
const direto = (p, x) => p.evaluate((x) => SolCanalJoana.enviar({ projeto: "teste", pessoa: "u-1", token: sessao.access_token, func: FUNC, anon: CONFIG.anon, ...x, arquivos: (x.nomes || []).map((n) => new File([n], n, { type: "image/png" })) }), x);

test("V-09 escrever de novo a mesma mensagem envia de novo: duas no servidor, na mesma conversa, cada uma com identificação própria e resposta; recarregar mostra as duas", async () => {
  const { c, d4 } = await aparelho("notebook-1366", { vazio: true }), { p, erros } = await aba(c); await manda(p, "Mensagem de abertura"); await quieto(p, 2);
  await manda(p, TEXTO_R); await quieto(p, 4); await p.waitForTimeout(PASSA); await manda(p, TEXTO_R); await quieto(p, 6);
  const l = d4.posts.filter((x) => x.texto === TEXTO_R); assert.equal(l.length, 2, "a repetida apareceu como entregue sem sair"); assert.notEqual(l[0].idem, l[1].idem); assert.equal(new Set(d4.posts.map((x) => x.prot)).size, 1);
  const f = (await fio(p)).map((x) => x[1]); assert.deepEqual(f.slice(2), [TEXTO_R, "Resposta da Joana a: " + TEXTO_R, TEXTO_R, "Resposta da Joana a: " + TEXTO_R]);
  await p.reload(); await pronta(p); await quieto(p, 6); assert.deepEqual((await fio(p)).map((x) => x[1]), f); assert.deepEqual(erros, []); await c.close();
});

test("V-10 entrega única: toques ao mesmo tempo e o segundo toque logo depois da entrega são UM envio, com ou sem anexo; passado isso, o mesmo anexo vai de novo", async () => {
  const { c, d4 } = await aparelho("tablet-paisagem", { vazio: true }), { p, erros } = await aba(c);
  for (const [n, x] of [{ texto: TEXTO_R }, { texto: TEXTO_R, nomes: ["a.png"] }].entries()) {
    const r = await p.evaluate((x) => { const um = () => SolCanalJoana.enviar({ projeto: "teste", pessoa: "u-1", token: sessao.access_token, func: FUNC, anon: CONFIG.anon, texto: x.texto, arquivos: (x.nomes || []).map((n) => new File([n], n, { type: "image/png" })) });
      const a = um(); return new Promise((ok) => setTimeout(ok, 60)).then(() => Promise.all([a, um()])).then(async (l) => [...l, await um()]); }, x);
    assert.ok(r.every((y) => y.ok && y.protocolo === r[0].protocolo), JSON.stringify(r)); assert.equal(d4.posts.length, n + 1, "o segundo toque duplicou");
  }
  await p.waitForTimeout(PASSA); assert.ok((await direto(p, { texto: TEXTO_R, nomes: ["a.png"] })).ok); assert.equal(d4.posts.length, 3); assert.equal(d4.posts[2].anexos.length, 1); assert.deepEqual(erros, []); await c.close();
});

test("V-11 repetida sem rede não é dada como entregue: fica pendente e sai UMA vez quando a rede volta", async () => {
  const { c, d4 } = await aparelho("tablet-retrato", { vazio: true }), { p, erros } = await aba(c); await manda(p, TEXTO_R); await espera(p, TEXTO_R, "entregue"); await p.waitForTimeout(PASSA);
  d4.postFalha = true; await manda(p, TEXTO_R); await espera(p, TEXTO_R, "pendente"); assert.equal(d4.posts.length, 1); assert.equal(await p.evaluate(() => SolCanalJoana.pendentes("teste").length), 1);
  d4.postFalha = false; await volta(p); await volta(p); await p.waitForFunction(() => !SolCanalJoana.pendentes("teste").length); await p.waitForTimeout(800);
  assert.equal(d4.posts.length, 2); assert.notEqual(d4.posts[0].pedido_id, d4.posts[1].idem); assert.ok((await estados(p)).every((x) => x[1] === "entregue")); assert.deepEqual(erros, []); await c.close();
});

test("V-12 reenvio de pendente com o anexo na mão, já entregue pelo reenvio automático há mais de 3 s: não duplica; a tela diz ao encaixe que é reenvio", async () => {
  const { c, d4 } = await aparelho("tablet-paisagem", { vazio: true }), { p, erros } = await aba(c), x = { texto: "Com a imagem do erro", nomes: ["erro.png"] };
  const a = await direto(p, x); await p.waitForTimeout(PASSA); const b = await direto(p, { ...x, reenvio: true }); assert.equal(b.protocolo, a.protocolo); assert.equal(d4.posts.length, 1, "o reenvio duplicou");
  await p.evaluate(() => { window.pedidos = []; const e = SolCanalJoana.enviar; SolCanalJoana.enviar = (o) => { pedidos.push(!!o.reenvio); return e(o); }; });
  d4.postFalha = true; await anexar(p, "b.png"); await manda(p, "Pendente com anexo"); await espera(p, "Pendente com anexo", "pendente"); d4.postFalha = false; await p.click("#fio [data-ee=agora]"); await espera(p, "Pendente com anexo", "entregue");
  assert.deepEqual(await p.evaluate(() => pedidos), [false, true]); assert.equal(d4.posts.length, 2); assert.deepEqual(erros, []); await c.close();
});
