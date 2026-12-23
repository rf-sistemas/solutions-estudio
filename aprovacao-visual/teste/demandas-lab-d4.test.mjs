// D6 · Demanda nº 20, etapa 8 — LABORATÓRIO com o código REAL do D4 (4040970, v5): a SOL v15 com o patch da etapa 8 e a ponte em
// data-conexao="real" (a troca da simulação pelo D4), no Chromium, falando com a rota HTTP do D4 (rota/estudio-joana.ts + C-2 em
// rota/aprovacoes.ts) sobre o banco do D4 num Postgres 16 DESCARTÁVEL (testes/base.sh do próprio D4). O código do D4 é lido de
// `git show 4040970` (sem cópia no ramo do D6, nada alterado). Joana e Maestro são as ferramentas MCP do D4 (estudio_responder,
// estudio_encaminhar) chamadas por este teste no lugar delas; a equipe é a Central do laboratório do D4 (emitir/fase + linha ENTREGA).
// Dados fictícios; a chave do C-2 é gerada aqui; nada sai da máquina; nenhum Motor; nada publicado.
// Uso: bash aprovacao-visual/integracao/laboratorio-d4.sh   (monta a cópia da SOL, o banco e roda este arquivo)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { createHash, webcrypto } from "node:crypto";
import { pathToFileURL } from "node:url";

const RAIZ = new URL("../../", import.meta.url).pathname;
const D4 = process.env.D4_DIR;   // joana-estudio-d4 do commit 4040970 (o laboratorio-d4.sh extrai com git archive)
if (!D4 || !existsSync(join(D4, "rota/estudio-joana.ts"))) throw new Error("D4_DIR não aponta para joana-estudio-d4 (rode pelo laboratorio-d4.sh)");
const imp = (rel) => import(pathToFileURL(join(D4, rel)).href);
const { banco, ANA, linhaEntrega } = await imp("testes/apoio/banco.mjs");
const { pRevisor } = await imp("testes/apoio/assinar.mjs");
const { rotaEstudioJoana } = await imp("rota/estudio-joana.ts");
const { criarConferenciaCadastro } = await imp("rota/conferir-cadastro.ts");
const { criarAssinadorDeJwk } = await imp("rota/aprovacoes.ts");
const { ferramentasJoanaEstudio } = await imp("mcp/joana-estudio.ts");
const { CHAVE_TESTE } = await imp("testes/apoio/assinar.mjs");

const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync) || "playwright";
const { chromium } = await import(PW);
const CHROME = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".png": "image/png", ".css": "text/css", ".webmanifest": "application/manifest+json", ".json": "application/json", ".webm": "audio/webm" };
const WEBM = readFileSync(new URL("amostras/chrome-mediarecorder.webm", import.meta.url));
const sha = (x) => createHash("sha256").update(x).digest("hex");
const AUDIO = { dados: "data:audio/webm;base64," + WEBM.toString("base64"), hash: "sha256:" + sha(WEBM), duracao: 2 };

// ---- o D4 de verdade: banco descartável + rota HTTP + C-2 com chave FICTÍCIA + ferramentas da Joana ----
const b = banco();
const par = await webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const assinador = await criarAssinadorDeJwk(await webcrypto.subtle.exportKey("jwk", par.privateKey));
const conferencia = criarConferenciaCadastro(b.rpcAsync, CHAVE_TESTE);
const armazem = new Map();
const storage = { gravar: async (c, x) => void armazem.set(c, Uint8Array.from(x)), info: async (c) => (armazem.has(c) ? { tamanho: armazem.get(c).length } : null), ler: async (c) => armazem.get(c) };
const LOGINS = { "lab-ana": { id: ANA, nome: "Renato (laboratório)" } };
const chamadas = [];
const zf = new Proxy({}, { get: () => (..._a) => zf });
const joana = (() => { const regs = {};
  ferramentasJoanaEstudio((n, _d, _s, fn) => (regs[n] = fn), zf, b.rpcAsync, { criarTarefa: async (p) => b.js(`select public.pts_hml_joana('criar', $j$${JSON.stringify({ titulo: p.titulo, executor: p.executor, revisor: p.revisor, projeto: p.projeto, demanda: p.demanda, descricao: p.descricao })}$j$::jsonb)`) });
  return regs; })();
const r0 = b.rpc("incluir_revisor", pRevisor("teste", ANA)); assert.ok([201, 409].includes(r0.status), JSON.stringify(r0));

let srv, base, nav;
before(async () => {
  srv = createServer((q, r) => {
    const cam = decodeURIComponent(new URL(q.url, "http://x").pathname);
    const f = cam.startsWith("/joana-estudio-d4/") ? join(D4, cam.slice("/joana-estudio-d4/".length)) : join(RAIZ, cam);
    if (!(f.startsWith(RAIZ) || f.startsWith(D4)) || !existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "Content-Type": TIPOS[extname(f)] || "application/octet-stream" }); r.end(readFileSync(f));
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${srv.address().port}`;
  nav = await chromium.launch({ executablePath: CHROME });
});
after(async () => { await nav?.close(); srv?.close(); });

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, apikey, content-type", "access-control-allow-methods": "GET, POST, OPTIONS" };
async function abrir({ largura = 1366, altura = 800 } = {}) {
  const c = await nav.newContext({ viewport: { width: largura, height: altura } });
  await c.route((u) => !u.href.startsWith(base), async (r) => {
    const q = r.request(), u = new URL(q.url());
    if (!/supabase\.co$/.test(u.hostname)) return r.abort();
    const i = u.pathname.indexOf("/functions/v1/estudio-joana/");
    if (i >= 0) {   // a rota do D4 hospedada na função "estudio-joana" do Estúdio (como o encaixe do D8): é o código REAL do D4 que responde
      if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: CORS });
      const cam = u.pathname.slice(i + "/functions/v1/estudio-joana".length) + u.search, tok = String(q.headers().authorization || "").replace(/^Bearer /, "");
      chamadas.push([q.method(), cam.split("?")[0], q.headers().apikey ? "apikey" : "sem apikey"]);
      const x = await rotaEstudioJoana(q.method(), cam, q.postData() ?? null, LOGINS[tok] || null, b.rpcAsync, storage, conferencia, assinador);
      return r.fulfill({ status: x.status, headers: { ...CORS, "content-type": "application/json" }, body: JSON.stringify(x.corpo) });
    }
    if (u.pathname.includes("/rest/v1/projetos")) return r.fulfill({ json: [{ id: "teste", sigla: "TS", nome: "Projeto de teste (fictício)", codigo: "TST", versao: 3, cor: "#2f6bff", repo: "x/y", arquivo: "index.html", site: base + "/paineis/LEIA-ME.md", ordem: 1 }] });
    if (u.pathname.includes("/functions/v1/estudio-motor")) return r.fulfill({ json: { pedido: null, mensagens: [], versoes: [] } });
    if (u.pathname.includes("/rest/v1/")) return r.fulfill({ json: [] });
    return r.fulfill({ json: {} });
  });
  await c.addInitScript((id) => { if (window.top === window) sessionStorage.setItem("sol_sessao", JSON.stringify({ access_token: "lab-ana", user: { id, email: "comercial@rflogistica.com.br", user_metadata: {} } })); }, ANA);
  const p = await c.newPage(), erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  p.on("console", (m) => m.type() === "error" && !/net::ERR_FAILED|ERR_BLOCKED|status of 4\d\d/.test(m.text()) && erros.push(m.text()));
  await p.goto(base + "/index.html");
  await p.waitForFunction(() => window.EstudioPaineis && window.SOL_VISUAL && window.D6NoEstudio && window.DemandasNoEstudio);
  await p.waitForSelector("#devp", { state: "attached" });
  await p.evaluate(() => { if (document.body.classList.contains("semdev")) EstudioPaineis.reabrir("dev"); });
  await p.waitForSelector('#abas [data-a="d6"]'); await p.waitForTimeout(200);
  return { p, c, erros };
}
const png = (p, cor) => p.evaluate((cor) => { const c = document.createElement("canvas"); c.width = 400; c.height = 300; const g = c.getContext("2d");
  g.fillStyle = "#f4f6fb"; g.fillRect(0, 0, 400, 300); g.fillStyle = "#0a2a6b"; g.fillRect(0, 0, 400, 40); g.fillStyle = cor[0]; g.fillRect(40, 200, 140, 36);
  g.fillStyle = cor[1]; g.fillRect(230, 90, 140, 60); return c.toDataURL("image/png"); }, cor);
async function telaMarcada(p) {
  await p.click('#abas [data-a="d6"]');
  await p.waitForFunction(() => { const f = D6NoEstudio.quadro; return f && f.contentWindow && f.contentWindow.SolD6 && f.contentWindow.SolD6.pronto; }, null, { timeout: 15000 });
  const f = p.frames().find((x) => x.url().includes("prototipo/index.html"));
  const img = await png(p, ["#1e8e3e", "#e9ecf3"]);
  await p.evaluate((img) => D6NoEstudio.enviar({ tipo: "importar", dados: { imagem: img, projeto: "TST", versao: 3, metodo: "print" } }), img);
  await f.waitForFunction(() => SolD6.T.ativa && /^CAP-/.test(SolD6.T.ativa) && SolD6.r().estado.versoes.length > 0, null, { timeout: 8000 });
  const r = await f.evaluate((a) => { const T = SolD6.T, r = SolD6.r(), vid = r.estado.proposta;
    r.marcar(T.eu, vid, { tipo: "retangulo", cor: "#e53935", espessura: 4, pontos: [[40, 200], [180, 236]] });
    r.marcar(T.eu, vid, { tipo: "retangulo", cor: "#2f6bff", espessura: 4, pontos: [[230, 90], [370, 150]] });
    r.enviarMensagem(T.eu, { texto: "Áudio sobre a tela", audio: a });
    return { rev: T.ativa, vid }; }, AUDIO);
  return { f, ...r };
}
async function demandas(p) {
  await p.click('#abas [data-a="dem"]');
  await p.waitForFunction(() => { const q = DemandasNoEstudio.quadro; return q && q.contentWindow && q.contentWindow.SolDemandas && q.contentWindow.SolDemandas.pronto; }, null, { timeout: 20000 })
    .catch(async (e) => { throw new Error(e.message + " · tela das demandas: " + (await p.evaluate(() => { try { const d = DemandasNoEstudio.quadro.contentDocument; return "AVISO=" + (d.getElementById("aviso") || {}).textContent; } catch (x) { return String(x); } })) + " · toast: " + (await p.evaluate(() => (document.querySelector("#toast, .aviso, [role=status]") || {}).textContent || "")) + " · chamadas: " + JSON.stringify(chamadas.slice(-5))); });
  return p.frames().find((x) => x.url().includes("demandas/index.html"));
}
const estado = (q) => q.evaluate(() => { const d = SolDemandas.fluxo.demandas()[0]; return d ? d.estado : null; });
const diag = (q) => q.evaluate(() => { const d = SolDemandas.fluxo && SolDemandas.fluxo.demandas()[0]; return JSON.stringify({ estado: d && d.estado, aviso: document.getElementById("aviso").textContent, esperando: SolDemandas.esperando }); }).catch((e) => String(e));
// "Atualizar" lê o pedido no D4 agora; sem o botão (a página já sincronizou, p.ex. depois de a marcação avisar a ponte), sincroniza direto
const atualizar = async (q) => { if (await q.$("#btAtualizar")) await q.click("#btAtualizar"); else await q.evaluate(() => SolDemandas.sincronizarTodas()); await q.waitForTimeout(400); };
const conversa = (prot) => b.rpc("conversa", { protocolo: prot, leitor: "joana" });
const RESPOSTA = (n) => `Organizei a sua solicitação:\nTítulo: Botões da tela de teste no padrão da marca${n ? " (rodada " + n + ")" : ""}\nDescrição: Ajustar a cor do botão nº 1 e o fundo do bloco nº 2 (fictício).\nCritérios de aceite:\n1. Botão nº 1 na cor da marca\n2. Bloco nº 2 com fundo branco\nPrioridade: alta · destino sugerido: D7\nConfira e aprove na marcação.`;

// a demanda só nasce com a leitura das marcações registrada (SOL20-BOTAO-01): lê na própria tela e responde às dúvidas, se houver
const lerMarcas = async (p) => { if (await p.locator("#btLerAqui").count()) { await p.click("#btLerAqui"); await p.waitForTimeout(150); } while (await p.locator("#duvOps [data-op]").count()) { await p.click('#duvOps [data-op="0"]'); await p.waitForTimeout(150); } };
test("L01 D4 REAL (4040970) + SOL v15: os 8 passos em DUAS rodadas — pedido por demanda com hash dos bytes, Joana em texto, C-2 assinado pelo D4, guarda do Maestro, entrega na mesma revisão, correção e aceite", async () => {
  const { p, c, erros } = await abrir();
  const { f, rev } = await telaMarcada(p);
  const q = await demandas(p);
  const cx = await q.evaluate(() => ({ tipo: SolDemandas.cx.tipo, selo: document.getElementById("selo").textContent, tudo: document.getElementById("btTudo").hidden, kid: SolDemandas.cx.c2.kid }));
  assert.equal(cx.tipo, "real"); assert.match(cx.selo, /Conectado ao D4/); assert.equal(cx.tudo, true, "sem demonstração no modo real"); assert.equal(cx.kid, assinador.kid, "chave pública do C-2 do D4");
  // passos 1–4: demanda das observações, áudio da conversa da marcação + texto, envio à Joana pelo canal v5
  await q.click("#btNova"); await lerMarcas(q); await q.click("#btCriar");
  await q.click("[data-conv='0']"); await q.fill("#orTxt", "Os dois blocos marcados estão fora do padrão da marca."); await q.click("#btJoana");
  await q.waitForFunction(() => Object.keys(SolDemandas.prot || {}).length === 1, null, { timeout: 8000 });
  const prot = await q.evaluate(() => Object.values(SolDemandas.prot)[0]);
  const c0 = conversa(prot);
  assert.equal(c0.demanda_visual, "DV-001", "uma conversa por demanda (D4 v5)"); assert.ok(c0.revisao_visual.startsWith(rev + "@"), "revisão da marcação + hash da tela marcada: " + c0.revisao_visual);
  const ax = c0.eventos[0].anexos || [];
  assert.deepEqual(ax.map((a) => a.origem).sort(), ["audio", "imagem_marcada"], "imagem marcada + áudio subiram");
  assert.equal(ax.find((a) => a.origem === "audio").sha256, sha(WEBM), "INT-1: hash dos BYTES do áudio confere no D4");
  assert.equal(await estado(q), "rascunho");
  // a Joana responde primeiro com uma pergunta (conversa) e depois com a solicitação organizada (texto no formato combinado)
  await joana.estudio_responder({ protocolo: prot, texto: "Recebi. Vou organizar e já volto (fictício)." });
  await atualizar(q); assert.equal(await estado(q), "rascunho", "pergunta da Joana não organiza a demanda");
  // guarda do Maestro ANTES da aprovação: 428 no D4
  const sem = await joana.estudio_encaminhar({ protocolo: prot, titulo: "Botões da tela de teste", executor: "dev1-claude", revisor: "revisor-auto", hash_conteudo: "sha256:" + "0".repeat(64) }).then(() => "encaminhou", (e) => String(e.message));
  assert.notEqual(sem, "encaminhou", "o Maestro encaminhou sem aprovação");
  await joana.estudio_responder({ protocolo: prot, texto: RESPOSTA(0) });
  await atualizar(q);
  const org = await q.evaluate(() => { const d = SolDemandas.fluxo.demandas()[0]; return { e: d.estado, o: d.organizada }; });
  assert.equal(org.e, "organizada"); assert.equal(org.o.destino, "D7"); assert.equal(org.o.prioridade, "alta"); assert.equal(org.o.criterios.length, 2);
  // passo 5: aprovação no C-2 do D4 (recibo assinado pelo servidor, quem decide = id do login) e o evento entra no pedido
  await q.click("#btAprovar"); await q.waitForTimeout(500);
  const ap = await q.evaluate(async () => { const d = SolDemandas.fluxo.demandas()[0]; return { e: d.estado, por: d.aprovacao.recibo.evento.por, ok: (await SolDemandas.C2.conferirRecibo(d.aprovacao.recibo, SolDemandas.cx.c2.chavePublica)).ok, h: SolDemandas.fluxo.hashConteudo(d.id), pub: d.aprovacao.recibo.evento.publicacao_autorizada }; });
  assert.equal(ap.e, "aprovada"); assert.equal(ap.por, ANA); assert.equal(ap.ok, true); assert.equal(ap.pub, false);
  assert.ok(conversa(prot).eventos.some((e) => e.tipo === "aprovacao_visual"), "aprovação visual no pedido (evento do C-2)");
  // passo 6: o Maestro do D4 encaminha só com a aprovação DESTE conteúdo; a página recebe o evento
  const outro = await joana.estudio_encaminhar({ protocolo: prot, titulo: "Botões", executor: "dev1-claude", revisor: "revisor-auto", hash_conteudo: "sha256:" + "1".repeat(64) }).then(() => "encaminhou", (e) => String(e.message));
  assert.notEqual(outro, "encaminhou", "encaminhou com outro conteúdo");
  const t1 = await joana.estudio_encaminhar({ protocolo: prot, titulo: "Botões da tela de teste no padrão da marca", executor: "dev1-claude", revisor: "revisor-auto", hash_conteudo: ap.h });
  const o1 = b.emitir(t1.tarefa);
  await atualizar(q); assert.equal(await estado(q), "encaminhada");
  // passo 7: a equipe entrega (linha ENTREGA, só o commit); a tela entregue chega pela marcação (a pessoa traz o print) → MESMA revisão
  b.fase(o1.codigo, "conclusao", linhaEntrega("1".repeat(40)));
  await atualizar(q);
  assert.equal(await estado(q), "encaminhada", "sem a tela, a entrega espera"); assert.match(await q.evaluate(() => document.body.innerText), /Tela entregue/);
  const ent1 = Buffer.from((await png(p, ["#2f6bff", "#e9ecf3"])).split(",")[1], "base64");
  await q.setInputFiles("#arqTela", { name: "entrega-1.png", mimeType: "image/png", buffer: ent1 });
  await q.waitForFunction(() => SolDemandas.fluxo.demandas()[0].estado === "entregue", null, { timeout: 8000 });
  await f.waitForFunction((id) => SolD6.T.revs[id].estado.versoes.length === 2, rev, { timeout: 8000 });
  // passo 8: antes × depois por observação; correção com nota no C-2 do D4 → o pedido fica "correção solicitada"
  await q.click("#btComparar"); await q.waitForTimeout(300);
  assert.deepEqual(await q.evaluate(() => SolDemandas.fluxo.demandas()[0].comparacao.por_observacao.map((x) => x.mudou)), [true, false]);
  await q.fill("#nota", "O bloco nº 2 não mudou."); await q.click("#btCorrecao"); await q.waitForTimeout(500);
  assert.equal(await estado(q), "correcao_pedida");
  assert.equal(b.rpc("conversa", { protocolo: prot, solicitante: ANA }).situacao, "correcao_solicitada");
  // rodada 2: o Maestro passa (a última decisão é a correção do mesmo conteúdo); a nova tela entra na revisão pela marcação
  const t2 = await joana.estudio_encaminhar({ protocolo: prot, titulo: "Botões da tela de teste (rodada 2)", executor: "dev1-claude", revisor: "revisor-auto", hash_conteudo: ap.h, nova: true });
  const o2 = b.emitir(t2.tarefa); await atualizar(q); assert.equal(await estado(q), "encaminhada");
  const ent2 = await png(p, ["#2f6bff", "#ffffff"]);
  await p.evaluate(([img, rev]) => D6NoEstudio.enviar({ tipo: "entrega", dados: { revisao: rev, imagem: img, rotulo: "Tela da rodada 2 (importada na marcação)" } }), [ent2, rev]);
  await f.waitForFunction((id) => SolD6.T.revs[id].estado.versoes.length === 3, rev, { timeout: 8000 });
  b.fase(o2.codigo, "conclusao", linhaEntrega("2".repeat(40)));
  await p.waitForTimeout(500); if (await estado(q) !== "entregue") await atualizar(q);   // a marcação avisou a ponte: às vezes já sincronizou sozinha
  assert.equal(await estado(q), "entregue", "a rodada 2 não achou a tela nova da revisão");
  await q.click("#btComparar"); await q.waitForTimeout(300);
  assert.deepEqual(await q.evaluate(() => SolDemandas.fluxo.demandas()[0].comparacao.por_observacao.map((x) => x.mudou)), [true, true]);
  await q.click("#btAceitar"); await q.waitForTimeout(500);
  assert.equal(await estado(q), "aceita");
  // o histórico no SERVIDOR do D4: aprovação, correção e aceite, cadeia íntegra, nada publica
  const hist = await q.evaluate(async (rv) => { const h = await SolDemandas.cx.c2.historico({ projeto: "teste", revisao: rv }); return { ok: h.ok, tipos: (h.eventos || []).map((e) => e.tipo), cadeia: h.cadeia && h.cadeia.ok, pub: (h.eventos || []).some((e) => e.publicacao_autorizada) }; }, c0.revisao_visual);
  assert.deepEqual(hist.tipos, ["aprovacao", "pedido_correcao", "aceite_entrega"]); assert.equal(hist.cadeia, true); assert.equal(hist.pub, false);
  assert.equal(await f.evaluate((id) => SolD6.T.revs[id].conferirCadeia().ok, rev), true, "cadeia da revisão do D6");
  assert.ok(chamadas.every((x) => x[2] === "apikey"), "toda chamada leva a apikey do Estúdio, como o encaixe do D8");
  assert.deepEqual(erros, []); await c.close();
});

test("L02 o que fica no aparelho com o D4 real: recarregar a página e voltar às Demandas mantém a demanda, o protocolo e o recibo conferido", async () => {
  const { p, c, erros } = await abrir();
  const { rev } = await telaMarcada(p);
  let q = await demandas(p);
  await q.click("#btNova"); await lerMarcas(q); await q.click("#btCriar"); await q.fill("#orTxt", "Ajustar o bloco marcado ao padrão da marca."); await q.click("#btJoana");
  await q.waitForFunction(() => Object.keys(SolDemandas.prot || {}).length === 1, null, { timeout: 8000 }).catch(async () => { throw new Error("sem protocolo: " + (await diag(q))); });
  const prot = await q.evaluate(() => Object.values(SolDemandas.prot)[0]);
  await joana.estudio_responder({ protocolo: prot, texto: RESPOSTA(0) }); await atualizar(q);
  await q.click("#btAprovar"); await q.waitForTimeout(500); assert.equal(await estado(q), "aprovada");
  await p.reload();
  await p.waitForFunction(() => window.D6NoEstudio && window.DemandasNoEstudio);
  await p.evaluate(() => { if (document.body.classList.contains("semdev")) EstudioPaineis.reabrir("dev"); });
  await p.waitForSelector('#abas [data-a="d6"]'); await p.click('#abas [data-a="d6"]');
  await p.waitForFunction(() => { const f = D6NoEstudio.quadro; return f && f.contentWindow && f.contentWindow.SolD6 && f.contentWindow.SolD6.pronto; }, null, { timeout: 15000 });
  q = await demandas(p);
  await q.evaluate((id) => document.getElementById("revSel") && (document.getElementById("revSel").value = id, document.getElementById("revSel").dispatchEvent(new Event("change"))), rev);
  await q.waitForTimeout(500);
  const r = await q.evaluate(async () => { const d = SolDemandas.fluxo.demandas()[0]; return d && { e: d.estado, prot: d.protocolo, ok: (await SolDemandas.C2.conferirRecibo(d.aprovacao.recibo, SolDemandas.cx.c2.chavePublica)).ok }; });
  assert.ok(r, "a demanda sumiu depois de recarregar"); assert.equal(r.e, "aprovada"); assert.equal(r.prot, prot); assert.equal(r.ok, true);
  assert.deepEqual(erros, []); await c.close();
});
