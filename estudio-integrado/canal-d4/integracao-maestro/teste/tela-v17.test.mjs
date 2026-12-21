// D8 · integração ponta a ponta NA TELA da SOL v17 candidata (D7 @bbe6bb0; antes @5e12400): o Renato pede pela conversa do Estúdio, a Joana recebe e
// identifica, o Maestro (D1 @040253f) escolhe quem está disponível, o desenvolvedor e o auditor (simulados) registram as fases na Central
// do laboratório, e o resultado volta para a MESMA conversa, onde o Renato aprova. Tudo de verdade, menos as pessoas e os agentes:
//   página = index.html da v17 tal como está no commit (encaixe do D8 e cliente do D4 que o próprio D7 conferiu em J-00), sem troca de texto;
//   rota   = rota HTTP do D4 v4 atrás do anfitrião do D8; banco = estudio_joana/4 + Central no Postgres 16 DESCARTÁVEL;
//   Joana  = ferramentas MCP do D4 v4 (caixa, pedido, responder, encaminhar) chamadas pela ponte; Maestro = módulos do D1 importados do commit.
// SIMULADO: autorizações (Registro, canal e janela do D1 e do D3), assinatura da ordem, trabalho dos agentes, commits. Supabase interceptado; Motor só contado.
// Rodar: bash estudio-integrado/canal-d4/integracao-maestro/bin/rodar-integracao.sh
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { bancoPsql, Pessoas, ORIGEM } from "../../teste/apoio.mjs";
import { laboratorioMaestro } from "../laboratorio-maestro.mjs";

const RAIZ = resolve(new URL("../../../..", import.meta.url).pathname);
const V17 = process.env.D8_V17 || "bbe6bb0", WT = process.env.D8_WT_V17 || `/tmp/d8-wt-v17-${V17}`;
const IMG = process.env.D8_IMG || null;
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".png": "image/png", ".css": "text/css", ".webmanifest": "application/manifest+json", ".json": "application/json" };
let srv, base, nav, X, prot, commit, ordemAud, aparelho = null;
const chamadas = { motor: [], joana: 0 };

before(async () => {
  if (!existsSync(join(WT, "index.html"))) execFileSync("git", ["-C", RAIZ, "worktree", "add", "-q", "--detach", WT, V17]);
  assert.equal(execFileSync("git", ["-C", WT, "rev-parse", "--short=7", "HEAD"]).toString().trim(), V17.slice(0, 7));
  X = await laboratorioMaestro(bancoPsql());
  srv = createServer((q, r) => {
    const cam = decodeURIComponent(new URL(q.url, "http://x").pathname), f = join(WT, cam);
    if (!f.startsWith(WT) || !existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "Content-Type": TIPOS[extname(cam)] || "application/octet-stream", "Cache-Control": "no-store" }); r.end(readFileSync(f));
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${srv.address().port}`;
  const req = createRequire(import.meta.url);
  let pw; try { pw = req("playwright"); } catch { pw = await import(["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync)); }
  nav = await pw.chromium.launch();
});
after(async () => { await aparelho?.close(); await nav?.close(); srv?.close(); });

/** a tela da v17 com o Renato logado (usuário renato.couto: o único para quem o index publicado liga o canal), sempre no MESMO aparelho
 *  (contexto do navegador): o adaptador do D4 guarda ali a conversa aberta, e é isso que faz a 2ª mensagem entrar no mesmo protocolo */
async function tela() {
  const novo = !aparelho;
  const ctx = aparelho || (aparelho = await nav.newContext({ viewport: { width: 1400, height: 860 }, serviceWorkers: "block" }));
  const p = await ctx.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
  if (novo) await ctx.route((x) => !x.href.startsWith(base), async (rt) => {
    const q = rt.request(), url = new URL(q.url());
    if (!url.hostname.endsWith(".supabase.co")) return rt.abort();
    const m = /^\/functions\/v1\/estudio-joana(\/estudio\/v1\/.*)$/.exec(url.pathname);
    if (m) { chamadas.joana++;
      const x = await X.L.atender({ metodo: q.method(), url: m[1] + url.search, cabecalhos: { ...q.headers(), origin: ORIGEM }, corpo: q.postData() });
      return rt.fulfill({ status: x.status, headers: { ...x.cabecalhos, "access-control-allow-origin": "*" }, body: JSON.stringify(x.corpo) }); }
    if (url.pathname === "/functions/v1/estudio-motor") {
      const b = (() => { try { return JSON.parse(q.postData() || "{}"); } catch (_) { return {}; } })();
      if (b.acao !== "abrir") chamadas.motor.push(b);
      return rt.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b.acao === "abrir" ? { pedido: null, mensagens: [], versoes: [] } : { pedido: { etapa: 2 } }) });
    }
    if (url.pathname.startsWith("/rest/v1/projetos")) return rt.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([{ id: "teste", nome: "Projeto interno de teste (fictício)", codigo: "TST", sigla: "TS", cor: "#334155", ativo: true, ordem: 1 }]) });
    return rt.fulfill({ status: 200, contentType: "application/json", body: url.pathname.startsWith("/rest/") ? "[]" : "{}" });
  });
  const id = Pessoas.PESSOAS.renato, token = X.L.sessoes.entrar("renato", "Renato (fictício)");
  if (novo) await ctx.addInitScript((s) => { if (!sessionStorage.getItem("__sessao_teste")) { sessionStorage.setItem("sol_sessao", s); sessionStorage.setItem("__sessao_teste", "1"); } },
    JSON.stringify({ access_token: token, user: { id, email: "renato.couto@teste.invalid", user_metadata: { usuario: "renato.couto", nome: "Renato" } } }));
  await p.goto(`${base}/index.html`);
  await p.waitForFunction(() => typeof E !== "undefined" && E.projeto && document.getElementById("txt"), null, { timeout: 20000 });
  await p.waitForFunction(() => window.SolCanalJoana && SolCanalJoana.decidir({ ia: "auto", projeto: "teste", token: "x" }), null, { timeout: 20000 });
  return { p, ctx: { close: () => p.close() }, erros };
}
const escrever = async (p, t) => { await p.fill("#txt", t); await p.click("#btEnv"); };
async function bolhasJoana(p, espera) {
  await p.evaluate(() => EstudioJoana.buscar());
  if (espera) await p.waitForFunction((t) => [...document.querySelectorAll(".m.joana .corpo")].some((d) => d.textContent.includes(t)), espera, { timeout: 15000 }).catch(() => {});
  return p.evaluate(() => [...document.querySelectorAll(".m.joana .corpo")].map((d) => d.textContent));
}
const foto = async (p, nome) => { if (IMG) { mkdirSync(IMG, { recursive: true }); await p.screenshot({ path: join(IMG, nome) }); } };

test("T-01 [passo 1] o Renato envia a demanda pela conversa da v17: vira DEM pela rota do D4 (Joana é o destino padrão); nada ao Motor", async () => {
  const { p, ctx, erros } = await tela();
  assert.equal(await p.evaluate(() => EstudioDia.estado().destino), "joana");
  await escrever(p, "Preciso de um relatório semanal de entregas do projeto de teste, com o total por agente.");
  await p.waitForFunction(() => /protocolo DEM-\d{8}-[0-9A-Z]{8}/.test(document.getElementById("fio").textContent), null, { timeout: 15000 });
  prot = (await p.textContent("#fio")).match(/DEM-\d{8}-[0-9A-Z]{8}/g).pop();
  assert.equal(chamadas.motor.length, 0); assert.deepEqual(erros, []); await ctx.close();
});

test("T-02 [passos 2–5] a ponte: Joana recebe e identifica, o Maestro consulta a disponibilidade e encaminha ao D1; a conversa mostra os dois avisos", async () => {
  const r = await X.ponte.ciclo();
  assert.deepEqual(r.novas.map((n) => [n.protocolo, n.area]), [[prot, "sql"]]);
  assert.deepEqual(r.disponiveis.sort(), ["desenvolvedor-3", "dev1-claude"]);
  assert.equal(r.emitidas.length, 1); assert.equal(r.emitidas[0].agente, "dev1-claude"); assert.equal(r.emitidas[0].tipo, "executar");
  const { p, ctx, erros } = await tela();
  const b = await bolhasJoana(p, "O Maestro encaminhou");
  assert.ok(b.some((t) => t.startsWith(`Recebi o seu pedido ${prot}`)), JSON.stringify(b));
  assert.ok(b.some((t) => t.startsWith("O Maestro encaminhou o seu pedido a D1")), JSON.stringify(b));
  await foto(p, "t02-encaminhado.png"); assert.deepEqual(erros, []); await ctx.close();
});

test("T-03 [passos 6–7] o D1 registra início e conclusão com ENTREGA; o Maestro abre a auditoria para o D3, que aprova vinculado à ordem e ao commit", async () => {
  const exec = X.registro.find((x) => x.tipo === "ordem" && x.agente === "dev1-claude");
  // FS-5: a entrega vai para o ramo da própria ordem (entrega/<código>)
  await X.dev.iniciar(exec.ordem); ({ commit } = await X.dev.concluir(exec.ordem));
  const r = await X.ponte.ciclo();
  assert.equal(r.emitidas.length, 1); assert.equal(r.emitidas[0].agente, "desenvolvedor-3"); assert.equal(r.emitidas[0].tipo, "auditar");
  ordemAud = r.emitidas[0].ordem;
  await X.dev.auditar(ordemAud, "APROVADO", commit);
  const r2 = await X.ponte.ciclo();
  assert.equal(r2.demandas.find((d) => d.protocolo === prot).situacao, "aprovada_pelo_auditor");
});

test("T-04 [passo 8] o resultado chega à conversa para aprovação; APROVO escrito na tela NÃO encerra (FS-9); a aprovação do Renato na PTS encerra e volta à conversa", async () => {
  const { p, ctx, erros } = await tela(), c7 = commit.slice(0, 7);
  const b = await bolhasJoana(p, "Pronto para a sua aprovação");
  const tarefa = X.ponte.estado().demandas.find((d) => d.protocolo === prot).tarefa;
  assert.ok(b.some((t) => t.includes(`aprove a tarefa ${tarefa} na Central (PTS)`)), JSON.stringify(b));
  await foto(p, "t04-pronto-para-aprovacao.png");
  await escrever(p, `APROVO ${c7}`);
  await p.waitForTimeout(1500);
  let r = await X.ponte.ciclo();
  assert.equal(r.demandas.find((d) => d.protocolo === prot).situacao, "aprovada_pelo_auditor", "APROVO na conversa encerrou");
  assert.ok((await bolhasJoana(p, "não encerra a demanda")).some((t) => t.includes("não encerra a demanda")));
  await X.pts.decidir(tarefa);   // SIMULADO: a linha que pts_hml.decidir grava quando o Renato aprova na Central
  r = await X.ponte.ciclo();
  const dm = r.demandas.find((d) => d.protocolo === prot);
  assert.equal(dm.situacao, "encerrada"); assert.equal(dm.aprovacao.commit, commit); assert.equal(dm.aprovacao.ordem, ordemAud);
  assert.equal(r.decisoes[0].prova.tipo, "pts_decisao");
  assert.ok((await bolhasJoana(p, "Encerrado:")).some((t) => t.startsWith("Encerrado: aprovado pela auditoria")));
  await foto(p, "t04-encerrado.png");
  assert.equal(Number((await X.L.banco.sql("select count(*)::int n from estudio_joana.pedidos"))[0].n), 1);
  assert.equal(chamadas.motor.length, 0); assert.deepEqual(erros, []); await ctx.close();
});

test("T-05 Central Hoje (D5, na v17) lê a rota do D4 e mostra o pedido como aprovado; nunca 'automático'", async () => {
  const { p, ctx, erros } = await tela();
  const r = await p.evaluate(async () => { await new Promise((ok) => setTimeout(ok, 26000)); const d = await EstudioDia.atualizar(); return d && d.canal; });
  assert.ok(r && r.estado !== "indisponivel", JSON.stringify(r));
  assert.notEqual(r.estado, "automatico");
  const x = r.pedidos.find((q) => q.protocolo === prot);
  assert.ok(x, "pedido ausente na Central Hoje"); assert.equal(x.situacao, "aprovado");
  assert.deepEqual(erros, []); await ctx.close();
});
