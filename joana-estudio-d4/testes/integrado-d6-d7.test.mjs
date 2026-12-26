// D4 · Demanda nº 20 · etapa 8 (v5) — TESTE INTEGRADO com o código REAL do D6 e do D7 (lido dos commits dos donos com `git show`, só
// leitura, nada copiado para o repositório) sobre o D4 v5 de verdade: cliente + adaptador + rota HTTP + C-2 + guarda do Maestro + banco
// Postgres 16 descartável. Dados fictícios; nada sai da máquina; nenhum Motor.
//   D6 39ef4ca (claude/d6-etapa8-demandas): demandas/demandas-core.js (fluxo dos 8 passos e hash do conteúdo), c2/servidor-aprovacoes-
//      simulado.js (SÓ conferirRecibo, conferirHistoricoLocal e idemDe: o servidor aqui é o do D4), anexos/integridade-anexos.js (montar,
//      paraPedidoD4: o pedido da v14 com o hash dos BYTES — INT-1).
//   D7 280c991 (claude/d7-joana-estudio): paineis/estudio-joana.js (a VOLTA: bolhas da Joana/Maestro na conversa do Estúdio), com a IDA do
//      encaixe do D8 4cc3f05 (estudio-integrado/canal-d4/encaixe-sol/sol-canal-joana.js) carregando o cliente e o adaptador do D4 v5
//      DESTE ramo, no Chromium headless (Playwright). Sem Playwright/Chromium, a parte do D7 é pulada (e diz por quê).
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, extname } from "node:path";
import { createRequire } from "node:module";
import { createHash, webcrypto } from "node:crypto";
import { createServer } from "node:http";
import { banco, JOANA_MCP, ANA, CARLA, hex, linhaEntrega, CHAVE_TESTE } from "./apoio/banco.mjs";
import { pRevisor } from "./apoio/assinar.mjs";
import { rotaEstudioJoana } from "../rota/estudio-joana.ts";
import { criarConferenciaCadastro } from "../rota/conferir-cadastro.ts";
import { criarAssinadorDeJwk } from "../rota/aprovacoes.ts";
import { ferramentasJoanaEstudio } from "../mcp/joana-estudio.ts";
import { criarCliente } from "../nucleo/cliente-estudio.mjs";
import { criarCanalJoanaD4 } from "../adaptador/canal-joana-d4.mjs";

const RAIZ = new URL("../../", import.meta.url).pathname, D4DIR = new URL("../", import.meta.url).pathname;
const D6C = "39ef4ca", D7C = "280c991", D8C = "4cc3f05";
const GIT = process.env.D4_GIT || RAIZ;   // as mutações rodam numa cópia sem .git: apontam para o clone original (só leitura)
const git = (...a) => execFileSync("git", ["-C", GIT, ...a]);
const tem = (c) => { try { git("cat-file", "-e", c + "^{commit}"); return true; } catch { return false; } };
const faltaD6 = tem(D6C) ? false : `commit ${D6C} do D6 ausente (git fetch origin ${D6C})`;
const faltaD7 = !tem(D7C) || !tem(D8C) ? `commits ${D7C} (D7) / ${D8C} (D8) ausentes` : false;
// o conteúdo é o do dono, byte a byte (o blob do git confere)
const doDono = (c, rel) => { const x = git("show", `${c}:${rel}`); assert.equal(execFileSync("git", ["hash-object", "--stdin"], { input: x }).toString().trim(), git("rev-parse", `${c}:${rel}`).toString().trim()); return x; };
const pasta = mkdtempSync(join(tmpdir(), "d4-integrado-"));
const doD6 = (rel) => { const f = join(pasta, "d6", rel); if (!existsSync(f)) { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, doDono(D6C, rel)); } return f; };
let DC, C2, IA;
if (!faltaD6) {
  for (const f of ["aprovacao-visual/prototipo/aprovacao-core.js", "aprovacao-visual/anexos/integridade-anexos.js", "aprovacao-visual/demandas/demandas-core.js"]) doD6(f);
  const req = createRequire(import.meta.url);
  IA = req(doD6("aprovacao-visual/anexos/integridade-anexos.js"));
  DC = req(doD6("aprovacao-visual/demandas/demandas-core.js"));
  C2 = req(doD6("aprovacao-visual/demandas/c2/servidor-aprovacoes-simulado.js"));
}

const b = banco();
const sha = (x) => createHash("sha256").update(x).digest("hex"), H = (t) => "sha256:" + sha(t);
// PNG 2×2 VÁLIDO (o integridade-anexos do D6 recusa PNG cortado) — o mesmo das sondas do D5
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP8z8Dwn4GBgYGJgYGBAQAh9gIDXb5NAQAAAABJRU5ErkJggg==", "base64");
const du = (t, x) => `data:${t};base64,${Buffer.from(x).toString("base64")}`;
const par = await webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);   // chave FICTÍCIA do servidor
const assinador = await criarAssinadorDeJwk(await webcrypto.subtle.exportKey("jwk", par.privateKey));
const conferencia = criarConferenciaCadastro(b.rpcAsync, CHAVE_TESTE);
const armazem = new Map();
const storage = { gravar: async (c, x) => void armazem.set(c, Uint8Array.from(x)), info: async (c) => (armazem.has(c) ? { tamanho: armazem.get(c).length } : null), ler: async (c) => armazem.get(c) };
const http = (quem) => async (m, cam, corpo) => { const r = await rotaEstudioJoana(m, cam, corpo === undefined ? null : JSON.stringify(corpo), { id: quem, nome: "Fictícia" }, b.rpcAsync, storage, conferencia, assinador); return { status: r.status, j: r.corpo }; };
const mem = () => { const m = new Map(); return { ler: (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), pôr: (k, v) => (v === null ? m.delete(k) : m.set(k, JSON.stringify(v))) }; };
function aparelho(quem, { nova } = {}) {   // nova: "+ Nova" já tocado — abre pedido novo em vez de continuar a conversa que a pessoa tem no servidor (V-2)
  const guarda = mem(); if (nova) guarda.pôr(`joana_nova:${quem}:teste`, "2026-01-01T00:00:00.000Z");
  const cliente = criarCliente({ chamar: http(quem), guarda, aleatorio: (n) => webcrypto.getRandomValues(new Uint8Array(n)) });
  return { cliente, canal: criarCanalJoanaD4({ cliente, guarda, lerAnexo: async () => null }) };
}
const zf = new Proxy({}, { get: () => (..._a) => zf });
const joana = (() => { const regs = {}, criadas = [];
  ferramentasJoanaEstudio((n, _d, _s, fn) => (regs[n] = fn), zf, b.rpcAsync, { loginMcp: JOANA_MCP, criarTarefa: async (p) => { criadas.push(p);
    return b.js(`select public.pts_hml_joana('criar', $j$${JSON.stringify({ titulo: p.titulo, executor: p.executor, revisor: p.revisor, projeto: p.projeto, demanda: p.demanda, descricao: p.descricao })}$j$::jsonb)`); } });
  return { ...regs, criadas }; })();
const ORG = { titulo: "Botão Novo agendamento fora do padrão", descricao: "Ajustar a cor e o contorno do botão marcado (fictício).",
  criterios: ["Cor da marca no botão", "Contorno de 1 px"], prioridade: "normal", destino: "D6" };
let revisorPronto = false;
const garantirRevisora = () => { if (!revisorPronto) { const r = b.rpc("incluir_revisor", pRevisor("teste", ANA)); assert.ok([201, 409].includes(r.status)); revisorPronto = true; } };

function novoFluxo() {
  const rev = "REV-" + hex(6).toUpperCase();
  const fluxo = DC.criarFluxo({ id: "FLX-" + hex(6), projeto: "teste", revisao: rev, participantes: { [ANA]: "revisor", [CARLA]: "desenvolvedor" } });
  const d = fluxo.criarDemanda(ANA, { versao: "V-1", hash_versao: "sha256:" + sha(PNG), observacoes: [
    { n: 1, marcacao: "M-1", caixa: { x0: 10, y0: 10, x1: 60, y1: 40 } }, { n: 2, marcacao: "M-2", caixa: { x0: 100, y0: 10, x1: 160, y1: 40 } }] });
  fluxo.orientar(ANA, d.id, { texto: "Botões da agenda fora do padrão da marca." });
  return { fluxo, d, rev };
}
const decidir = async (cli, { fluxo, d, rev }, tipo, extra = {}) => {
  const h = fluxo.hashConteudo(d.id), base = tipo === "aprovacao" ? h : d.entrega?.versao_entregue.hash || h;
  return cli.registrarAprovacao({ idem: C2.idemDe(ANA, tipo, d.id, base), tipo, projeto: "teste", revisao: rev, demanda: d.id, protocolo: d.protocolo || null,
    hash_conteudo: h, versao: { marcada: d.hash_versao, ...(d.entrega ? { entregue: d.entrega.versao_entregue.hash } : {}) }, ...extra });
};

test("I01 [D6 39ef4ca + D4 v5] os 8 passos da etapa 8: pedido por demanda, Joana organiza, aprovação no C-2 (recibo do D4 conferido pelo D6), Maestro com guarda, entrega, correção (rodada 2) e aceite", { skip: faltaD6 }, async () => {
  garantirRevisora();
  const ana = aparelho(ANA), F = novoFluxo(), { fluxo, d } = F;
  // passo 4: a demanda vai à Joana pelo canal do D4 — UMA conversa por demanda; o anexo leva o hash dos BYTES (INT-1, §3.4 item 2)
  const ped = DC.paraPedidoCanal(d, { imagemMarcada: du("image/png", PNG), hashOriginal: d.hash_versao });
  ped.anexos[0].hash = "sha256:" + sha(PNG);
  const env = await ana.canal.enviar({ projeto: "teste", pessoa: ANA, revisao: F.rev, demanda: d.id, texto: "", d6: { pedido: ped }, chave: "dem-" + d.id + "-" + hex(6) });
  const c0 = b.rpc("conversa", { protocolo: env.protocolo, leitor: "joana" });
  assert.equal(c0.demanda_visual, d.id); assert.match(c0.eventos[0].texto, /\[DEMANDA VISUAL DV-001\]/);
  assert.equal(c0.eventos[0].anexos[0].sha256, sha(PNG)); assert.equal(c0.eventos[0].anexos[0].origem, "imagem_marcada");
  await joana.estudio_responder({ protocolo: env.protocolo, texto: "Organizei a sua solicitação: " + ORG.titulo + " (resposta FIXA do teste, não é a Joana)." });
  fluxo.organizar("joana", d.id, ORG, { protocolo: env.protocolo });
  // passo 5: aprovação registrada no SERVIDOR; o aparelho confere o recibo com a chave pública do D4 usando o código do D6
  const chave = (await ana.cliente.chaveAprovacoes()).chave;
  const ap = await decidir(ana.cliente, F, "aprovacao"); assert.equal(ap.status, 201, JSON.stringify(ap));
  assert.deepEqual(await C2.conferirRecibo(ap.recibo, chave), { ok: true });
  fluxo.aprovar(ANA, d.id, { hash_conteudo: fluxo.hashConteudo(d.id), recibo: ap.recibo });
  const ap2 = await decidir(ana.cliente, F, "aprovacao"); assert.equal(ap2.status, 200); assert.equal(ap2.recibo.evento.hash, ap.recibo.evento.hash);   // segundo toque
  // passo 6: o Maestro (estudio_encaminhar da Joana) só encaminha com a aprovação DESTE conteúdo
  const t1 = await joana.estudio_encaminhar({ protocolo: env.protocolo, titulo: ORG.titulo, executor: "dev1-claude", revisor: "revisor-auto", hash_conteudo: fluxo.hashConteudo(d.id) });
  fluxo.encaminhar("maestro", d.id, { protocolo: env.protocolo, destino: "D6", recibo_conferido: ap.recibo.evento.hash });
  // passo 7: a equipe entrega (linha ENTREGA com commit) e o pedido mostra a entrega
  const o1 = b.emitir(t1.tarefa); b.fase(o1.codigo, "conclusao", linhaEntrega("1".repeat(40)));
  assert.equal(b.rpc("conversa", { protocolo: env.protocolo, solicitante: ANA }).situacao, "entregue");
  fluxo.retornar("equipe", d.id, { tipo: "entrega", texto: "entrega parcial", commit: "1".repeat(40), versao_entregue: { hash: H("tela entregue 1") } });
  // passo 8: antes × depois; correção pedida (com nota e versão entregue) registrada no servidor
  fluxo.comparar(ANA, d.id, { comparacao: { alteracoes: [{ id: "A1", tipo: "cor", caixa: { x: 20, y: 15, w: 5, h: 5 } }], alteradoPct: 1 }, antes: d.hash_versao, depois: H("tela entregue 1") });
  const semNota = await decidir(ana.cliente, F, "pedido_correcao"); assert.equal(semNota.status, 422);
  const pc = await decidir(ana.cliente, F, "pedido_correcao", { nota: "A observação nº 2 não mudou." }); assert.equal(pc.status, 201);
  fluxo.concluir(ANA, d.id, "pedir_correcao", { nota: "A observação nº 2 não mudou.", recibo: pc.recibo });
  assert.equal(b.rpc("conversa", { protocolo: env.protocolo, solicitante: ANA }).situacao, "correcao_solicitada");
  // rodada 2: a guarda deixa passar (a última decisão é a correção do MESMO conteúdo)
  const t2 = await joana.estudio_encaminhar({ protocolo: env.protocolo, titulo: ORG.titulo + " (rodada 2)", executor: "dev1-claude", revisor: "revisor-auto", hash_conteudo: fluxo.hashConteudo(d.id), nova: true });
  assert.notEqual(t2.tarefa, t1.tarefa);
  fluxo.encaminhar("maestro", d.id, { protocolo: env.protocolo, destino: "D6" }); assert.equal(fluxo.demanda(d.id).encaminhamento.rodada, 2);
  const o2 = b.emitir(t2.tarefa); b.fase(o2.codigo, "conclusao", linhaEntrega("2".repeat(40)));
  fluxo.retornar("equipe", d.id, { tipo: "entrega", texto: "entrega completa", commit: "2".repeat(40), versao_entregue: { hash: H("tela entregue 2") } });
  fluxo.comparar(ANA, d.id, { comparacao: { alteracoes: [{ id: "A1", tipo: "cor", caixa: { x: 20, y: 15, w: 5, h: 5 } }, { id: "A2", tipo: "borda", caixa: { x: 110, y: 15, w: 5, h: 5 } }], alteradoPct: 2 }, antes: d.hash_versao, depois: H("tela entregue 2") });
  const ac = await decidir(ana.cliente, F, "aceite_entrega"); assert.equal(ac.status, 201);
  fluxo.concluir(ANA, d.id, "aceitar", { recibo: ac.recibo });
  // o histórico LOCAL do D6 confere com os recibos do servidor do D4 (fecha o C-3); cadeias íntegras dos dois lados
  assert.deepEqual(await C2.conferirHistoricoLocal(fluxo.exportar(), chave), { ok: true, problemas: [] });
  assert.equal(fluxo.conferirCadeia().ok, true);
  const hist = await ana.cliente.historicoAprovacoes("teste", F.rev);
  assert.equal(hist.cadeia.ok, true); assert.deepEqual(hist.eventos.map((e) => e.tipo), ["aprovacao", "pedido_correcao", "aceite_entrega"]);
  for (const r of hist.recibos) assert.deepEqual(await C2.conferirRecibo(r, chave), { ok: true });
  assert.ok(hist.eventos.every((e) => e.publicacao_autorizada === false && e.por === ANA));
  // a conversa DESTA demanda, pelo adaptador (o que o solicitante vê)
  const nov = await ana.canal.novidades({ projeto: "teste", pessoa: ANA, demanda: d.id });
  const tipos = new Set(nov.map((m) => m.tipo));
  for (const t of ["resposta_joana", "aprovacao_visual", "encaminhado", "entrega", "correcao_solicitada"]) assert.ok(tipos.has(t), "faltou " + t + ": " + [...tipos]);
  assert.ok(nov.every((m) => m.protocolo === env.protocolo));
  assert.throws(() => fluxo.publicar(), (e) => e.codigo === 423);
});

test("I02 [D6 U05 no servidor] editar depois de aprovar derruba a aprovação no D6 e o Maestro do D4 recusa o conteúdo novo (409), sem criar tarefa", { skip: faltaD6 }, async () => {
  garantirRevisora();
  const ana = aparelho(ANA), F = novoFluxo(), { fluxo, d } = F;
  const env = await ana.canal.enviar({ projeto: "teste", pessoa: ANA, revisao: F.rev, demanda: d.id, texto: DC.paraPedidoCanal(d).texto, chave: "u05-" + hex(8) });
  fluxo.organizar("joana", d.id, ORG, { protocolo: env.protocolo });
  const sem = await joana.estudio_encaminhar({ protocolo: env.protocolo, titulo: ORG.titulo, executor: "dev1-claude", revisor: "revisor-auto", hash_conteudo: fluxo.hashConteudo(d.id) }).then(() => "encaminhou", (e) => e.message);
  assert.match(sem, /sem aprovação registrada/);                                                                          // critério 1
  const ap = await decidir(ana.cliente, F, "aprovacao"); fluxo.aprovar(ANA, d.id, { hash_conteudo: fluxo.hashConteudo(d.id), recibo: ap.recibo });
  fluxo.editar(ANA, d.id, { prioridade: "urgente" });
  assert.equal(fluxo.demanda(d.id).aprovacao, null);
  const n = joana.criadas.length;
  const r = await joana.estudio_encaminhar({ protocolo: env.protocolo, titulo: ORG.titulo, executor: "dev1-claude", revisor: "revisor-auto", hash_conteudo: fluxo.hashConteudo(d.id) }).then(() => "encaminhou", (e) => e.message);
  assert.match(r, /outro conteúdo/); assert.equal(joana.criadas.length, n);                                                   // critério 2
  // a desenvolvedora (Carla) não decide no servidor, mesmo que a página mostrasse o botão (critério 3)
  const carla = aparelho(CARLA);
  assert.equal((await carla.cliente.registrarAprovacao({ idem: C2.idemDe(CARLA, "aprovacao", d.id, fluxo.hashConteudo(d.id)), tipo: "aprovacao", projeto: "teste", revisao: F.rev,
    demanda: d.id, hash_conteudo: fluxo.hashConteudo(d.id), versao: { marcada: d.hash_versao } })).status, 403);
});

test("I03 [INT-1 · D6 integridade-anexos 39ef4ca] pedido montado pela v14 (hash dos BYTES) é aceito; o hash antigo (texto do data URL) é 409; o servidor grava o mesmo SHA-256", { skip: faltaD6 }, async () => {
  const ana = aparelho(ANA, { nova: true });
  const p = await IA.montar({ projeto: "teste", versao: "3", autor: "ana", texto: "pedido com print (fictício)", itens: [{ papel: "print", dados: du("image/png", PNG) }] });
  const ped = IA.paraPedidoD4(p);
  assert.equal(ped.anexos[0].hash, "sha256:" + sha(PNG));                                                                  // o D6 manda o hash dos bytes
  const r = await ana.canal.enviar({ projeto: "teste", pessoa: ANA, texto: "Pedido da captura v14 (fictício) " + hex(4), d6: { pedido: ped }, chave: "int1-" + hex(8) });
  assert.equal(b.rpc("conversa", { protocolo: r.protocolo, leitor: "joana" }).eventos[0].anexos[0].sha256, sha(PNG));
  const antigo = { ...ped, anexos: ped.anexos.map((a) => ({ ...a, hash: "sha256:" + sha(a.dados) })) };                      // critério da 1922bd5
  await assert.rejects(ana.canal.enviar({ projeto: "teste", pessoa: ANA, texto: "pedido com hash antigo", d6: { pedido: antigo }, chave: "int1-" + hex(8) }), (e) => e.codigo === 409);
  const img = du("image/png", PNG);
  assert.equal(await IA.hashD6(img), "sha256:" + sha(PNG));
  const m = await ana.canal.enviar({ projeto: "teste", pessoa: ANA, texto: "Mensagem da marcação v14 (fictícia) " + hex(4), chave: "int1-" + hex(8),
    d6: { mensagem: { mensagem: "m1", texto: "ajuste", imagem: img, hash_marcada: await IA.hashD6(img) } } });
  assert.match(m.protocolo, /^DEM-/);
});

// ---------------------------------------------------------------- D7 (volta) + encaixe do D8 (ida) no navegador, sobre o D4 v5
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const faltaNav = faltaD7 || (!PW ? "Playwright ausente" : false);

test("I04 [D7 280c991 + D8 4cc3f05] a IDA (encaixe do D8) usa o adaptador v5 deste ramo e a VOLTA (painel do D7) desenha a aprovação, o encaminhamento e a entrega como bolhas da Joana; nada vai ao Motor", { skip: faltaNav }, async (t) => {
  garantirRevisora();
  const encaixe = doDono(D8C, "estudio-integrado/canal-d4/encaixe-sol/sol-canal-joana.js"), painel = doDono(D7C, "paineis/estudio-joana.js");
  const token = "x." + Buffer.from(JSON.stringify({ sub: ANA })).toString("base64url") + ".y";
  const pagina = `<!doctype html><meta charset="utf-8"><div id="fio"></div>
<script>var E = { projeto: { id: "teste" }, vista: "conversa" }, sessao = { access_token: ${JSON.stringify(token)}, user: { id: ${JSON.stringify(ANA)} } }, demo = false,
  FUNC = location.origin + "/functions/v1", CONFIG = { anon: "anon-ficticia" };
function bolha(de, texto, o) { const d = document.createElement("div"); d.className = "bolha " + (o && o.cls || ""); d.textContent = texto; d.dataset.rota = o && o.rota || ""; document.getElementById("fio").append(d); return d; }
function desenharMsgs() {}</script>
<script src="/encaixe.js" data-ligado="1" data-d4="/d4/" data-rota="estudio-joana"></script>
<script src="/painel.js"></script>`;
  const motor = [];
  const srv = createServer(async (q, r) => {
    const u = new URL(q.url, "http://x"), cam = decodeURIComponent(u.pathname);
    const envia = (st, tipo, corpo) => { r.writeHead(st, { "Content-Type": tipo, "Cache-Control": "no-store" }); r.end(corpo); };
    if (cam === "/") return envia(200, "text/html; charset=utf-8", pagina);
    if (cam === "/encaixe.js") return envia(200, "text/javascript", encaixe);
    if (cam === "/painel.js") return envia(200, "text/javascript", painel);
    if (cam.startsWith("/d4/")) { const f = join(D4DIR, cam.slice(4)); if (!f.startsWith(D4DIR) || !existsSync(f) || ![".mjs"].includes(extname(f))) return envia(404, "text/plain", ""); return envia(200, "text/javascript", readFileSync(f)); }
    if (cam.includes("estudio-motor")) { motor.push(cam); return envia(500, "application/json", "{}"); }
    const pref = "/functions/v1/estudio-joana";
    if (cam.startsWith(pref)) {
      let corpo = ""; for await (const c of q) corpo += c;
      const auth = String(q.headers.authorization || "");
      const quem = auth === "Bearer " + token ? { id: ANA, nome: "Ana Fictícia" } : null;
      const x = await rotaEstudioJoana(q.method, cam.slice(pref.length) + u.search, q.method === "POST" ? corpo : null, quem, b.rpcAsync, storage, conferencia, assinador);
      return envia(x.status, "application/json", JSON.stringify(x.corpo));
    }
    envia(404, "text/plain", "");
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const { chromium } = await import(PW);
  const CHROME = process.env.CHROME || ["/usr/bin/google-chrome", "/opt/pw-browsers/chromium"].find(existsSync);
  let nav;
  try { nav = await chromium.launch(CHROME && CHROME.endsWith("google-chrome") ? { executablePath: CHROME } : {}); }
  catch (e) { srv.close(); t.skip("Chromium indisponível: " + e.message); return; }
  try {
    const p = await nav.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
    await p.goto(`http://127.0.0.1:${srv.address().port}/`);
    await p.waitForFunction(() => window.SolCanalJoana && window.EstudioJoana, null, { timeout: 15000 });
    await p.evaluate(() => SolCanalJoana.pronto);
    // IDA: o encaixe do D8 manda pelo adaptador v5 deste ramo (pedido sem demanda visual = conversa por pessoa e projeto, como antes)
    const ida = await p.evaluate(() => SolCanalJoana.enviar({ projeto: "teste", texto: "Pedido pela conversa do Estúdio (fictício, D7)", token: sessao.access_token, func: FUNC, anon: CONFIG.anon }));
    assert.equal(ida.ok, true, JSON.stringify(ida)); assert.match(ida.protocolo, /^DEM-/);
    // Joana responde, o Renato aprova (C-2) e o Maestro encaminha com a guarda — tudo pelo D4 v5 de verdade
    await joana.estudio_responder({ protocolo: ida.protocolo, texto: "Resposta FIXA do teste (não é a Joana): recebido." });
    const dv = "DV-8" + String(Math.floor(Math.random() * 90) + 10), hc = H("conteudo D7 " + dv), ana = aparelho(ANA);
    const ap = await ana.cliente.registrarAprovacao({ idem: "apv-" + hex(24), tipo: "aprovacao", projeto: "teste", revisao: "REV-D7", demanda: dv, protocolo: ida.protocolo, hash_conteudo: hc, versao: { marcada: H("m") } });
    assert.equal(ap.status, 201, JSON.stringify(ap));
    const tf = await joana.estudio_encaminhar({ protocolo: ida.protocolo, titulo: "Pedido do D7 (fictício)", executor: "dev1-claude", revisor: "revisor-auto", hash_conteudo: hc });
    const o = b.emitir(tf.tarefa); b.fase(o.codigo, "conclusao", linhaEntrega("7".repeat(40)));
    // VOLTA: o painel do D7 lê pelo encaixe e desenha as bolhas
    const entraram = await p.evaluate(() => EstudioJoana.buscar());
    const tipos = entraram.map((m) => m.tipo);
    for (const x of ["resposta_joana", "aprovacao_visual", "encaminhado", "entrega"]) assert.ok(tipos.includes(x), "faltou " + x + ": " + tipos);
    const bolhas = await p.evaluate(() => [...document.querySelectorAll("#fio [data-joana-id]")].map((d) => d.textContent));
    assert.equal(bolhas.length, entraram.length);
    assert.ok(bolhas.some((x) => /Aprovação visual registrada .*Não autoriza publicação/.test(x)));
    assert.equal((await p.evaluate(() => EstudioJoana.buscar())).length, 0);                                  // a segunda leitura não repete
    assert.deepEqual(motor, []); assert.deepEqual(erros, []);
  } finally { await nav.close(); srv.close(); }
});
