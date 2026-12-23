// D7 · PR 19 · "+ Nova" abre conversa nova com a Joana (protocolo novo), pedido do Renato via Joana (21/12 23:46Z).
// Diagnóstico: novaConversa() limpava a tela, mas o adaptador do D4 continuava com o protocolo anterior em
// localStorage "sol_joana:joana_conversa:<pessoa>:<projeto>", então a mensagem seguinte caía no protocolo antigo.
// SOL real deste ramo (conversa limpa, D5, D6, D7, encaixe do D8 c4fa4e3, cliente e adaptador do D4 v4), login simulado e rota do D4
// simulada em memória (protocolos novos a cada pedido; anexos com SHA-256 calculado dos bytes recebidos). Print fictício gerado no teste.
// Uso: node --test --test-concurrency=1 testes/joana-rapida/nova-conversa.test.mjs      (FOTOS=<pasta> grava os PNGs)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname } from "node:path";
import { deflateSync } from "node:zlib";
const RAIZ = new URL("../../", import.meta.url).pathname;
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const { chromium } = await import(PW), CHROME = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const FOTOS = process.env.FOTOS || ""; if (FOTOS) mkdirSync(FOTOS, { recursive: true });
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
let srv, base, nav;
before(async () => {
  srv = createServer((q, r) => {
    const c0 = decodeURIComponent(new URL(q.url, "http://x").pathname), c = c0 === "/" ? "/index.html" : c0; if (c.includes("..")) { r.writeHead(400); return r.end(); }
    const f = join(RAIZ, c); if (!existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "Content-Type": T[extname(c)] || "application/octet-stream", "Cache-Control": "no-store" }); r.end(readFileSync(f));
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); base = `http://127.0.0.1:${srv.address().port}`;
  nav = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
});
after(async () => { await nav?.close(); srv?.close(); });

/** "print" fictício: PNG 64×40 válido, cinza com uma faixa azul (sempre os mesmos bytes) */
function printFicticio() {
  const w = 64, h = 40, linhas = []; for (let y = 0; y < h; y++) { const l = [0]; for (let x = 0; x < w; x++) l.push(...(y > 10 && y < 18 ? [29, 78, 216] : [220, 226, 236])); linhas.push(Buffer.from(l)); }
  const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const v of b) x = t[(x ^ v) & 0xff] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const bloco = (tipo, dados) => { const len = Buffer.alloc(4); len.writeUInt32BE(dados.length); const td = Buffer.concat([Buffer.from(tipo), dados]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco("IHDR", ihdr), bloco("IDAT", deflateSync(Buffer.concat(linhas))), bloco("IEND", Buffer.alloc(0))]);
}
const PRINT = printFicticio(), SHA_PRINT = createHash("sha256").update(PRINT).digest("hex");

const SESSAO = { access_token: "h." + Buffer.from('{"sub":"u-1"}').toString("base64") + ".x", user: { id: "u-1", email: "renato.couto@teste.invalid", user_metadata: { usuario: "renato.couto", nome: "Renato Couto" } } };
/** contexto (aparelho) com login simulado e a rota do D4 em memória; cada pedido novo ganha um protocolo novo */
async function aparelho({ atrasoResposta = 900 } = {}) {
  const c = await nav.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, serviceWorkers: "block" });
  const srvD4 = { ev: [], anexos: new Map(), seq: 0, nPed: 0, atraso: atrasoResposta, postFalha: false };
  await c.route((u) => !u.href.startsWith(base), async (r) => {
    const q = r.request(), u = new URL(q.url()); if (!u.hostname.endsWith(".supabase.co")) return r.abort();
    if (u.pathname === "/functions/v1/estudio-joana/estudio/v1/anexos" && q.method() === "POST") {
      if (srvD4.postFalha) return r.abort();
      const b = JSON.parse(q.postData()), bytes = Buffer.from(b.dados, "base64"), sha256 = createHash("sha256").update(bytes).digest("hex");
      srvD4.anexos.set(sha256, { nome: b.nome, tipo: b.tipo, tamanho: bytes.length });
      return r.fulfill({ status: 201, json: { anexo: { sha256, nome: b.nome, tipo: b.tipo, tamanho: bytes.length } } });
    }
    const m = /^\/functions\/v1\/estudio-joana\/estudio\/v1\/pedidos(?:\/(DEM-[^/]+))?(\/\w+)?$/.exec(u.pathname);
    if (m) {
      if (q.method() === "POST") {
        if (srvD4.postFalha) return r.abort();
        const b = JSON.parse(q.postData()), prot = m[1] || "DEM-20261221-NOVA" + String(++srvD4.nPed).padStart(4, "0");
        const msg = { prot, seq: ++srvD4.seq, tipo: m[1] ? "mensagem_solicitante" : "pedido", autor: "solicitante", texto: b.texto, anexos: (b.anexos || []).map((a) => a.sha256), em: new Date().toISOString() };
        srvD4.ev.push(msg);
        setTimeout(() => srvD4.ev.push({ prot, seq: ++srvD4.seq, tipo: "resposta_joana", autor: "joana", texto: "Resposta da Joana a: " + b.texto, em: new Date().toISOString() }), srvD4.atraso);
        return r.fulfill({ status: 201, json: { protocolo: prot, situacao: "recebido" } });
      }
      const sem = ({ prot, anexos, ...e }) => e;
      if (m[1]) return r.fulfill({ json: { situacao: "em_conversa", eventos: srvD4.ev.filter((e) => e.prot === m[1] && e.seq > Number(u.searchParams.get("desde") || 0)).map(sem) } });
      return r.fulfill({ json: { pedidos: [...new Set(srvD4.ev.map((e) => e.prot))].map((x) => ({ protocolo: x, projeto: "teste", criado_em: srvD4.ev.find((e) => e.prot === x).em })) } });
    }
    if (u.pathname.startsWith("/rest/v1/projetos")) return r.fulfill({ json: [{ id: "teste", nome: "Projeto de teste", codigo: "TST", sigla: "TS", cor: "#334155", ativo: true, ordem: 1 }, { id: "outro", nome: "Outro projeto", codigo: "OUT", sigla: "OU", cor: "#475569", ativo: true, ordem: 2 }] });
    return r.fulfill({ json: u.pathname.startsWith("/rest/") ? [] : u.pathname.endsWith("estudio-motor") ? { pedido: null, mensagens: [], versoes: [] } : {} });
  });
  await c.addInitScript((s) => { if (window.top === window && !sessionStorage.getItem("__t")) { sessionStorage.setItem("__t", "1"); sessionStorage.setItem("sol_sessao", s); } }, JSON.stringify(SESSAO));
  return { c, srvD4 };
}
async function aba(c) {
  const p = await c.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(base + "/index.html"); await p.waitForSelector("#menuGestao [data-v]", { state: "attached", timeout: 20000 });
  await p.waitForFunction(() => E.projeto && document.getElementById("txt"), null, { timeout: 20000 });
  await p.evaluate(() => { if (E.projeto.id !== "teste") document.querySelector('#listaProj [data-p="teste"]').click(); }); await p.waitForFunction(() => E.projeto.id === "teste");
  await p.waitForFunction(() => SolCanalJoana.decidir({ ia: "auto", projeto: "teste", token: "x" }), null, { timeout: 20000 });
  return { p, erros };
}
/** envia e devolve o protocolo registrado (o registro oculto do fio) */
async function enviar(p, texto, { print = false } = {}) {
  const antes = await p.evaluate(() => document.querySelectorAll("#fio .m.registro-joana").length);
  await p.evaluate(() => { E.ia = "joana"; });
  if (print) { await p.setInputFiles("#fArquivo", { name: "print-ficticio.png", mimeType: "image/png", buffer: PRINT_BUF() }); await p.waitForFunction(() => E.pendentes.length === 1); }
  await p.fill("#txt", texto); await p.click("#btEnv");
  await p.waitForFunction((n) => document.querySelectorAll("#fio .m.registro-joana").length > n, antes, { timeout: 20000 });
  const prot = await p.evaluate(() => ([...document.querySelectorAll("#fio .m.registro-joana")].pop().textContent.match(/DEM-\d{8}-[0-9A-Z]{8}/) || [])[0]);
  await p.waitForFunction((t) => [...document.querySelectorAll("#fio .m.joana .corpo")].some((x) => x.textContent === "Resposta da Joana a: " + t), texto, { timeout: 20000 });
  await p.waitForFunction(() => !EstudioJoanaRapida.aguardando().length, null, { timeout: 20000 });
  return prot;
}
const PRINT_BUF = () => PRINT;
const chaveConv = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("sol_joana:joana_conversa:u-1:teste") || "null")?.protocolo || null);
const chavesIdem = (p) => p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("sol_joana:joana_chave:")).sort());
const nova = (p) => p.click("#btNova");
const visiveis = (p) => p.evaluate(() => [...document.querySelectorAll("#fio > *")].filter((x) => x.getBoundingClientRect().height > 0).map((x) => x.innerText.trim()).join(" | "));
const foto = async (p, n) => { if (FOTOS) await p.screenshot({ path: join(FOTOS, n + ".png") }); };

test("N-01..N-04 protocolo A; '+ Nova' gera B ≠ A no 1º envio; as seguintes ficam em B; o mesmo print fictício em A e em B; nada além da conversa da pessoa e do projeto é desvinculado", async () => {
  const { c, srvD4 } = await aparelho(); const { p, erros } = await aba(c);
  // outras pessoas e projetos no mesmo aparelho: não podem ser tocados
  await p.evaluate(() => { localStorage.setItem("sol_joana:joana_conversa:u-2:teste", JSON.stringify({ protocolo: "DEM-20261221-OUTRAPES" })); localStorage.setItem("sol_joana:joana_conversa:u-1:outro", JSON.stringify({ protocolo: "DEM-20261221-OUTROPRJ" })); });
  const A = await enviar(p, "Primeiro pedido da conversa A com o print", { print: true });
  const A2 = await enviar(p, "Segunda mensagem ainda na conversa A");
  assert.match(A, /^DEM-20261221-NOVA0001$/); assert.equal(A2, A, "a 2ª mensagem tem de seguir em A");
  const idemAntes = await chavesIdem(p); assert.equal(idemAntes.length, 2);
  await foto(p, "pr19-nova-1-conversa-A");
  await nova(p);
  assert.equal(await chaveConv(p), null, "o protocolo A continuou vinculado depois de + Nova");
  assert.match(await p.textContent("#fio"), /Nova conversa/);
  const B = await enviar(p, "Primeiro pedido da conversa B com o mesmo print", { print: true });
  const B2 = await enviar(p, "Segunda mensagem da conversa B");
  const B3 = await enviar(p, "Terceira mensagem da conversa B");
  assert.notEqual(B, A); assert.match(B, /^DEM-20261221-NOVA0002$/); assert.deepEqual([B2, B3], [B, B]); assert.equal(await chaveConv(p), B);
  // no servidor: A com 2 mensagens, B com 3; o print com o mesmo SHA-256 nos dois; nenhuma mensagem trocou de conversa
  const msgs = (prot) => srvD4.ev.filter((e) => e.prot === prot && e.autor === "solicitante");
  assert.deepEqual(msgs(A).map((e) => e.texto), ["Primeiro pedido da conversa A com o print", "Segunda mensagem ainda na conversa A"]);
  assert.deepEqual(msgs(B).map((e) => e.texto), ["Primeiro pedido da conversa B com o mesmo print", "Segunda mensagem da conversa B", "Terceira mensagem da conversa B"]);
  assert.deepEqual([msgs(A)[0].anexos, msgs(B)[0].anexos], [[SHA_PRINT], [SHA_PRINT]], "o mesmo print, com o mesmo SHA-256, em A e em B");
  // preservados: outras pessoas/projetos, chaves de idempotência (A continua lá), fila C-7 vazia
  assert.deepEqual(await p.evaluate(() => [localStorage.getItem("sol_joana:joana_conversa:u-2:teste"), localStorage.getItem("sol_joana:joana_conversa:u-1:outro")].map((x) => JSON.parse(x).protocolo)), ["DEM-20261221-OUTRAPES", "DEM-20261221-OUTROPRJ"]);
  const idem = await chavesIdem(p); assert.ok(idemAntes.every((k) => idem.includes(k)), "chave de idempotência de A apagada"); assert.equal(idem.length, 5);
  // conversa limpa e medição: cada envio medido no seu protocolo, nada técnico na tela
  const med = await p.evaluate(() => EstudioJoanaRapida.medidas()); assert.deepEqual(med.map((m) => m.protocolo), [A, A, B, B, B]); assert.ok(med.every((m) => m.resposta_visivel_ms < 15000), JSON.stringify(med.map((m) => m.resposta_visivel_ms)));
  const v = await visiveis(p); assert.doesNotMatch(v, /DEM-|Registrado|Resposta concluída|\d+,\d s/); assert.doesNotMatch(v, /conversa A/, "a conversa A apareceu na conversa nova");
  await foto(p, "pr19-nova-2-conversa-B");
  assert.deepEqual(erros, []); await c.close();
});

test("N-05 '+ Nova' é recusado com envio em andamento, resposta da Joana ainda chegando, texto ou anexo na caixa e mensagem guardada para reenvio (C-7)", async () => {
  const { c, srvD4 } = await aparelho({ atrasoResposta: 4000 }); const { p, erros } = await aba(c);
  const recusou = async (oque) => { await nova(p); await p.waitForSelector("#aviso", { state: "visible", timeout: 3000 }); assert.match(await p.textContent("#aviso"), /Nova conversa agora não/, oque); assert.ok(await chaveConv(p), oque + ": desvinculou mesmo assim"); await p.evaluate(() => { document.getElementById("aviso").style.display = "none"; }); };
  // 1) a Joana ainda respondendo
  await p.evaluate(() => { E.ia = "joana"; }); await p.fill("#txt", "Mensagem com resposta demorada"); await p.click("#btEnv");
  await p.waitForFunction(() => EstudioJoanaRapida.aguardando().length === 1, null, { timeout: 10000 });
  await recusou("resposta chegando"); assert.match(await p.textContent("#aviso"), /ainda está respondendo/);
  await p.waitForFunction(() => !EstudioJoanaRapida.aguardando().length, null, { timeout: 20000 });
  // envio em andamento (o botão Enviar fica desabilitado enquanto o envio não termina)
  await p.evaluate(() => { document.getElementById("btEnv").disabled = true; }); await recusou("envio em andamento"); assert.match(await p.textContent("#aviso"), /envio em andamento/);
  await p.evaluate(() => { document.getElementById("btEnv").disabled = false; });
  // 2) texto na caixa e 3) anexo na caixa
  await p.fill("#txt", "rascunho que não foi enviado"); await recusou("texto na caixa"); await p.fill("#txt", "");
  await p.setInputFiles("#fArquivo", { name: "print-ficticio.png", mimeType: "image/png", buffer: PRINT }); await p.waitForFunction(() => E.pendentes.length === 1);
  await recusou("anexo na caixa"); await p.evaluate(() => { E.pendentes = []; desenharPendentes(); });
  // 4) mensagem guardada para reenvio (sem rede)
  srvD4.postFalha = true; await p.fill("#txt", "Mensagem guardada sem rede"); await p.click("#btEnv");
  await p.waitForFunction(() => (SolCanalJoana.pendentes("teste") || []).length === 1, null, { timeout: 15000 }); await p.fill("#txt", "");
  await recusou("pendência C-7"); assert.match(await p.textContent("#aviso"), /guardada para reenvio/);
  srvD4.postFalha = false; await p.evaluate(() => window.dispatchEvent(new Event("online")));
  await p.waitForFunction(() => !(SolCanalJoana.pendentes("teste") || []).length && !EstudioJoanaRapida.aguardando().length, null, { timeout: 20000 });
  await p.waitForFunction(() => !EstudioJoanaRapida.aguardando().length, null, { timeout: 20000 }); await p.waitForTimeout(4500);
  // tudo resolvido: agora pode
  await nova(p); assert.equal(await chaveConv(p), null);
  assert.deepEqual(erros, []); await c.close();
});

test("N-06 duas abas ao mesmo tempo: cada uma segue na sua conversa (A numa, B na outra), sem misturar", async () => {
  const { c, srvD4 } = await aparelho(); const t1 = await aba(c);
  const A = await enviar(t1.p, "Aba 1 abre a conversa A");
  const t2 = await aba(c); const A_t2 = await enviar(t2.p, "Aba 2 continua a conversa A"); assert.equal(A_t2, A);
  await nova(t1.p); const B = await enviar(t1.p, "Aba 1 abre a conversa B"); assert.notEqual(B, A);
  // a aba 2 não fez + Nova: continua em A mesmo com a aba 1 já em B (e vice-versa), intercalando
  assert.equal(await enviar(t2.p, "Aba 2 segue em A depois do + Nova da aba 1"), A);
  assert.equal(await enviar(t1.p, "Aba 1 segue em B"), B);
  assert.equal(await enviar(t2.p, "Aba 2 ainda em A"), A);
  const textos = (prot) => srvD4.ev.filter((e) => e.prot === prot && e.autor === "solicitante").map((e) => e.texto);
  assert.ok(textos(A).every((t) => t.startsWith("Aba 2") || t === "Aba 1 abre a conversa A"), JSON.stringify(textos(A)));
  assert.deepEqual(textos(B), ["Aba 1 abre a conversa B", "Aba 1 segue em B"]);
  const v1 = await visiveis(t1.p); assert.doesNotMatch(v1, /Aba 2/, "a aba 1 (conversa B) mostrou a conversa A");
  const v2 = await visiveis(t2.p); assert.doesNotMatch(v2, /Aba 1 abre a conversa B|Aba 1 segue em B/, "a aba 2 (conversa A) mostrou a conversa B");
  await foto(t1.p, "pr19-nova-3-aba1-B"); await foto(t2.p, "pr19-nova-3-aba2-A");
  assert.deepEqual([...t1.erros, ...t2.erros], []); await c.close();
});

test("N-07 volta ao histórico: depois de B, reabrir o projeto mostra a conversa anterior (A) com as respostas; o servidor guarda A inteira; a aba continua enviando em B", async () => {
  const { c, srvD4 } = await aparelho(); const { p, erros } = await aba(c);
  const A = await enviar(p, "Pedido antigo que fica no histórico A");
  await nova(p); const B = await enviar(p, "Pedido novo na conversa B");
  await p.reload(); await p.waitForFunction(() => E.projeto && document.getElementById("txt"), null, { timeout: 20000 });
  await p.waitForFunction(() => /Resposta da Joana a: Pedido antigo que fica no histórico A/.test(document.getElementById("fio").innerText) && /Resposta da Joana a: Pedido novo na conversa B/.test(document.getElementById("fio").innerText), null, { timeout: 20000 });
  assert.equal(srvD4.ev.filter((e) => e.prot === A).length, 2, "o histórico de A no servidor mudou");
  await foto(p, "pr19-nova-4-historico");
  assert.equal(await enviar(p, "Depois de recarregar, continua em B"), B);
  assert.deepEqual(erros, []); await c.close();
});
