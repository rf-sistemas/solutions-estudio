// Joana integral v1.5 — cenários de resposta por mensagem (D8 dbdacd9 / v1.3) + autenticação e duplicidade com o D4 v5.5 (375f6f1):
//   ALVO=v4        réplica do HML de hoje (estudio_joana/4 + implantação conferida) + v1.1 → v1.5   → o que está em uso
//   ALVO=v55       D4 v5.5 + Joana integral v1 → v1.5 (banco "ji" de v15/bin/banco-d455.sh)         → integração proposta
//   ALVO=v55ordem  o mesmo, com o D4 v5.5 reaplicado DEPOIS da v1.5 (banco "ji_ordem")
// No v5.5 a integral responde SEM login MCP: a porta do D4 aceita pela trava dela (lease vigente + idem jin- da mensagem).
// Toda chamada da "função" é feita com SET ROLE service_role (confere a C-6). Modelo SIMULADO; dados e login fictícios; nada sai daqui.
// Uso: ALVO=v4 node --test v13/testes/cenarios.test.mjs  |  (v54*: antes, bin/banco-d454.sh)
import test from "node:test"; import assert from "node:assert/strict";
import { execFileSync } from "node:child_process"; import http from "node:http"; import path from "node:path"; import crypto from "node:crypto";
import { fileURLToPath } from "node:url"; import fs from "node:fs";
import pg from "pg";
import { modeloOpenAI, responder } from "../funcao/nucleo.mjs"; import { atender } from "../funcao/atender.mjs";
const V15 = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), RAIZ = path.join(V15, "..");
const ALVO = process.env.ALVO || "v4", V54 = ALVO.startsWith("v55");   // V54 = "canal v5.x" (nome mantido dos cenários da v1.3)
// fora de ordem: no v4 a ligação é por mensagem; no D4 v5.5 a resposta com responde_a cobre o fio ATÉ aquela mensagem (desenho do D4)
const PORMSG = ALVO === "v4" || (V54 && process.env.D4_SEM_C3C !== "1");   // consolidação: D4 v5.5 + C-3c (1b25853) = uma resposta por mensagem também no v5.5
const JOANA_MCP = "00000000-0000-4000-a000-00000000d0a1";   // login FICTÍCIO de papel joana do laboratório do D4 (não é credencial real)
let conn;
if (V54) conn = { host: process.env.TMPPG || "/tmp/ji-d455", port: Number(process.env.PORTA || 55831), user: "postgres", database: process.env.JIDB || (ALVO === "v55ordem" ? "ji_ordem" : "ji") };
else {
  const psqlArq = (f) => execFileSync(path.join(RAIZ, "pg.sh"), ["psql", "-q", "-v", "ON_ERROR_STOP=1", "-f", f], { stdio: "pipe" });
  execFileSync(path.join(RAIZ, "v11/carregar-v11.sh"), { stdio: "ignore" });
  for (const f of ["v11/joana_integral_v1_1_tst.sql", "v12/joana_integral_v1_2_imagens.sql", "v13/joana_integral_v1_3_d4.sql", "v14/joana_integral_v1_4_imagens.sql", "v15/joana_integral_v1_5_d4v55.sql"]) psqlArq(path.join(RAIZ, f));
  execFileSync(path.join(RAIZ, "pg.sh"), ["psql", "-q", "-c", "update joana_memoria.config set valor = 'true' where chave = 'ligada'; alter table estudio_joana.eventos enable trigger joana_integral_imediato;"]);
  conn = { host: "/tmp/pg-joana", port: 55433, user: "t", database: "postgres" };
}
const pool = new pg.Pool({ ...conn, max: 10 });
const q = async (sql, a = []) => (await pool.query(sql, a)).rows, um = async (sql, a) => (await q(sql, a))[0];
async function rpc(fn, args) {   // a função do Supabase fala como service_role
  const c = await pool.connect();
  try {
    await c.query("begin"); await c.query("set local role service_role");
    await c.query(`select set_config('request.jwt.claims', '{"role":"service_role"}', true)`);
    const r = fn === "joana_integral_imagens" ? await c.query("select public.joana_integral_imagens($1::jsonb) r", [JSON.stringify(args.p)])
      : await c.query(`select public.${fn}($1::text, $2::jsonb) r`, [args.op, JSON.stringify(args.p ?? {})]);
    await c.query("commit"); return r.rows[0].r;
  } catch (e) { await c.query("rollback").catch(() => {}); throw e; } finally { c.release(); }
}
const portaResponder = [];   // o que a função mandou à porta 'responder' do D4
const rpcEspiao = async (fn, args) => { if (fn === "estudio_joana" && args.op === "responder") portaResponder.push(args.p); return rpc(fn, args); };
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");

// modelo simulado: responde "Resposta a Mn." à mensagem Mn (tirada da última fala do usuário); atraso e falha por mensagem
const atraso = new Map(), falha = new Set();
const oai = http.createServer(async (req, res) => {
  let b = ""; for await (const c of req) b += c; const p = JSON.parse(b);
  const u = p.input.filter((i) => i.role === "user").at(-1); const t = typeof u.content === "string" ? u.content : u.content.find((x) => x.type === "input_text").text;
  const m = (t.match(/\bM\d+\b/) || ["M?"])[0];
  res.writeHead(200, { "content-type": "text/event-stream" });
  const ev = (e) => res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
  if (atraso.get(m)) await new Promise((r) => setTimeout(r, atraso.get(m)));
  if (falha.has(m)) { falha.delete(m); ev({ type: "response.failed", response: { error: { message: "queda simulada" } } }); return res.end(); }
  ev({ type: "response.output_text.delta", delta: `Resposta a ${m}.` });
  ev({ type: "response.completed", response: { usage: { input_tokens: 300, output_tokens: 6 } } }); res.end();
}).listen(0);
const modelo = modeloOpenAI(fetch, "sk-teste", `http://127.0.0.1:${oai.address().port}/v1/responses`);
const baixados = new Map();
const dep = { rpc: rpcEspiao, segredo: "segredo-de-teste", modelo, sha256hex: async (t) => sha(t), agora: () => Date.now(), baixar: async (c) => baixados.get(c) || null };

// pedidos fictícios no TST
const RENATO = "a8900fbb-9838-45cd-9c27-897ccb7837fb", OUTRA = "11111111-2222-3333-4444-555555555555";
await q("update joana_memoria.config set valor = to_jsonb($1::text) where chave = 'renato_uid'", [RENATO]);
await q("update joana_memoria.config set valor = 'null' where chave = 'login_mcp'");   // v5.5: sem login técnico; a porta aceita a integral pela trava
{ const b64 = (x) => Buffer.from(x).toString("base64url"), corpo = `ESTUDIO-CADASTRO/1 acesso teste ${RENATO} dono 2026-12-21T19:30:00Z`;   // A-4 (v1.4): acesso ativo do Renato
  await q("insert into estudio_joana.acessos (projeto, pessoa, papel, autorizado_por, corpo, assinatura) values ('teste', $1, 'dono', 'renato.couto', $2, $3::jsonb) on conflict (projeto, pessoa) do nothing",
    [RENATO, corpo, JSON.stringify({ credencial: "credencial-teste", autenticador: "A".repeat(60), cliente: b64(JSON.stringify({ type: "webauthn.get", challenge: b64(crypto.createHash("sha256").update(corpo).digest()) })), assinatura: "S".repeat(80) })]); }
let nPed = 0, nMsg = 0; const RODADA = crypto.randomBytes(3).toString("hex").toUpperCase(), ID0 = 100000 + crypto.randomInt(0, 800000) * 10;   // bancos v5.4 são reaproveitados entre rodadas
async function pedido(solic = RENATO) {
  const id = ID0 + (++nPed), prot = "DEM-20261221-" + RODADA + String(nPed).padStart(2, "0");
  await q("insert into public.demandas (id, projeto, titulo) overriding system value values ($1, 'teste', 'cenário D8')", [id]);
  await q("insert into estudio_joana.pedidos (protocolo, pedido_id, demanda, projeto, solicitante, solicitante_nome, texto_sha256, canal) values ($1, $2, $3, 'teste', $4, 'Fictício', $5, 'joana')",
    [prot, "ped-" + crypto.randomBytes(12).toString("hex"), id, solic, "a".repeat(64)]);
  return prot;
}
async function mensagem(prot, texto, anexos = []) {
  const seq = Number((await um("select estudio_joana._evento($1, 'mensagem_solicitante', 'solicitante', 'Fictício', $2, '{}'::jsonb, $3) x", [prot, texto, "mensagem:cen-" + RODADA.toLowerCase() + String(++nMsg).padStart(18, "0")])).x.seq);
  if (anexos.length) await q("select estudio_joana._gravar_anexos($1, $2, $3::jsonb)", [prot, seq, JSON.stringify(anexos)]);
  return seq;
}
const respostas = (prot) => q("select seq, texto, dados, fonte from estudio_joana.eventos where protocolo = $1 and tipo = 'resposta_joana' order by seq", [prot]);
// a quem cada resposta responde: v5.4 grava dados.responde_a; no v4 a ligação é pelo idem determinístico da integral (fonte)
async function ligacoes(prot) {
  const out = {};
  for (const r of await respostas(prot)) {
    const alvo = r.dados?.responde_a ?? (await um("select seq from estudio_joana.eventos where protocolo = $1 and tipo = 'mensagem_solicitante' and 'responder:' || joana_memoria._idem($1, seq) = $2", [prot, r.fonte]))?.seq;
    (out[alvo] ||= []).push(r.texto);
  }
  return out;
}
const recuperar = async () => (await um("select public.joana_integral_recuperar() r")).r;
const envelhecer = (prot, seq) => q("update joana_memoria.chamadas set ultima_em = ultima_em - interval '25 seconds', em = em - interval '25 seconds' where protocolo = $1 and seq_origem = $2", [prot, seq]);

test(`[${ALVO}] C-6: service_role tem EXECUTE explícito na trava, recuperação, imagens e joana_integral (as chamadas deste teste rodam com esse papel)`, async () => {
  const r = await um(`select bool_and(has_function_privilege('service_role', f, 'execute')) ok from unnest(array['public.joana_integral_trava(text,jsonb)','public.joana_integral_recuperar()','public.joana_integral_imagens(jsonb)','public.joana_integral(text,jsonb)']) f`);
  assert.equal(r.ok, true);
  for (const f of ["public.joana_integral_trava(text,jsonb)", "public.joana_integral_imagens(jsonb)"])
    assert.equal((await um("select has_function_privilege('authenticated', $1, 'execute') a", [f])).a, false, f);
});
test(`[${ALVO}] C-1: a porta 'responder' recebe responde_a = seq da mensagem, SEM login MCP (${V54 ? "o D4 v5.5 aceita pela trava da integral" : "porta v4 de hoje"})`, async () => {
  const p = await pedido(), s = await mensagem(p, "M1 primeira mensagem");
  const r = await atender({ protocolo: p, seq: s }, dep);
  assert.equal(r.feito, true, r.motivo);
  const ult = portaResponder.at(-1); assert.equal(ult.responde_a, s);
  assert.equal("login_mcp" in ult, false);
  assert.deepEqual(await ligacoes(p), { [s]: ["Resposta a M1."] });
});
test(`[${ALVO}] C-3: duas mensagens seguidas, respondidas em ordem — a resposta da 1ª não encerra a 2ª`, async () => {
  const p = await pedido(), s1 = await mensagem(p, "M3 primeira"), s2 = await mensagem(p, "M4 segunda, logo em seguida");
  assert.equal((await atender({ protocolo: p, seq: s1 }, dep)).feito, true);
  const r2 = await atender({ protocolo: p, seq: s2 }, dep);
  assert.equal(r2.feito, true, r2.motivo);
  assert.deepEqual(await ligacoes(p), { [s1]: ["Resposta a M3."], [s2]: ["Resposta a M4."] });
});
test(`[${ALVO}] respostas FORA DE ORDEM: a 2ª respondida antes da 1ª — a 1ª continua sendo atendida`, async () => {
  const p = await pedido(), s1 = await mensagem(p, "M5 primeira"), s2 = await mensagem(p, "M6 segunda");
  assert.equal((await atender({ protocolo: p, seq: s2 }, dep)).feito, true);
  const r1 = await atender({ protocolo: p, seq: s1 }, dep);
  if (!PORMSG) {   // D4 v5.5: responde_a cobre o fio ATÉ a mensagem → a resposta da 2ª fecha a 1ª (uma resposta só, nenhuma duplicada)
    assert.equal(r1.feito, false); assert.match(r1.motivo, /ja_respondida|já respondida/); assert.deepEqual(await ligacoes(p), { [s2]: ["Resposta a M6."] });
    const rc = await um("select situacao, resposta from estudio_joana.recebimento where evento = $1", [s1]); assert.equal(rc.situacao, "respondida");
    assert.equal((await um("select joana_memoria._integral_cuida($1, $2) c", [p, s1])).c, true, "voltaria ao ChatGPT (duplicaria)");
    return; }
  assert.equal(r1.feito, true, r1.motivo);
  assert.deepEqual(await ligacoes(p), { [s1]: ["Resposta a M5."], [s2]: ["Resposta a M6."] });
});
test(`[${ALVO}] SIMULTÂNEAS: duas seguidas + a 1ª chamada duas vezes + outra pessoa, tudo ao mesmo tempo — uma resposta por mensagem, sem vazar`, async () => {
  const p = await pedido(), po = await pedido(OUTRA);
  const s1 = await mensagem(p, "M7 primeira"), s2 = await mensagem(p, "M8 segunda"), so = await mensagem(po, "M9 de outra pessoa");
  atraso.set("M7", 250); atraso.set("M8", 80);
  const rs = await Promise.all([atender({ protocolo: p, seq: s1 }, dep), atender({ protocolo: p, seq: s2 }, dep), atender({ protocolo: p, seq: s1 }, dep), atender({ protocolo: po, seq: so }, dep)]);
  atraso.clear();
  assert.ok(rs[2].feito === false || rs[0].feito === false, "a mesma mensagem respondeu duas vezes");
  const lig = await ligacoes(p);
  for (const v of Object.values(lig)) assert.equal(v.length, 1, "duas respostas para a mesma mensagem");
  if (!PORMSG) { assert.ok(Object.keys(lig).length >= 1);   // v5.5: a 2ª (mais rápida) fecha a 1ª pelo fio — nenhuma sem resposta na caixa
    for (const s of [s1, s2]) assert.notEqual((await um("select situacao from estudio_joana.recebimento where evento = $1", [s])).situacao, "pendente"); }
  else assert.deepEqual(await ligacoes(p), { [s1]: ["Resposta a M7."], [s2]: ["Resposta a M8."] });
  assert.deepEqual(await ligacoes(po), { [so]: ["Resposta a M9."] });
  for (const r of await respostas(p)) assert.doesNotMatch(r.texto, /M9/);
});
test(`[${ALVO}] RECUPERAÇÃO: a 1ª cai no meio, a 2ª é respondida; a agenda chama de novo SÓ a 1ª; no fim, uma resposta para cada`, async () => {
  const p = await pedido(), s1 = await mensagem(p, "M10 vai cair"), s2 = await mensagem(p, "M11 segue normal");
  falha.add("M10");
  assert.equal((await atender({ protocolo: p, seq: s1 }, dep)).feito, false);
  const r2 = await atender({ protocolo: p, seq: s2 }, dep);
  await envelhecer(p, s1); await envelhecer(p, s2);
  const rec = await recuperar();
  if (!PORMSG) {   // v5.5: a resposta da 2ª fecha a 1ª pelo fio; a recuperação NÃO rechama nem devolve ao ChatGPT (sem duplicar)
    assert.equal(r2.feito, true); assert.ok(rec);
    assert.ok((await um("select concluida_em from joana_memoria.chamadas where protocolo = $1 and seq_origem = $2", [p, s1])).concluida_em, "a recuperação deveria fechar a 1ª, não rechamar");
    const r1 = await atender({ protocolo: p, seq: s1 }, dep); assert.equal(r1.feito, false); assert.equal((await respostas(p)).length, 1);
  } else {
    assert.equal(r2.feito, true); assert.equal(rec.rechamadas, 1);
    assert.equal((await atender({ protocolo: p, seq: s1 }, dep)).feito, true);
    assert.deepEqual(await ligacoes(p), { [s1]: ["Resposta a M10."], [s2]: ["Resposta a M11."] });
    assert.equal((await recuperar()).rechamadas, 0, "rechamou depois de tudo respondido");
  }
});
test(`[${ALVO}] caminho anterior: resposta SEM vínculo (ChatGPT antigo) conta só para a última mensagem antes dela`, async () => {
  const p = await pedido(), s1 = await mensagem(p, "M12 primeira"), s2 = await mensagem(p, "M13 segunda");
  const leg = { protocolo: p, idem: "abc-" + crypto.randomBytes(12).toString("hex"), texto: "resposta antiga sem vínculo" };
  if (V54) leg.login_mcp = JOANA_MCP;
  assert.ok([200, 201].includes((await rpc("estudio_joana", { op: "responder", p: leg })).status));
  assert.equal((await um("select joana_memoria._respondida($1, $2) a", [p, s1])).a, V54);   // v1.5: no v5.5 a fonte é a caixa do D4
  assert.equal((await um("select joana_memoria._respondida($1, $2) a", [p, s2])).a, true);
  const r1 = await atender({ protocolo: p, seq: s1 }, dep);
  if (V54) assert.equal(r1.feito, false);   // v5.5: resposta SEM vínculo cobre o que chegou até a hora de origem dela (as duas), por desenho do D4
  else assert.equal(r1.feito, true, r1.motivo);
  assert.equal((await atender({ protocolo: p, seq: s2 }, dep)).feito, false);
});
test(`[${ALVO}] queda ENTRE a resposta gravada e o 'concluir': a recuperação não responde de novo nem devolve ao ChatGPT`, async () => {
  const p = await pedido(), s = await mensagem(p, "M18 a função cai logo depois de responder");
  assert.equal((await rpc("joana_integral_trava", { op: "reservar", p: { protocolo: p, seq: s, segredo: dep.segredo } })).pode, true);
  // o núcleo responde (grava na cadeia) e a função morre antes de concluir: a reserva vence, a chamada fica aberta
  const r0 = await responder({ protocolo: p, seq: s }, { ...dep, login_mcp: null }); assert.equal(r0.feito, true);
  await q("update joana_memoria.chamadas set lease_ate = now() - interval '1 second' where protocolo = $1 and seq_origem = $2", [p, s]);
  await envelhecer(p, s);
  assert.equal((await recuperar()).rechamadas, 0, "rechamou mensagem já respondida");
  const c = await um("select concluida_em, devolvida_em from joana_memoria.chamadas where protocolo = $1 and seq_origem = $2", [p, s]);
  assert.ok(c.concluida_em); assert.equal(c.devolvida_em, null);
  assert.equal((await um("select joana_memoria._integral_cuida($1, $2) c", [p, s])).c, true, "voltaria para a caixa do ChatGPT");
  assert.equal((await respostas(p)).length, 1);
});
if (V54) test(`[${ALVO}] sem duplicidade com a Joana do ChatGPT: ela responde pela caixa (responde_a) antes — a integral não grava outra`, async () => {
  const p = await pedido(), s = await mensagem(p, "M14 as duas Joanas");
  assert.equal((await rpc("estudio_joana", { op: "responder", p: { protocolo: p, idem: "chg-" + crypto.randomBytes(12).toString("hex"), texto: "Resposta da Joana pelo ChatGPT.", responde_a: s, login_mcp: JOANA_MCP } })).status, 201);
  const r = await atender({ protocolo: p, seq: s }, dep);
  assert.equal(r.feito, false); assert.equal((await respostas(p)).length, 1);
  assert.ok((await um("select concluida_em from joana_memoria.chamadas where protocolo = $1 and seq_origem = $2", [p, s])).concluida_em);
});
test(`[${ALVO}] imagens preservadas (v1.2): texto, imagem e novo texto no mesmo protocolo — a imagem vai só com a sua mensagem`, async () => {
  const corpo = "ESTUDIO-CADASTRO/1 ciencia teste anexos_para_joana " + ALVO;
  const b64u = (b) => Buffer.from(b).toString("base64url");
  if (!(await um("select count(*)::int n from estudio_joana.ciencias where projeto = 'teste' and revogada_em is null")).n)
    await q("insert into estudio_joana.ciencias (projeto, escopo, por, texto, corpo, assinatura) values ('teste', 'anexos_para_joana', 'renato.couto', 'ciente (teste)', $1, $2::jsonb)",
      [corpo, JSON.stringify({ credencial: "credencial-teste", autenticador: "A".repeat(60), cliente: b64u(JSON.stringify({ type: "webauthn.get", challenge: b64u(crypto.createHash("sha256").update(corpo).digest()) })), assinatura: "S".repeat(80) })]);
  const png = new Uint8Array(fs.readFileSync(path.join(RAIZ, "v15/testes/imagens/p1.png"))), h = sha(png);
  const p = await pedido(); baixados.set(`teste/${RENATO}/${h}`, png);
  const s1 = await mensagem(p, "M15 texto");
  const s2 = await mensagem(p, "M16 veja o print", [{ sha256: h, nome: "print.png", tipo: "image/png", tamanho: png.length, origem: "imagem_marcada" }]);
  const s3 = await mensagem(p, "M17 novo texto");
  const ped = []; const espiaModelo = async function* (x) { ped.push(x); yield* modelo(x); };
  const d2 = { ...dep, modelo: espiaModelo };
  const r = [await atender({ protocolo: p, seq: s1 }, d2), await atender({ protocolo: p, seq: s2 }, d2), await atender({ protocolo: p, seq: s3 }, d2)];
  assert.deepEqual(r.map((x) => x.imagens), [0, 1, 0]);
  // v1.4 (A-1): o texto seguinte à mensagem com imagem recebe a imagem ANTERIOR de volta (marcada como anterior)
  assert.deepEqual(r.map((x) => x.imagens_anteriores), [0, 0, 1]);
  const imgsPorPedido = ped.map((x) => x.input.flatMap((i) => Array.isArray(i.content) ? i.content.filter((c) => c.type === "input_image") : []).length);
  assert.deepEqual(imgsPorPedido, [0, 1, 1]);
  assert.deepEqual(await ligacoes(p), { [s1]: ["Resposta a M15."], [s2]: ["Resposta a M16."], [s3]: ["Resposta a M17."] });
});

// ---- v1.5: autenticação da Joana rápida na porta do D4 v5.5, mensagem que chega DURANTE a resposta, duplicidade com o ChatGPT ----
if (V54) test(`[${ALVO}] autenticação: sem login MCP, a porta só aceita a integral com a trava DELA segurando ESTA mensagem agora`, async () => {
  const p = await pedido(), s1 = await mensagem(p, "M20 trava"), s2 = await mensagem(p, "M21 outra");
  const idem = async (s) => "jin-" + sha(`${p}|${s}`).slice(0, 24);
  const porta = (x) => rpc("estudio_joana", { op: "responder", p: { protocolo: p, texto: "tentativa sem trava", ...x } });
  assert.equal((await porta({ idem: await idem(s1), responde_a: s1 })).status, 403, "sem trava nenhuma");
  assert.equal((await rpc("joana_integral_trava", { op: "reservar", p: { protocolo: p, seq: s1, segredo: dep.segredo } })).pode, true);
  assert.equal((await rpc("joana_integral_trava", { op: "reservar", p: { protocolo: p, seq: s1, segredo: "0".repeat(64) } })).status, 403, "segredo errado");
  assert.equal((await porta({ idem: await idem(s2), responde_a: s2 })).status, 403, "idem de OUTRA mensagem (sem trava)");
  assert.equal((await porta({ idem: await idem(s1), responde_a: s2 })).status, 409, "responde_a diferente da mensagem travada");
  assert.equal((await porta({ idem: "abc-" + crypto.randomBytes(12).toString("hex"), responde_a: s1 })).status, 403, "idem que não é o da integral");
  await q("update joana_memoria.chamadas set lease_ate = now() - interval '1 second' where protocolo = $1 and seq_origem = $2", [p, s1]);
  assert.equal((await porta({ idem: await idem(s1), responde_a: s1 })).status, 403, "trava vencida (resposta atrasada)");
  await q("update joana_memoria.chamadas set lease_ate = now() + interval '60 seconds', devolvida_em = now() where protocolo = $1 and seq_origem = $2", [p, s1]);
  assert.equal((await porta({ idem: await idem(s1), responde_a: s1 })).status, 403, "já devolvida ao ChatGPT");
  assert.equal((await respostas(p)).length, 0, "nada gravado");
});
test(`[${ALVO}] mensagem que chega DURANTE a resposta anterior (streaming): é atendida pela integral, não some`, async () => {
  const p = await pedido(), s1 = await mensagem(p, "M22 resposta longa");
  let s2; atraso.set("M22", 300);
  const corre = atender({ protocolo: p, seq: s1 }, dep);
  await new Promise((r) => setTimeout(r, 100)); s2 = await mensagem(p, "M23 chegou no meio");
  assert.equal((await corre).feito, true); atraso.clear();
  assert.equal((await um("select joana_memoria._respondida($1, $2) a", [p, s2])).a, false, "a 2ª ficou como respondida sem resposta");
  assert.equal((await um("select joana_memoria._integral_cuida($1, $2) c", [p, s2])).c, true);
  const r2 = await atender({ protocolo: p, seq: s2 }, dep); assert.equal(r2.feito, true, r2.motivo);
  assert.deepEqual(await ligacoes(p), { [s1]: ["Resposta a M22."], [s2]: ["Resposta a M23."] });
});
if (V54) test(`[${ALVO}] duplicidade: a integral respondeu; a Joana do ChatGPT responde depois SEM responde_a → 409, nada gravado`, async () => {
  const p = await pedido(), s = await mensagem(p, "M24 já respondida pela integral");
  assert.equal((await atender({ protocolo: p, seq: s }, dep)).feito, true);
  const r = await rpc("estudio_joana", { op: "responder", p: { protocolo: p, idem: "chg-" + crypto.randomBytes(12).toString("hex"), texto: "Resposta do ChatGPT atrasada.", login_mcp: JOANA_MCP } });
  assert.equal(r.status, 409); assert.equal((await respostas(p)).length, 1);
});
test(`[${ALVO}] recuperação: a v0.2 só manda ao ChatGPT o que a integral devolveu; o que ela atende não sai duas vezes`, async () => {
  const p = await pedido(), s = await mensagem(p, "M25 integral cuida");
  assert.equal((await um("select joana_memoria._integral_cuida($1, $2) c", [p, s])).c, true);
  for (let i = 0; i < 5; i++) { falha.add("M25"); await atender({ protocolo: p, seq: s }, dep); await q("update joana_memoria.chamadas set lease_ate = null where protocolo = $1 and seq_origem = $2", [p, s]); }
  falha.clear();
  const c = await um("select devolvida_em from joana_memoria.chamadas where protocolo = $1 and seq_origem = $2", [p, s]);
  if (c.devolvida_em) { assert.equal((await um("select joana_memoria._integral_cuida($1, $2) c", [p, s])).c, false, "devolvida volta ao caminho anterior");
    assert.equal((await atender({ protocolo: p, seq: s }, dep)).feito, false, "devolvida não é respondida pela integral"); }
  assert.equal((await respostas(p)).length, 0);
});
test.after(async () => { await pool.end(); oai.close(); if (!V54) execFileSync(path.join(RAIZ, "pg.sh"), ["down"], { stdio: "ignore" }); });
