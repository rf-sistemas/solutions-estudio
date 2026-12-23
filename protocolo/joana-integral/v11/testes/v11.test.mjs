// Joana integral v1.1 (TST) — testes no PG16 local com o "estado implantado" (v1 + o que a Joana mudou, conferido no banco só por leitura)
// e a v1.1 por cima. Modelo SIMULADO no formato de streaming da Responses API. Nada sai da máquina. Uso: node --test v11/testes/v11.test.mjs
import test from "node:test"; import assert from "node:assert/strict";
import { execFileSync } from "node:child_process"; import http from "node:http"; import path from "node:path"; import crypto from "node:crypto";
import { fileURLToPath } from "node:url"; import fs from "node:fs";
import pg from "pg";
import { modeloOpenAI } from "../funcao/nucleo.mjs"; import { atender } from "../funcao/atender.mjs";
const V11 = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), RAIZ = path.join(V11, "..");
const psqlArq = (f) => execFileSync(path.join(RAIZ, "pg.sh"), ["psql", "-q", "-f", f], { stdio: "pipe" }).toString();
execFileSync(path.join(V11, "carregar-v11.sh"), { stdio: "ignore" });
const cfg = { host: "/tmp/pg-joana", port: 55433, user: "t", database: "postgres" };
const cliente = async (claims) => { const c = new pg.Client(cfg); await c.connect(); for (const [k, v] of Object.entries(claims)) await c.query("select set_config($1, $2, false)", [k, v]); return c; };
const RENATO = "a8900fbb-9838-45cd-9c27-897ccb7837fb", SEG = "segredo-de-teste";
const adm = await cliente({}), servico = await cliente({ "request.jwt.claims": JSON.stringify({ role: "service_role" }) }), outro = await cliente({ "request.jwt.claim.sub": RENATO, "request.jwt.claim.role": "authenticated" });
const q = (c, sql, a = []) => c.query(sql, a).then((r) => r.rows);
const um = async (c, sql, a = []) => (await q(c, sql, a))[0];
const rpc = async (fn, args) => (await um(servico, `select public.${fn}($1, $2::jsonb) r`, [args.op, JSON.stringify(args.p)])).r;
const trava = (op, p, c = servico) => um(c, "select public.joana_integral_trava($1, $2::jsonb) r", [op, JSON.stringify(p)]).then((x) => x.r);
const sha256hex = async (t) => crypto.createHash("sha256").update(t).digest("hex");
const cfgv = async (k) => (await um(adm, "select valor from joana_memoria.config where chave = $1", [k]))?.valor;
const setcfg = (k, v) => q(adm, "update joana_memoria.config set valor = $2::jsonb where chave = $1", [k, JSON.stringify(v)]);

// pedidos: TST ("teste") e MR
const PT = "DEM-20261221-TSTAAAAA", PM = "DEM-20261221-MRBBBBBB";
for (const [id, proj, prot] of [[11, "teste", PT], [12, "mr", PM]]) {
  await q(adm, "insert into public.demandas (id, projeto, titulo) values ($1, $2, 't')", [id, proj]);
  await q(adm, "insert into estudio_joana.pedidos (protocolo, pedido_id, demanda, projeto, solicitante, solicitante_nome, texto_sha256, canal) values ($1, $2, $3, $4, $5, 'Renato', $6, 'joana')",
    [prot, "ped-" + String(id).padStart(24, "0"), id, proj, RENATO, "a".repeat(64)]);
}
let nIdem = 100;
const mensagem = async (prot, texto) => Number((await um(adm, "select estudio_joana._evento($1, 'mensagem_solicitante', 'solicitante', 'Renato', $2, '{}'::jsonb, $3) x", [prot, texto, "mensagem:msg-" + String(++nIdem).padStart(24, "0")])).x.seq);
const respostas = async (prot, depois) => (await q(adm, "select seq, texto from estudio_joana.eventos where protocolo = $1 and tipo = 'resposta_joana' and seq > $2 order by seq", [prot, depois]));
const chamadas = () => q(adm, "select body from net.chamadas order by id");
const ch = (prot, seq) => um(adm, "select * from joana_memoria.chamadas where protocolo = $1 and seq_origem = $2", [prot, seq]);

// modelo simulado (SSE da Responses API)
let roteiro = () => [{ type: "response.output_text.delta", delta: "Oi, Renato. " }, { type: "response.output_text.delta", delta: "Recebi." }, { type: "response.completed", response: { usage: { input_tokens: 300, output_tokens: 12 } } }];
const pedidosModelo = [];
const oai = http.createServer(async (req, res) => {
  let b = ""; for await (const c of req) b += c; const p = JSON.parse(b); pedidosModelo.push(p);
  res.writeHead(200, { "content-type": "text/event-stream" });
  for (const ev of roteiro(p)) { if (ev.esperar) { await new Promise((r) => setTimeout(r, ev.esperar)); continue; } res.write(`event: ${ev.type}\ndata: ${JSON.stringify(ev)}\n\n`); }
  res.end();
}).listen(0);
const modelo = modeloOpenAI(fetch, "sk-teste", `http://127.0.0.1:${oai.address().port}/v1/responses`);
const dep = { rpc, segredo: SEG, modelo, sha256hex, agora: () => Date.now() };

const DELTA = path.join(V11, "joana_integral_v1_1_tst.sql"), VOLTA = path.join(V11, "joana_integral_v1_1_tst_volta.sql");
const fonte = async (f) => (await um(adm, "select md5(prosrc) m from pg_proc where oid = $1::regprocedure", [f])).m;
const antes = { eventos: await fonte("public.prova_eventos(text,jsonb)"), gatilho: await fonte("joana_memoria._ao_mensagem()") };

test("T-1 base conferida: em base diferente ou com a Joana integral ligada, a v1.1 não aplica nada", () => {
  execFileSync(path.join(RAIZ, "pg.sh"), ["psql", "-q", "-c", "alter table joana_memoria.ensaio_api rename to ensaio_x"]);
  assert.throws(() => psqlArq(DELTA), /base diferente/);
  execFileSync(path.join(RAIZ, "pg.sh"), ["psql", "-q", "-c", "alter table joana_memoria.ensaio_x rename to ensaio_api; update joana_memoria.config set valor = 'true' where chave = 'ligada'"]);
  assert.throws(() => psqlArq(DELTA), /já está ligada/);
  execFileSync(path.join(RAIZ, "pg.sh"), ["psql", "-q", "-c", "update joana_memoria.config set valor = 'false' where chave = 'ligada'"]);
});
test("T-2 aplica e reaplica sem mudar nada: ligada continua false, gatilho real continua desabilitado, consumo do ensaio entra UMA vez", async () => {
  psqlArq(DELTA); psqlArq(DELTA);
  assert.equal(await cfgv("ligada"), false); assert.equal(await cfgv("modelo"), "gpt-5.4-nano"); assert.equal(await cfgv("esforco"), "none");
  assert.deepEqual(await cfgv("projetos_ligados"), ["teste"]); assert.equal(Number(await cfgv("teto_total_usd")), 0.1);
  assert.deepEqual((await cfgv("preco_usd_por_milhao"))["gpt-5.4-nano"], { entrada: 0.2, saida: 1.25 });
  const u = await q(adm, "select tokens_entrada, tokens_saida, custo_usd from joana_memoria.uso where protocolo = 'DEM-20261221-JITEST01'");
  assert.equal(u.length, 1); assert.deepEqual({ ...u[0], custo_usd: Number(u[0].custo_usd) }, { tokens_entrada: 7756, tokens_saida: 308, custo_usd: 0.001936 });
  assert.equal((await um(adm, "select tgenabled::text e from pg_trigger where tgname = 'joana_integral_imediato'")).e, "D");
  assert.notEqual(await fonte("public.prova_eventos(text,jsonb)"), antes.eventos);
});
test("T-3 gatilho: só com a chave ligada e só no TST", async () => {
  await q(adm, "alter table estudio_joana.eventos enable trigger joana_integral_imediato");   // = passo de ativação
  const n0 = (await chamadas()).length;
  await mensagem(PT, "desligada"); assert.equal((await chamadas()).length, n0);
  await setcfg("ligada", true);
  await mensagem(PM, "projeto MR"); assert.equal((await chamadas()).length, n0, "disparou fora do TST");
  const s = await mensagem(PT, "TST ligado"); const c = await chamadas();
  assert.equal(c.length, n0 + 1); assert.deepEqual(c.at(-1).body, { protocolo: PT, seq: s });
  assert.ok((await ch(PT, s)).ultima_em);
});
test("T-4 trava: segredo, papel de serviço, uma reserva por vez, resposta já dada", async () => {
  const s = await mensagem(PT, "trava");
  assert.equal((await trava("reservar", { protocolo: PT, seq: s, segredo: "errado" })).status, 403);
  assert.equal((await trava("reservar", { protocolo: PT, seq: s, segredo: SEG }, outro)).status, 403);
  const a = await trava("reservar", { protocolo: PT, seq: s, segredo: SEG }); assert.equal(a.pode, true); assert.equal(a.ferramentas, false);
  assert.deepEqual(await trava("reservar", { protocolo: PT, seq: s, segredo: SEG }), { status: 200, pode: false, motivo: "em_andamento" });
  await rpc("estudio_joana", { op: "responder", p: { protocolo: PT, idem: "jin-" + "a".repeat(24), texto: "resposta manual" } });
  await trava("falhar", { protocolo: PT, seq: s, segredo: SEG, motivo: "x" });
  assert.equal((await trava("reservar", { protocolo: PT, seq: s, segredo: SEG })).motivo, "ja_respondida");
});
test("T-5 ciclo completo: mensagem → atender → UMA resposta na cadeia, uso com o preço do nano, chamada concluída", async () => {
  const s = await mensagem(PT, "qual a situação?");
  const r = await atender({ protocolo: PT, seq: s }, dep);
  assert.equal(r.feito, true, r.motivo);
  assert.deepEqual((await respostas(PT, s)).map((x) => x.texto), ["Oi, Renato. Recebi."]);
  assert.equal(pedidosModelo.at(-1).model, "gpt-5.4-nano"); assert.deepEqual(pedidosModelo.at(-1).tools, []); assert.equal(pedidosModelo.at(-1).max_output_tokens, 512);
  assert.deepEqual(pedidosModelo.at(-1).reasoning, { effort: "none" });
  const u = await um(adm, "select custo_usd from joana_memoria.uso where protocolo = $1 and seq_origem = $2", [PT, s]);
  assert.equal(Number(u.custo_usd), 0.000075);   // 300 × 0,20 + 12 × 1,25 por milhão
  assert.ok((await ch(PT, s)).concluida_em);
  const de_novo = await atender({ protocolo: PT, seq: s }, dep);                         // nova chamada (recuperação atrasada): nada
  assert.equal(de_novo.feito, false); assert.equal((await respostas(PT, s)).length, 1);
});
test("T-6 duas chamadas AO MESMO TEMPO para a mesma mensagem: uma resposta só", async () => {
  roteiro = () => [{ esperar: 150 }, { type: "response.output_text.delta", delta: "Uma só." }, { type: "response.completed", response: { usage: { input_tokens: 300, output_tokens: 5 } } }];
  const s = await mensagem(PT, "duplicidade");
  const [a, b] = await Promise.all([atender({ protocolo: PT, seq: s }, dep), atender({ protocolo: PT, seq: s }, dep)]);
  assert.equal([a, b].filter((x) => x.feito).length, 1); assert.ok([a.motivo, b.motivo].includes("em_andamento"));
  assert.equal((await respostas(PT, s)).length, 1);
});
test("T-7 falha da API → recuperação chama de novo → responde UMA vez; o rascunho mostra a falha enquanto isso", async () => {
  let falhar = true;
  roteiro = () => falhar ? [{ type: "response.failed", response: { error: { message: "servidor sobrecarregado" } } }]
    : [{ type: "response.output_text.delta", delta: "Voltei." }, { type: "response.completed", response: { usage: { input_tokens: 300, output_tokens: 3 } } }];
  const s = await mensagem(PT, "falha e volta");
  assert.equal((await atender({ protocolo: PT, seq: s }, dep)).feito, false);
  assert.match((await um(adm, "select erro from joana_memoria.rascunhos where protocolo = $1 and seq_origem = $2", [PT, s])).erro, /sobrecarregado/);
  const n0 = (await chamadas()).length;
  assert.equal((await um(adm, "select public.joana_integral_recuperar() r")).r.rechamadas, 0, "rechamou antes de 20 s");
  await q(adm, "update joana_memoria.chamadas set ultima_em = ultima_em - interval '25 seconds' where protocolo = $1 and seq_origem = $2", [PT, s]);
  assert.equal((await um(adm, "select public.joana_integral_recuperar() r")).r.rechamadas, 1);
  assert.deepEqual((await chamadas()).slice(n0).map((x) => x.body), [{ protocolo: PT, seq: s }]);
  falhar = false;
  assert.equal((await atender({ protocolo: PT, seq: s }, dep)).feito, true);
  assert.deepEqual((await respostas(PT, s)).map((x) => x.texto), ["Voltei."]);
  assert.deepEqual(await um(adm, "select final, erro from joana_memoria.rascunhos where protocolo = $1 and seq_origem = $2", [PT, s]), { final: true, erro: null });
});
test("T-8 sem resposta no prazo ou tentativas esgotadas → DEVOLVIDA ao caminho atual (v0.2 → ChatGPT); antes disso o v0.2 não avisa", async () => {
  await q(adm, "insert into prova_eventos.assinaturas (id, nome, criada_em, verificada_em, refresh_before) values ('sub_t', 'solutions.estudio.mensagem', now() - interval '1 hour', now(), now() + interval '1 day')");
  const emitidos = async () => (await um(adm, "select public.prova_eventos('emitir_estudio', '{}'::jsonb) r")).r.envios.length;
  await emitidos();   // limpa o que já havia
  const s = await mensagem(PT, "vai ser devolvida"), sm = await mensagem(PM, "MR segue pelo caminho atual");
  assert.equal(await emitidos(), 1, "deveria sair só a do MR");
  assert.ok((await q(adm, "select corpo from prova_eventos.envios")).some((e) => JSON.parse(e.corpo).data.seq === sm));
  await q(adm, "update joana_memoria.chamadas set em = em - interval '3 minutes' where protocolo = $1 and seq_origem = $2", [PT, s]);
  assert.equal((await um(adm, "select public.joana_integral_recuperar() r")).r.devolvidas >= 1, true);
  assert.ok((await ch(PT, s)).devolvida_em);
  assert.equal(await emitidos(), 1, "a devolvida tem de sair para o ChatGPT");
  assert.equal((await trava("reservar", { protocolo: PT, seq: s, segredo: SEG })).motivo, "devolvida");
  assert.equal((await atender({ protocolo: PT, seq: s }, dep)).feito, false); assert.equal((await respostas(PT, s)).length, 0);
  // três falhas seguidas também devolvem
  roteiro = () => [{ type: "response.failed", response: { error: { message: "fora" } } }];
  const s2 = await mensagem(PT, "três falhas");
  for (let i = 0; i < 3; i++) { await atender({ protocolo: PT, seq: s2 }, dep); await q(adm, "update joana_memoria.chamadas set ultima_em = ultima_em - interval '25 seconds' where protocolo = $1 and seq_origem = $2", [PT, s2]); await um(adm, "select public.joana_integral_recuperar() r"); }
  assert.ok((await ch(PT, s2)).devolvida_em); assert.equal(await emitidos(), 1);
  // desligada: o v0.2 volta a avisar tudo
  // desligada: o que já foi respondido NÃO volta ao ChatGPT; mensagem nova sai pelo caminho atual
  await setcfg("ligada", false); await mensagem(PT, "desligada"); assert.equal(await emitidos(), 1); await setcfg("ligada", true);
});
test("T-9 teto TOTAL de teste (US$ 0,10, com o ensaio descontado): passou, não chama o modelo e devolve", async () => {
  roteiro = () => [{ type: "response.output_text.delta", delta: "ok" }, { type: "response.completed", response: { usage: { input_tokens: 1, output_tokens: 1 } } }];
  const gasto = Number((await um(adm, "select joana_memoria._gasto_total() g")).g);
  assert.ok(gasto > 0.0019 && gasto < 0.0025, String(gasto));
  await q(adm, "insert into joana_memoria.uso (protocolo, seq_origem, modelo, tokens_entrada, tokens_saida, custo_usd) values ('X', 0, 'gpt-5.4-nano', 0, 0, $1)", [0.1 - gasto]);
  const n0 = pedidosModelo.length, s = await mensagem(PT, "acima do teto");
  const r = await atender({ protocolo: PT, seq: s }, dep);
  assert.equal(r.motivo, "teto_total"); assert.equal(pedidosModelo.length, n0); assert.ok((await ch(PT, s)).devolvida_em);
});
test("T-10 volta: o banco fica igual à implantação conferida (prova_eventos e gatilho byte a byte; funções novas removidas)", async () => {
  psqlArq(VOLTA);
  assert.equal(await fonte("public.prova_eventos(text,jsonb)"), antes.eventos); assert.equal(await fonte("joana_memoria._ao_mensagem()"), antes.gatilho);
  assert.equal((await um(adm, "select count(*)::int n from pg_proc where proname in ('joana_integral_trava','joana_integral_recuperar','_integral_cuida','_gasto_total')")).n, 0);
  assert.equal(await cfgv("ligada"), false); assert.equal(await cfgv("modelo"), "gpt-5-mini");
  psqlArq(DELTA);   // e reaplica limpo depois da volta
  assert.equal(await cfgv("modelo"), "gpt-5.4-nano");
});
test.after(async () => { for (const c of [adm, servico, outro]) await c.end(); oai.close(); execFileSync(path.join(RAIZ, "pg.sh"), ["down"], { stdio: "ignore" }); });
