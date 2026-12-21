// Joana integral v1 — testes no PG16 local descartável (réplica do estudio_joana do HML + o SQL proposto) e um modelo SIMULADO que fala
// o formato de streaming da Responses API. Nada do HML é tocado; nenhuma chamada à OpenAI. Uso: node --test testes/joana-integral.test.mjs
import test from "node:test"; import assert from "node:assert/strict";
import { execFileSync } from "node:child_process"; import http from "node:http"; import path from "node:path"; import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import pg from "pg"; import { WebSocketServer } from "ws"; import puppeteer from "puppeteer-core";
import { responder, modeloOpenAI, montarPedido, lerSSE } from "../funcao/nucleo.mjs";
const AQUI = path.dirname(fileURLToPath(import.meta.url)), RAIZ = path.join(AQUI, "..");
execFileSync(path.join(RAIZ, "carregar.sh"), { stdio: "ignore" });
const cfg = { host: "/tmp/pg-joana", port: 55433, user: "t", database: "postgres" };
const cliente = async (claims) => { const c = new pg.Client(cfg); await c.connect(); for (const [k, v] of Object.entries(claims)) await c.query("select set_config($1, $2, false)", [k, v]); return c; };
const RENATO = "a8900fbb-9838-45cd-9c27-897ccb7837fb", OUTRO = "11111111-2222-3333-4444-555555555555", SOL = "22222222-3333-4444-5555-666666666666";
const servico = await cliente({ "request.jwt.claim.role": "service_role" }), renato = await cliente({ "request.jwt.claim.sub": RENATO, "request.jwt.claim.role": "authenticated" });
const outro = await cliente({ "request.jwt.claim.sub": OUTRO, "request.jwt.claim.role": "authenticated" }), adm = await cliente({});
const q = (c, sql, a = []) => c.query(sql, a).then((r) => r.rows);
const ji = async (c, op, p = {}) => (await q(c, "select public.joana_integral($1, $2::jsonb) r", [op, JSON.stringify(p)]))[0].r;
const rpcServico = async (fn, args) => (await q(servico, `select public.${fn}($1, $2::jsonb) r`, [args.op, JSON.stringify(args.p)]))[0].r;
const sha256hex = async (t) => crypto.createHash("sha256").update(t).digest("hex");

// ---------- dados: 2 projetos, 2 pedidos ----------
await q(adm, `update joana_memoria.config set valor = to_jsonb($1::text) where chave = 'renato_uid'`, [RENATO]);
await q(adm, `update joana_memoria.config set valor = '"http://local/joana-integral"' where chave = 'url_funcao'`);
for (const [id, proj, prot] of [[1, "sol", "DEM-20261221-AAAAAAAA"], [2, "mr", "DEM-20261221-BBBBBBBB"]]) {
  await q(adm, "insert into public.demandas (id, projeto, titulo) values ($1, $2, 't')", [id, proj]);
  await q(adm, "insert into estudio_joana.pedidos (protocolo, pedido_id, demanda, projeto, solicitante, solicitante_nome, texto_sha256, canal) values ($1, $2, $3, $4, $5, 'Renato', $6, 'joana')",
    [prot, "ped-" + String(id).repeat(24), id, proj, SOL, "a".repeat(64)]);
}
const P1 = "DEM-20261221-AAAAAAAA", P2 = "DEM-20261221-BBBBBBBB";
let nIdem = 0;
const mensagem = async (prot, texto) => (await q(adm, "select estudio_joana._evento($1, 'mensagem_solicitante', 'solicitante', 'Renato', $2, '{}'::jsonb, $3) x", [prot, texto, "mensagem:msg-" + String(++nIdem).padStart(24, "0")]))[0].x.seq;

// ---------- modelo SIMULADO (formato SSE da Responses API) ----------
let roteiro = () => [{ type: "response.output_text.delta", delta: "Olá, Renato. " }, { type: "response.output_text.delta", delta: "Recebi." }, { type: "response.completed", response: { usage: { input_tokens: 4000, output_tokens: 500 } } }];
const pedidosAoModelo = [];
const oai = http.createServer(async (req, res) => {
  let b = ""; for await (const c of req) b += c; const pedido = JSON.parse(b); pedidosAoModelo.push({ pedido, auth: req.headers.authorization });
  res.writeHead(200, { "content-type": "text/event-stream" });
  for (const ev of roteiro(pedido)) { if (ev.esperar) { await new Promise((r) => setTimeout(r, ev.esperar)); continue; } res.write(`event: ${ev.type}\ndata: ${JSON.stringify(ev)}\n\n`); }
  res.end();
}).listen(0);
const modelo = modeloOpenAI(fetch, "sk-teste", `http://127.0.0.1:${oai.address().port}/v1/responses`);
const dep = { rpc: rpcServico, modelo, sha256hex, agora: () => Date.now() };
const chamadas = () => q(adm, "select body from net.chamadas order by id");
const respostas = (prot) => q(adm, "select texto from estudio_joana.eventos where protocolo = $1 and tipo = 'resposta_joana' order by seq", [prot]);

test("JI-1 gatilho imediato: desligada não chama; ligada chama uma vez por mensagem; resposta da Joana não dispara", async () => {
  await mensagem(P1, "teste com a chave desligada"); assert.equal((await chamadas()).length, 0);
  assert.equal((await ji(renato, "ligar")).ligada, true);
  const s = await mensagem(P1, "primeira mensagem ligada"); const c = await chamadas();
  assert.equal(c.length, 1); assert.deepEqual(c[0].body, { protocolo: P1, seq: Number(s) });
  await q(adm, "select estudio_joana._evento($1, 'resposta_joana', 'joana', 'joana', 'ok', '{}'::jsonb, 'responder:x')", [P1]);
  assert.equal((await chamadas()).length, 1, "resposta disparou o gatilho");
  const [h] = await q(adm, "select headers from net.chamadas order by id desc limit 1"); assert.equal(h.headers["x-joana-segredo"], "segredo-de-teste");
});
test("JI-2 ciclo completo: contexto → streaming → resposta na cadeia (porta 'responder' de hoje) → rascunho final → uso com custo", async () => {
  const s = await mensagem(P1, "qual a situação do pedido?");
  const r = await responder({ protocolo: P1, seq: Number(s) }, dep);
  assert.equal(r.feito, true, r.motivo);
  assert.equal((await respostas(P1)).at(-1).texto, "Olá, Renato. Recebi.");
  const [ras] = await q(adm, "select texto, final from joana_memoria.rascunhos where protocolo = $1 and seq_origem = $2", [P1, s]); assert.deepEqual(ras, { texto: "Olá, Renato. Recebi.", final: true });
  const [u] = await q(adm, "select modelo, tokens_entrada, tokens_saida, custo_usd from joana_memoria.uso order by id desc limit 1");
  assert.deepEqual({ ...u, custo_usd: Number(u.custo_usd) }, { modelo: "gpt-5-mini", tokens_entrada: 4000, tokens_saida: 500, custo_usd: 0.002 });   // 4000×0,25 + 500×2,00 por milhão
  const [d] = await q(adm, "select por, texto from public.demanda_eventos order by id desc limit 1"); assert.deepEqual(d, { por: "joana:estudio", texto: "Olá, Renato. Recebi." });
  assert.equal(pedidosAoModelo.at(-1).auth, "Bearer sk-teste"); assert.equal(pedidosAoModelo.at(-1).pedido.stream, true);
  // de novo para a mesma mensagem: já respondida, não duplica
  assert.equal((await responder({ protocolo: P1, seq: Number(s) }, dep)).feito, false); assert.equal((await respostas(P1)).filter((x) => x.texto === "Olá, Renato. Recebi.").length, 1);
});
test("JI-3 memória: só o Renato aprova; pendente, recusada e revogada ficam fora do contexto; escopo de outro projeto não entra", async () => {
  const a = await ji(renato, "registrar", { escopo: "global", tipo: "regra", texto: "Sempre responder em português e de forma objetiva." });
  const b = await ji(renato, "registrar", { escopo: "projeto:mr", tipo: "contexto", texto: "O MR é o sistema do Vinicius." });
  const c = await ji(renato, "registrar", { escopo: "demanda:" + P1, tipo: "decisao", texto: "Esta demanda vai pelo piloto do Maestro." });
  const p = await rpcServico("joana_integral", { op: "propor", p: { escopo: "global", tipo: "regra", texto: "Regra proposta e não aprovada.", origem_ref: "x" } });
  assert.equal(p.status, 201);
  const ctx = await rpcServico("joana_integral", { op: "contexto", p: { protocolo: P1, seq: Number(await mensagem(P1, "e a memória?")) } });
  const textos = ctx.memoria.map((m) => m.texto);
  assert.ok(textos.includes("Sempre responder em português e de forma objetiva.") && textos.includes("Esta demanda vai pelo piloto do Maestro."));
  assert.ok(!textos.includes("O MR é o sistema do Vinicius."), "escopo de outro projeto entrou"); assert.ok(!textos.includes("Regra proposta e não aprovada."), "pendente entrou");
  assert.equal((await ji(outro, "decidir", { itens: [p.item], acao: "aprovar" })).status, 403);
  assert.equal((await ji(renato, "decidir", { itens: [p.item], acao: "aprovar" })).status, 201);
  assert.equal((await ji(renato, "decidir", { itens: [a.item], acao: "revogar" })).status, 201);
  const ctx2 = await rpcServico("joana_integral", { op: "contexto", p: { protocolo: P1, seq: Number(await mensagem(P1, "e agora?")) } });
  const t2 = ctx2.memoria.map((m) => m.texto); assert.ok(t2.includes("Regra proposta e não aprovada.")); assert.ok(!t2.includes("Sempre responder em português e de forma objetiva."), "revogada entrou");
  const ctxMR = await rpcServico("joana_integral", { op: "contexto", p: { protocolo: P2, seq: Number(await mensagem(P2, "oi MR")) } });
  assert.ok(ctxMR.memoria.some((m) => m.texto === "O MR é o sistema do Vinicius.")); assert.ok(!ctxMR.memoria.some((m) => m.texto.includes("piloto do Maestro")));
  await assert.rejects(q(adm, "update joana_memoria.itens set texto = 'mudado' where id = $1", [b.item]), /só inserção/);
  await assert.rejects(q(adm, "delete from joana_memoria.decisoes"), /só inserção/);
  // a instrução do modelo leva a memória aprovada
  assert.match(montarPedido(ctx2).instructions, /Regra proposta e não aprovada\./);
});
test("JI-4 transferência autorizada da memória do ChatGPT: linhas válidas viram itens PENDENTES; as outras são listadas; só o Renato", async () => {
  const texto = "[global] regra: O Renato decide tudo que gera despesa.\n[projeto:sol] contexto: O Estúdio é a plataforma central.\nlinha solta sem formato\n[outro] regra: escopo inválido";
  assert.equal((await ji(outro, "transferir", { texto })).status, 403);
  const t = await ji(renato, "transferir", { texto });
  assert.equal(t.status, 201); assert.equal(t.itens_pendentes.length, 2); assert.equal(t.linhas_ignoradas.length, 2);
  const m = await ji(renato, "memoria", { situacao: "pendente" });
  assert.ok(m.itens.some((i) => i.texto === "O Renato decide tudo que gera despesa." && i.origem === "transferencia"));
  const [l] = await q(adm, "select sha256 = encode(extensions.digest(convert_to(texto, 'UTF8'), 'sha256'), 'hex') ok from joana_memoria.lotes order by id desc limit 1"); assert.equal(l.ok, true);
});
test("JI-5 ferramenta no meio do streaming: propor_memoria vira item pendente e a resposta continua", async () => {
  roteiro = (pedido) => pedido.input.some((x) => x.type === "function_call_output")
    ? [{ type: "response.output_text.delta", delta: "Registrei como proposta; aprove no Estúdio." }, { type: "response.completed", response: { usage: { input_tokens: 300, output_tokens: 20 } } }]
    : [{ type: "response.output_item.done", item: { type: "function_call", call_id: "c1", name: "propor_memoria", arguments: JSON.stringify({ escopo: "global", tipo: "regra", texto: "Toda entrega traz a linha ENTREGA." }) } },
       { type: "response.completed", response: { usage: { input_tokens: 4000, output_tokens: 40 } } }];
  const r = await responder({ protocolo: P1, seq: Number(await mensagem(P1, "regra permanente: toda entrega traz a linha ENTREGA")) }, dep);
  assert.equal(r.feito, true, r.motivo); assert.equal(r.tokens_entrada, 4300);
  assert.equal((await respostas(P1)).at(-1).texto, "Registrei como proposta; aprove no Estúdio.");
  const m = await ji(renato, "memoria", { situacao: "pendente" }); assert.ok(m.itens.some((i) => i.texto === "Toda entrega traz a linha ENTREGA." && i.proposto_por === "joana"));
});
test("JI-6 teto de gasto do dia: passou, não chama o modelo e avisa no rascunho", async () => {
  await q(adm, "update joana_memoria.config set valor = '0.003' where chave = 'teto_dia_usd'");
  const antes = pedidosAoModelo.length, s = await mensagem(P1, "mais uma");
  const r = await responder({ protocolo: P1, seq: Number(s) }, dep);
  assert.equal(r.feito, false); assert.equal(pedidosAoModelo.length, antes, "chamou o modelo acima do teto");
  const [ras] = await q(adm, "select erro from joana_memoria.rascunhos where seq_origem = $1", [s]); assert.match(ras.erro, /limite de gasto do dia/);
  await q(adm, "update joana_memoria.config set valor = '1.00' where chave = 'teto_dia_usd'");
});
test("JI-7 portas fechadas: operações de serviço só com service_role; rascunho com RLS só para o solicitante", async () => {
  for (const op of ["contexto", "rascunho", "uso", "propor"]) assert.equal((await ji(renato, op, { protocolo: P1, seq: 1 })).status, 403, op);
  assert.equal((await ji(outro, "ligar")).status, 403); assert.equal((await ji(outro, "memoria")).status, 403);
  const semPapel = await cliente({ "request.jwt.claim.sub": OUTRO });   // login sem o claim de papel: o nulo não pode abrir a porta
  for (const op of ["contexto", "rascunho", "uso", "propor"]) assert.equal((await ji(semPapel, op, { protocolo: P1, seq: 1 })).status, 403, "sem papel: " + op);
  await semPapel.end();
  // rascunho final congela; custo só com preço cadastrado
  const s = Number(await mensagem(P1, "congela"));
  await rpcServico("joana_integral", { op: "rascunho", p: { protocolo: P1, seq: s, texto: "texto final", final: true } });
  await rpcServico("joana_integral", { op: "rascunho", p: { protocolo: P1, seq: s, texto: "texto final mudado depois e mais longo", final: false } });
  assert.deepEqual((await q(adm, "select texto, final from joana_memoria.rascunhos where seq_origem = $1", [s]))[0], { texto: "texto final", final: true });
  assert.equal((await rpcServico("joana_integral", { op: "uso", p: { protocolo: P1, seq: s, modelo: "modelo-sem-preco", tokens_entrada: 1, tokens_saida: 1, ms_primeiro: 1, ms_total: 1 } })).status, 422);
  const lerComo = async (uid) => { const c = await cliente({ "request.jwt.claim.sub": uid }); await c.query("set role authenticated"); const n = (await c.query("select count(*)::int n from joana_memoria.rascunhos")).rows[0].n; await c.end(); return n; };
  assert.ok((await lerComo(SOL)) > 0, "o solicitante não lê o próprio rascunho"); assert.equal(await lerComo(OUTRO), 0, "outra pessoa leu o rascunho");
});
test("JI-8 falha do modelo: nada entra na cadeia; o rascunho mostra o erro", async () => {
  roteiro = () => [{ type: "response.output_text.delta", delta: "Começando" }, { type: "response.failed", response: { error: { message: "servidor sobrecarregado" } } }];
  const s = await mensagem(P1, "vai falhar"), antes = (await respostas(P1)).length;
  const r = await responder({ protocolo: P1, seq: Number(s) }, dep);
  assert.equal(r.feito, false); assert.equal((await respostas(P1)).length, antes);
  const [ras] = await q(adm, "select erro, final from joana_memoria.rascunhos where seq_origem = $1", [s]); assert.equal(ras.final, false); assert.match(ras.erro, /sobrecarregado/);
});
test("JI-9 leitor SSE: blocos partidos no meio e [DONE] não quebram a leitura", async () => {
  async function* pedacos() { yield 'event: a\ndata: {"type":"response.output_text.delta","del'; yield 'ta":"x"}\n\nda'; yield 'ta: [DONE]\n\n'; }
  const evs = []; for await (const e of lerSSE(pedacos())) evs.push(e); assert.deepEqual(evs, [{ type: "response.output_text.delta", delta: "x" }]);
});

// ---------- JI-10: tempo do ENVIO até a TELA, com a cadeia real (gatilho → função → modelo simulado → rascunho → "Realtime" → Chrome) ----------
test("JI-10 envio → tela (Chrome headless): primeiro texto e resposta completa, por perfil de modelo", { timeout: 600000 }, async () => {
  await ji(renato, "ligar"); await q(adm, "update joana_memoria.config set valor = '100' where chave = 'teto_dia_usd'");
  await q(adm, `create or replace function joana_memoria._teste_rt() returns trigger language plpgsql as $$ begin perform pg_notify('rascunho', row_to_json(new)::text); return new; end $$;
    drop trigger if exists teste_rt on joana_memoria.rascunhos; create trigger teste_rt after insert or update on joana_memoria.rascunhos for each row execute function joana_memoria._teste_rt();`);
  const escuta = await cliente({}); await escuta.query("listen net_http_post"); await escuta.query("listen rascunho");
  escuta.on("notification", (n) => { if (n.channel === "net_http_post") { const b = JSON.parse(n.payload); responder(b, dep).then((x) => process.env.DEPURAR && console.log("# resp", JSON.stringify(x))); } else for (const c of wss.clients) c.send(n.payload); });
  const web = http.createServer(async (req, res) => {
    if (req.url === "/") { res.writeHead(200, { "content-type": "text/html" }); return res.end(TELA); }
    if (req.url.startsWith("/enviar")) { await mensagem(P2, "mensagem medida " + Math.random()); return res.end("ok"); }
    res.writeHead(404).end();
  }).listen(0); const wss = new WebSocketServer({ server: web });
  const TELA = `<!doctype html><meta charset=utf-8><div id=c></div><script>
    const ws = new WebSocket("ws://" + location.host); let pend = null;
    ws.onmessage = (e) => { const r = JSON.parse(e.data); console.log(r.protocolo, r.seq_origem, pend && pend.depois, r.final, (r.texto||"").length); if (!pend || r.protocolo !== "${P2}" || r.seq_origem <= pend.depois) return;
      if (!r.texto && !r.final) return; document.getElementById("c").textContent = r.texto;
      requestAnimationFrame(() => { if (pend.p == null) pend.p = performance.now() - pend.t0; if (r.final && pend.f == null) { pend.f = performance.now() - pend.t0; pend.ok({ p: pend.p, f: pend.f }); } }); };
    window.enviar = (depois) => new Promise((ok) => { pend = { t0: performance.now(), ok, depois }; fetch("/enviar"); });
    window.pronto = new Promise((r) => (ws.onopen = r));</script>`;
  const nav = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--headless=new"] });
  const pag = await nav.newPage(); if (process.env.DEPURAR) pag.on("console", (m) => console.log("# tela", m.text())); await pag.goto(`http://127.0.0.1:${web.address().port}/`); await pag.evaluate(() => window.pronto);
  const perfis = { "modelo instantâneo (só a infraestrutura)": [0, 1e6, 120], "rápido (1º trecho 0,8 s; 80 tok/s)": [800, 80, 150], "raciocínio curto (1º trecho 4 s; 60 tok/s)": [4000, 60, 150] };
  const resultado = {};
  for (const [nome, [ttft, tps, tokens]] of Object.entries(perfis)) {
    roteiro = () => { const evs = [{ esperar: ttft }]; const passo = Math.max(1, Math.round(tps / 20)); for (let i = 0; i < tokens; i += passo) { evs.push({ type: "response.output_text.delta", delta: "palavra ".repeat(Math.min(passo, tokens - i)) }); evs.push({ esperar: 1000 * passo / tps }); }
      evs.push({ type: "response.completed", response: { usage: { input_tokens: 4000, output_tokens: tokens } } }); return evs; };
    const p = [], f = [];
    for (let i = 0; i < 8; i++) { const [{ m }] = await q(adm, "select coalesce(max(seq), 0) m from estudio_joana.eventos"); const r = await pag.evaluate((d) => window.enviar(d), Number(m)); p.push(r.p); f.push(r.f); }
    const med = (a) => Math.round([...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]), max = (a) => Math.round(Math.max(...a));
    resultado[nome] = { primeiro_texto_ms: { mediana: med(p), max: max(p) }, resposta_completa_ms: { mediana: med(f), max: max(f) } };
  }
  console.log("# JI-10 " + JSON.stringify(resultado));
  assert.ok(resultado["rápido (1º trecho 0,8 s; 80 tok/s)"].resposta_completa_ms.max < 15000);
  assert.ok(resultado["modelo instantâneo (só a infraestrutura)"].resposta_completa_ms.max < 2000, "infraestrutura local passou de 2 s");
  await nav.close(); await escuta.end(); web.close();
});
test.after(async () => { for (const c of [servico, renato, outro, adm]) await c.end(); oai.close(); execFileSync(path.join(RAIZ, "pg.sh"), ["down"], { stdio: "ignore" }); });
