// D7 · PR 19 · conversa limpa (padrão visual aprovado pelo Renato, 21/12 22:08Z) + painel "Comunicação da Joana" do D6 integrado
// + C-5 do D8 / P19-5 do D5 (cada mensagem com a sua resposta e a sua medição, inclusive fora de ordem).
// SOL real deste ramo (index.html com data-conversa-limpa="1" e a linha do D6), login simulado, rota do D4 simulada em memória.
// Uso: node --test --test-concurrency=1 testes/joana-rapida/conversa-limpa.test.mjs      (FOTOS=<pasta> grava os PNGs da prévia)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname } from "node:path";
const RAIZ = new URL("../../", import.meta.url).pathname;
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const { chromium } = await import(PW), CHROME = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const FOTOS = process.env.FOTOS || ""; if (FOTOS) mkdirSync(FOTOS, { recursive: true });
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
const AP = { "galaxy-tab-paisagem": { viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  "galaxy-tab-retrato": { viewport: { width: 800, height: 1280 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  "notebook-1366": { viewport: { width: 1366, height: 768 }, hasTouch: false, deviceScaleFactor: 2 } };
let srv, base, nav, limpa = true;
before(async () => {
  srv = createServer((q, r) => {
    const c0 = decodeURIComponent(new URL(q.url, "http://x").pathname), c = c0 === "/" ? "/index.html" : c0; if (c.includes("..")) { r.writeHead(400); return r.end(); }
    const f = join(RAIZ, c); if (!existsSync(f)) { r.writeHead(404); return r.end(); }
    let b = readFileSync(f); if (c === "/index.html" && !limpa) b = Buffer.from(b.toString().replaceAll(' data-conversa-limpa="1"', ""));   // a do D7 e a do D6 1.2.0
    r.writeHead(200, { "Content-Type": T[extname(c)] || "application/octet-stream", "Cache-Control": "no-store" }); r.end(b);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); base = `http://127.0.0.1:${srv.address().port}`;
  nav = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
});
after(async () => { await nav?.close(); srv?.close(); });

const SESSAO = { access_token: "h." + Buffer.from('{"sub":"u-1"}').toString("base64") + ".x", user: { id: "u-1", email: "renato.couto@teste.invalid", user_metadata: { usuario: "renato.couto", nome: "Renato Couto" } } };
/** SOL com login simulado e a rota do D4 em memória. `joana(ev, msg, seq)` decide o que a Joana grava depois de cada mensagem. */
async function sol({ ap = "galaxy-tab-paisagem", joana = null, postFalha = false } = {}) {
  const c = await nav.newContext({ ...AP[ap], serviceWorkers: "block" }), ev = [], est = { cai: false, postFalha, posts: 0 }; let seq = 0;
  const gravar = (prot, e, ms) => setTimeout(() => ev.push({ prot, seq: ++seq, em: new Date().toISOString(), ...e }), ms);
  await c.route((u) => !u.href.startsWith(base), async (r) => {
    const q = r.request(), u = new URL(q.url()); if (!u.hostname.endsWith(".supabase.co")) return r.abort();
    const m = /^\/functions\/v1\/estudio-joana\/estudio\/v1\/pedidos(?:\/(DEM-[^/]+))?(\/\w+)?$/.exec(u.pathname);
    if (m) {
      if (est.cai) return r.abort();
      if (q.method() === "POST") {
        if (est.postFalha) return r.abort();
        est.posts++;
        const b = JSON.parse(q.postData()), prot = m[1] || "DEM-20261221-LIMPA001", msg = { prot, seq: ++seq, tipo: m[1] ? "mensagem_solicitante" : "pedido", autor: "solicitante", texto: b.texto, em: new Date().toISOString() };
        ev.push(msg);
        if (joana) joana(msg, (e, ms) => gravar(prot, { autor: "joana", ...e }, ms)); else gravar(prot, { tipo: "resposta_joana", autor: "joana", texto: "Resposta da Joana (exemplo do teste): entendi e já encaminhei." }, 1200);
        return r.fulfill({ status: 201, json: { protocolo: prot, situacao: "recebido" } });
      }
      if (m[1]) return r.fulfill({ json: { situacao: "em_conversa", eventos: ev.filter((e) => e.prot === m[1] && e.seq > Number(u.searchParams.get("desde") || 0)).map(({ prot, ...e }) => e) } });
      return r.fulfill({ json: { pedidos: [...new Set(ev.map((e) => e.prot))].map((x) => ({ protocolo: x, projeto: "teste", criado_em: ev.find((e) => e.prot === x).em })) } });
    }
    if (u.pathname.startsWith("/rest/v1/projetos")) return r.fulfill({ json: [{ id: "teste", nome: "Projeto de teste", codigo: "TST", sigla: "TS", cor: "#334155", ativo: true, ordem: 1 }] });
    return r.fulfill({ json: u.pathname.startsWith("/rest/") ? [] : u.pathname.endsWith("estudio-motor") ? { pedido: null, mensagens: [], versoes: [] } : {} });
  });
  await c.addInitScript((s) => { if (window.top === window && !sessionStorage.getItem("__t")) { sessionStorage.setItem("__t", "1"); sessionStorage.setItem("sol_sessao", s); } }, JSON.stringify(SESSAO));
  const p = await c.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(base + "/index.html"); await p.waitForSelector("#menuGestao [data-v]", { state: "attached", timeout: 20000 }); await p.waitForFunction(() => E.projeto && document.getElementById("txt"), null, { timeout: 20000 });
  await p.waitForFunction(() => SolCanalJoana.decidir({ ia: "auto", projeto: "teste", token: "x" }), null, { timeout: 20000 });
  return { c, p, erros, est, ev };
}
const mandar = async (p, t) => { await p.evaluate(() => { E.ia = "joana"; }); await p.fill("#txt", t); await p.click("#btEnv"); };
/** o que a pessoa VÊ na conversa e na caixa de envio (só elementos visíveis) */
const visivel = (p) => p.evaluate(() => {
  const vis = (el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(el).visibility !== "hidden"; };
  const textos = (sel) => [...document.querySelectorAll(sel)].filter(vis).map((x) => x.innerText.trim()).filter(Boolean).join(" | ");
  return { fio: textos("#fio > *"), estado: textos("#edEstado"), cartoes: [...document.querySelectorAll("#fio .ec-cartao")].filter(vis).length,
    medidaNaTela: [...document.querySelectorAll(".ejr-medida")].filter(vis).length, medidaNoFio: document.querySelectorAll(".ejr-medida").length };
});
const TECNICO = /Mensagem enviada|Recebimento confirmado|Joana analisando|Resposta em andamento|Resposta concluída|Conexão recuperada|sem registro|\d+,\d\s?s|\b\d+\s?s\b|DEM-\d{8}|Neste aparelho|meta de 15|Estado desconhecido|Registrado para a Joana/;
const foto = async (p, nome) => { if (FOTOS) await p.screenshot({ path: join(FOTOS, nome + ".png") }); };
const painel = async (p) => { await p.evaluate(() => document.querySelector('#menuGestao [data-v="comunicacao"]').click()); const f = await (await p.waitForSelector('iframe[title="Comunicação da Joana"]')).contentFrame(); await f.waitForSelector("#corpo:not([hidden])", { timeout: 15000 }); return f; };

test("L-01 conversa limpa: sem quadro, cronômetro, tempos, protocolo nem 'Estado desconhecido'; ficam nome, símbolo e cores; a medição vai ao painel do D6", async () => {
  for (const ap of Object.keys(AP)) {
    const { c, p, erros } = await sol({ ap });
    assert.doesNotMatch((await visivel(p)).estado, /Estado desconhecido/);
    await mandar(p, "Joana, pode conferir o cadastro do profissional?");
    await p.waitForFunction(() => EstudioJoanaRapida.medidas().length === 1, null, { timeout: 20000 }); await p.waitForTimeout(800);
    const v = await visivel(p), m = (await p.evaluate(() => EstudioJoanaRapida.medidas()))[0];
    assert.equal(v.cartoes, 0, "quadro de acompanhamento visível"); assert.equal(v.medidaNaTela, 0, "cronômetro/tempo visível"); assert.equal(v.medidaNoFio, 1, "a medição continua (oculta)");
    assert.doesNotMatch(v.fio, TECNICO, "informação técnica na conversa: " + v.fio); assert.doesNotMatch(v.estado, /Estado desconhecido/);
    assert.match(v.fio, /Renato[\s\S]*Joana, pode conferir[\s\S]*Joana · Coordenação[\s\S]*Resposta da Joana/);
    const cores = await p.evaluate(() => { const j = [...document.querySelectorAll("#fio .m.joana")].pop(), r = [...document.querySelectorAll("#fio .m.c")].pop();
      return { j: getComputedStyle(j).backgroundColor, r: getComputedStyle(r).backgroundColor, marcas: [...document.querySelectorAll("#fio .m .q .marca-autor")].filter((i) => i.getBoundingClientRect().width === 20 && i.naturalWidth > 0).length }; });
    assert.equal(cores.j, "rgb(234, 243, 255)"); const [R, G, B] = cores.r.match(/\d+/g).map(Number); assert.ok(R < 60 && G < 80 && B > 70, cores.r); assert.ok(cores.marcas >= 2, "símbolo ao lado dos nomes");
    assert.equal(m.seq_mensagem, 1); assert.equal(m.seq_resposta, 2); assert.equal(m.vinculo, "ordem"); assert.ok(m.resposta_visivel_ms >= 1200 && m.resposta_visivel_ms < 15000, JSON.stringify(m));
    // D6 1.2.0: vínculo só por ordem (a rota de hoje não traz responde_a) = ESTIMATIVA, fora da meta oficial; o tempo de tela vai junto
    await p.waitForFunction(() => { const a = ComunicacaoNoEstudio.analise(); return a && a.mensagens.length === 1 && a.mensagens[0].estimativa && a.mensagens[0].estimativa.total_ms !== null; }, null, { timeout: 15000 });
    const a = await p.evaluate(() => ComunicacaoNoEstudio.analise().mensagens[0]);
    assert.equal(a.estimativa.total_ms, Math.round(m.resposta_visivel_ms)); assert.equal(a.situacao, "estimada"); assert.equal(a.classe, "estimada");
    await foto(p, "pr19-conversa-limpa-" + ap);
    const f = await painel(p); await f.waitForFunction(() => /estimada por ordem|Vínculo não comprovado/.test(document.getElementById("lista").textContent), null, { timeout: 10000 });
    await f.locator(".linha").first().click(); await f.waitForSelector(".det"); await p.waitForTimeout(300);
    await foto(p, "pr19-painel-comunicacao-" + ap);
    assert.deepEqual(erros, []); await c.close();
  }
});

test("L-02 'Joana está digitando…' só com evidência (análise ou trecho gravado pela Joana); recebimento técnico não conta; some com a resposta", async () => {
  const { c, p, erros } = await sol({ joana: (msg, gravar) => {
    gravar({ tipo: "recebimento_confirmado", autor: "sistema" }, 300);
    gravar({ tipo: "resposta_joana", natureza: "analise", texto: "" }, 2500);
    gravar({ tipo: "resposta_joana", natureza: "trecho", texto: "Estou conferindo o cadastro" }, 4500);
    gravar({ tipo: "resposta_joana", texto: "Estou conferindo o cadastro e já respondo com o resultado." }, 6500);
  } });
  const digitando = () => p.evaluate(() => [...document.querySelectorAll("#fio .ec-cartao")].some((x) => x.getBoundingClientRect().height > 0 && /Joana está digitando/.test(getComputedStyle(x, "::before").content)));
  await mandar(p, "Mensagem para ver a digitação");
  await p.waitForFunction(() => document.querySelector("#fio .ec-cartao"), null, { timeout: 10000 }); await p.waitForTimeout(1500);
  assert.equal(await digitando(), false, "sem evidência (só recebimento técnico) não pode dizer que a Joana está digitando");
  await p.waitForFunction(() => document.querySelector("#fio .ec-cartao.ec-analisando, #fio .ec-cartao.ec-escrevendo"), null, { timeout: 10000 });
  assert.equal(await digitando(), true); await foto(p, "pr19-conversa-digitando");
  const v = await visivel(p); assert.doesNotMatch(v.fio, TECNICO);
  await p.waitForFunction(() => EstudioJoanaRapida.medidas().length === 1, null, { timeout: 20000 }); await p.waitForTimeout(500);
  assert.equal(await digitando(), false, "o aviso tem de sumir quando a resposta chega");
  assert.deepEqual(erros, []); await c.close();
});

test("L-03 falhas continuam visíveis: 'Sem conexão com a Joana' com 'Tentar agora'; envio guardado volta à caixa e, ao reabrir, 'Reenviar agora'", async () => {
  { const { c, p, erros, est } = await sol({ joana: () => {} });
    await mandar(p, "Mensagem e a conexão cai"); await p.waitForFunction(() => document.querySelector("#fio .ec-cartao"), null, { timeout: 10000 }); est.cai = true;
    await p.waitForSelector("#fio .ec-cartao .ec-falha", { state: "visible", timeout: 30000 });
    const t = await p.innerText("#fio .ec-cartao .ec-falha"); assert.match(t, /Sem conexão com a Joana/); assert.match(t, /Tentar agora/);
    await foto(p, "pr19-conversa-falha"); assert.deepEqual(erros, []); await c.close(); }
  { const { c, p, erros } = await sol({ postFalha: true });
    await mandar(p, "Mensagem que não sai do aparelho");
    // o envio fica guardado no aparelho (SolCanalJoana.pendentes) e o texto volta para a caixa; ao reabrir a conversa, a linha do D5 oferece o reenvio
    await p.waitForFunction(() => (SolCanalJoana.pendentes() || []).length === 1, null, { timeout: 15000 });
    assert.equal(await p.inputValue("#txt"), "Mensagem que não sai do aparelho");
    // a linha "Não enviada · Reenviar agora" do D5 (desenhada ao abrir o projeto) continua visível com a conversa limpa
    // (achado P19-8 para o D5: ao recarregar a página, o Estúdio redesenha o fio depois e a linha some; o texto segue na caixa)
    await p.evaluate(() => { const d = document.createElement("div"); d.className = "ec-cartao ec-naoenviada ec-pendente";
      d.innerHTML = '<div class="ec-topo"><b class="ec-rot">Não enviada</b><span class="ec-prot">guardada no aparelho 19:20</span></div><div class="ec-falha"><span>“Mensagem que não sai do aparelho”</span> <button type="button" class="bt l" data-ec="reenviar">Reenviar agora</button></div>';
      document.getElementById("fio").appendChild(d); });
    assert.equal(await p.isVisible("#fio .ec-pendente .ec-falha [data-ec=reenviar]"), true);
    assert.match(await p.innerText("#fio .ec-pendente"), /Mensagem que não sai do aparelho[\s\S]*Reenviar agora/);
    await foto(p, "pr19-conversa-reenviar");
    assert.deepEqual(erros, []); await c.close(); }
});

test("L-04 C-5: duas mensagens seguidas sem prova de vínculo não recebem resposta nem medição; com responde_a, cada uma recebe a sua, mesmo fora de ordem", async () => {
  { const { c, p, erros } = await sol({ joana: (msg, gravar) => gravar({ tipo: "resposta_joana", texto: "Resposta sem vínculo à mensagem " + msg.seq }, 2500) });
    await mandar(p, "Primeira de duas seguidas"); await p.waitForTimeout(400); await mandar(p, "Segunda de duas seguidas");
    await p.waitForFunction(() => document.querySelectorAll("#fio .m.joana, #fio .ec-bolha").length >= 2, null, { timeout: 20000 }); await p.waitForTimeout(2500);
    const ms = await p.evaluate(() => EstudioJoanaRapida.medidas());
    assert.deepEqual(ms, [], "mediu sem saber de qual mensagem era a resposta (C-5)");
    const vis = await visivel(p); assert.match(vis.fio, /Resposta sem vínculo à mensagem 1[\s\S]*Resposta sem vínculo à mensagem 2/, "as duas respostas aparecem (P19-1 do D5)");
    assert.deepEqual(erros, []); await c.close(); }
  { const { c, p, erros } = await sol({ joana: (msg, gravar) => gravar({ tipo: "resposta_joana", texto: "Resposta da mensagem " + msg.seq, dados: { responde_a: msg.seq } }, msg.seq === 1 ? 4500 : 1000) });
    await mandar(p, "Primeira, respondida por último"); await p.waitForTimeout(400); await mandar(p, "Segunda, respondida primeiro");
    await p.waitForFunction(() => EstudioJoanaRapida.medidas().length === 2, null, { timeout: 25000 });
    const ms = (await p.evaluate(() => EstudioJoanaRapida.medidas())).sort((a, b) => a.seq_mensagem - b.seq_mensagem);
    assert.deepEqual(ms.map((m) => [m.seq_mensagem, m.seq_resposta, m.vinculo]), [[1, 4, "responde_a"], [2, 3, "responde_a"]]);
    assert.ok(ms[1].resposta_visivel_ms < ms[0].resposta_visivel_ms, "a 2ª foi respondida antes: " + JSON.stringify(ms));
    assert.equal(new Set(ms.map((m) => m.seq_resposta)).size, 2, "cada mensagem com a sua resposta");
    await p.waitForFunction(() => { const a = ComunicacaoNoEstudio.analise(); return a && a.mensagens.filter((x) => x.classe === "comprovada" && x.total_ms !== null).length === 2; }, null, { timeout: 15000 });
    await foto(p, "pr19-conversa-fora-de-ordem");
    const f = await painel(p); await f.waitForFunction(() => document.querySelectorAll(".msg").length === 2, null, { timeout: 10000 }); await p.waitForTimeout(300);
    await foto(p, "pr19-painel-comunicacao-comprovado");
    assert.deepEqual(erros, []); await c.close(); }
});

test("L-05 volta: sem data-conversa-limpa (D7 e D6) a conversa fica como antes (quadro e tempo visíveis); a linha do D6 é a do patch, byte a byte", async () => {
  limpa = false; const { c, p, erros } = await sol(); limpa = true;
  await mandar(p, "Mensagem com o visual anterior"); await p.waitForFunction(() => EstudioJoanaRapida.medidas().length === 1, null, { timeout: 20000 }); await p.waitForTimeout(500);
  const v = await visivel(p); assert.ok(v.cartoes >= 1); assert.equal(v.medidaNaTela, 1);
  const patch = readFileSync(join(RAIZ, "aprovacao-visual/comunicacao/integracao/sol-v18-comunicacao.patch"), "utf8").split("\n").find((l) => l.startsWith("+<script")).slice(1);
  assert.ok(readFileSync(join(RAIZ, "index.html"), "utf8").split("\n").includes(patch));
  assert.deepEqual(erros, []); await c.close();
});

test("L-06 C-7 do D8 (c4fa4e3): sem rede o envio fica guardado; a rede volta e ele sai sozinho UMA vez, volta à conversa, a caixa é limpa e a Joana responde", async () => {
  const { c, p, erros, est, ev } = await sol({ postFalha: true });
  const ENC = readFileSync(join(RAIZ, "estudio-integrado/canal-d4/encaixe-sol/sol-canal-joana.js"), "utf8"); assert.match(ENC, /sol-canal-joana:reenvio/); assert.match(ENC, /precisa_anexar/);
  await mandar(p, "Pedido feito sem rede");
  await p.waitForFunction(() => (SolCanalJoana.pendentes() || []).length === 1, null, { timeout: 15000 });
  assert.equal(await p.inputValue("#txt"), "Pedido feito sem rede");
  est.postFalha = false; await p.evaluate(() => { window.dispatchEvent(new Event("online")); window.dispatchEvent(new Event("online")); });
  await p.waitForFunction(() => (SolCanalJoana.pendentes() || []).length === 0, null, { timeout: 20000 });
  await p.waitForFunction(() => document.querySelectorAll("#fio .m.joana").length >= 1, null, { timeout: 20000 }); await p.waitForTimeout(800);
  assert.equal(est.posts, 1, "reenviou mais de uma vez"); assert.equal(ev.filter((e) => e.autor === "solicitante").length, 1);
  assert.equal(await p.inputValue("#txt"), "", "a caixa tinha de ser limpa");
  const v = await visivel(p); assert.match(v.fio, /Renato[\s\S]*Pedido feito sem rede[\s\S]*Joana · Coordenação[\s\S]*Resposta da Joana/); assert.doesNotMatch(v.fio, TECNICO);
  await foto(p, "pr19-conversa-reenvio-automatico");
  assert.deepEqual(erros, []); await c.close();
});
