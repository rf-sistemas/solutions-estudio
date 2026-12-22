// D4 · Demanda nº 20 · v5.3 — INTEGRAÇÃO, em ambiente isolado, do canal do Estúdio (v5.2/v5.3) com o RECEBIMENTO AUTOMÁTICO v0.2 ORIGINAL
// do D1 (solutions-estudio claude/d1-eventos-estudio @f3e6a01): o SQL (prova_eventos_v02.sql + agenda + volta) e o núcleo da Edge
// (mcp-eventos-prova/nucleo.ts) são lidos por git show e usados SEM MUDANÇA. Postgres 16 descartável (template base, que já traz a P0 do
// D1), dados fictícios, callback da Joana SIMULADO (nenhuma rede). Onde o laboratório não tem a peça do Supabase, ela é imitada só aqui:
// net.http_post registra a chamada (para o teste repassá-la ao despacho, como a Edge faz) e cron.job ganha active + job_run_details do pg_cron.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { banco, PSQL, JOANA_MCP, OUTRO_LOGIN_MCP, CARLA, hex, pid } from "./apoio/banco.mjs";
import { ferramentasJoanaEstudio } from "../mcp/joana-estudio.ts";

const RAIZ = new URL("../../", import.meta.url).pathname, D4DIR = new URL("../", import.meta.url).pathname;
const GIT = process.env.D4_GIT || RAIZ, V02 = "f3e6a014292cc17420d39ff55c8e291afcdfc7ca";
const git = (...a) => execFileSync("git", ["-C", GIT, ...a], { maxBuffer: 64 << 20 }).toString();
const ORIG = Object.fromEntries(["supabase/prova/prova_eventos_v02.sql", "supabase/prova/prova_eventos_v02_agenda.sql", "supabase/prova/prova_eventos_v02_volta.sql",
  "supabase/prova/prova_eventos_p0.sql", "supabase/functions/mcp-eventos-prova/nucleo.ts", "supabase/functions/mcp-eventos-prova/index.ts"].map((f) => [f, git("show", `${V02}:${f}`)]));
const sha = (t) => createHash("sha256").update(t).digest("hex");
const tmp = mkdtempSync(join(tmpdir(), "d4-v02-")); writeFileSync(join(tmp, "nucleo.ts"), ORIG["supabase/functions/mcp-eventos-prova/nucleo.ts"]);
const N = await import(pathToFileURL(join(tmp, "nucleo.ts")).href);   // o núcleo da Edge do D1, sem mudança
const SUF = (process.env.D4_DB || "d4").replace(/[^a-z0-9]/g, "");
const psql = (args, input) => execSync(`${PSQL} ${args}`, { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });

const DB = `rv02_${SUF}`;
psql(`-q -c "drop database if exists ${DB}" -c "create database ${DB} template base"`);
psql(`-d ${DB} -q -1 -v ON_ERROR_STOP=1 -f -`, readFileSync(join(D4DIR, "sql/d4_joana_estudio.sql"), "utf8"));
psql(`-d ${DB} -q -v ON_ERROR_STOP=1 -f -`, execFileSync(process.execPath, [join(D4DIR, "testes/apoio/acessos-ficticios.mjs")], { encoding: "utf8" }));
// imitação MÍNIMA do Supabase que só o laboratório precisa (não é código do D1 nem do D4 de produção)
psql(`-d ${DB} -q -v ON_ERROR_STOP=1 -f -`, `
  create table if not exists net.d4_chamadas (id bigserial primary key, url text, body jsonb, em timestamptz default clock_timestamp());
  create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000)
    returns bigint language sql as $$ insert into net.d4_chamadas (url, body) values (url, body) returning id $$;
  alter table cron.job add column if not exists active boolean not null default true;
  create table if not exists cron.job_run_details (runid bigserial primary key, jobid bigint, status text, return_message text, start_time timestamptz, end_time timestamptz);`);
psql(`-d ${DB} -q -v ON_ERROR_STOP=1 -f -`, ORIG["supabase/prova/prova_eventos_v02.sql"]);   // o v0.2 do D1, sem mudança
const b = banco(DB);
const ev = (op, p = {}) => b.js(`select public.prova_eventos('${op}', $j$${JSON.stringify(p).replace(/\$j\$/g, "")}$j$::jsonb)`, false);

// o callback da Joana (simulado): responde o desafio da inscrição e guarda cada evento recebido; `status` controla a resposta
const callback = { recebidos: [], status: 200 };
const deps = {
  rpc: async (op, p) => ev(op, p),
  buscar: async (url, init) => {
    const corpo = JSON.parse(init.body);
    if (corpo.type === "verification") return new Response(JSON.stringify({ challenge: corpo.challenge }), { status: 200 });
    callback.recebidos.push({ url, corpo, bruto: init.body, headers: init.headers });
    return new Response("{}", { status: callback.status });
  },
  permitida: async (url) => ({ ok: true, host: new URL(url).hostname }),
  agora: () => Date.now(),
};
const SEGREDO = "whsec_" + Buffer.from("segredo-ficticio-de-teste-0123456789").toString("base64");
const assinar = (uid, url = "https://joana.exemplo.com/eventos") =>
  N.tratar({ jsonrpc: "2.0", id: 1, method: "events/subscribe", params: { name: N.EVENTO_ESTUDIO, delivery: { mode: "webhook", url, secret: SEGREDO } } }, uid, deps);
/** o ciclo da agenda do D1 (prova_eventos_ciclo, original) e o despacho que a Edge faria para cada chamada registrada */
async function ciclo() {
  const de = Number(b.run("select coalesce(max(id), 0) from net.d4_chamadas", false));
  const r = b.js("select public.prova_eventos_ciclo()", false);
  for (const c of JSON.parse(b.run(`select coalesce(jsonb_agg(body order by id), '[]') from net.d4_chamadas where id > ${de}`, false)))
    await N.despachar(c.envio, c.token, deps);
  b.run(`insert into cron.job_run_details (jobid, status, start_time, end_time) select jobid, 'succeeded', clock_timestamp(), clock_timestamp() from cron.job where jobname = 'eventos-estudio'`, false);
  return r;
}
const reg = (t = "Pedido fictício " + hex(6)) => b.rpc("registrar", { pedido_id: pid(), projeto: "teste", solicitante: CARLA, solicitante_nome: "Carla Fictícia", texto: t });
const msg = (prot, texto) => b.rpc("mensagem", { protocolo: prot, solicitante: CARLA, idem: "msg-" + hex(24), texto });
const conversa = (prot) => b.rpc("conversa", { protocolo: prot, solicitante: CARLA });
// v5.5 · item 1: a confirmação técnica é só o registro interno (recebimento.confirmado_em); nada entra na cadeia da conversa
const confirmacoes = (prot) => Number(b.run(`select count(*) from estudio_joana.recebimento where protocolo = '${prot}' and confirmado_em is not null`, false));
const deste = (prot) => callback.recebidos.filter((x) => x.corpo.data?.protocolo === prot);
const zf = new Proxy({}, { get: () => (..._a) => zf });
const mcp = {}; ferramentasJoanaEstudio((n, _d, _s, fn) => (mcp[n] = fn), zf, b.rpcAsync, { loginMcp: JOANA_MCP });

test("V00 os originais do D1 entram SEM MUDANÇA e o canal do D4 não escreve em prova_eventos", () => {
  // o que roda aqui é exatamente o que está no commit f3e6a01 (sha256 de cada arquivo, para o relatório)
  for (const [f, t] of Object.entries(ORIG)) assert.equal(sha(t), sha(git("show", `${V02}:${f}`)), f);
  const sql = readFileSync(join(D4DIR, "sql/d4_joana_estudio.sql"), "utf8").replace(/--.*$/gm, "");
  assert.doesNotMatch(sql, /(insert\s+into|update|delete\s+from|truncate|alter\s+table|create\s+trigger[^;]*on)\s+prova_eventos\./i);
  assert.equal(N.VERSAO, "mcp-eventos-prova v0.2");
});

test("V01 inscrição: só o login próprio da Joana assina o evento solutions.estudio.mensagem (desafio assinado do D1)", async () => {
  const r = await assinar(JOANA_MCP); assert.ok(r.result?.id, JSON.stringify(r)); assert.ok(Date.parse(r.result.refreshBefore) > Date.now());
  const x = await assinar(OUTRO_LOGIN_MCP, "https://outro.exemplo.com/eventos"); assert.equal(x.error?.code, -32003);
});

test("V02 mensagem nova → evento SEM texto (HMAC do D1 confere) → a Joana lê com estudio_mensagem; o v0.2 é compatível com o esquema v5.3", async () => {
  const r = reg("Quero um relatório de entregas"); msg(r.protocolo, "Pode ser em PDF?");
  await ciclo();
  const evs = deste(r.protocolo); assert.equal(evs.length, 2);
  assert.deepEqual(evs.map((e) => e.corpo.data.tipo), ["pedido", "mensagem_solicitante"]);
  assert.doesNotMatch(JSON.stringify(evs), /relatório|PDF/);                                       // o evento não leva texto
  const h = evs[0].headers; assert.equal(h["webhook-signature"], await N.assinar(SEGREDO, h["webhook-id"], Number(h["webhook-timestamp"]), evs[0].bruto));
  const lido = await N.tratar({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "estudio_mensagem", arguments: { protocolo: r.protocolo, seq: evs[1].corpo.data.seq } } }, JOANA_MCP, deps);
  const m = JSON.parse(lido.result.content[0].text); assert.equal(m.texto, "Pode ser em PDF?"); assert.equal(m.projeto, "teste"); assert.equal(m.anexos, 0);
  const negado = await N.tratar({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "estudio_mensagem", arguments: { protocolo: r.protocolo, seq: evs[1].corpo.data.seq } } }, OUTRO_LOGIN_MCP, deps);
  assert.equal(negado.result.isError, true);
});

test("V03 confirmação TÉCNICA (entrega 2xx do evento) separada da resposta DEFINITIVA da Joana; nada duplicado", async () => {
  const r = reg(); await ciclo();
  const [e] = deste(r.protocolo); assert.ok(e);
  let c = conversa(r.protocolo);
  const conf = c.eventos.filter((x) => x.tipo === "recebimento_confirmado");
  assert.equal(conf.length, 0, "v5.5: nenhuma mensagem automática na conversa"); assert.equal(confirmacoes(r.protocolo), 1);
  assert.equal(b.run(`select confirmacao_origem from estudio_joana.recebimento where evento = ${e.corpo.data.seq}`, false), "v0.2");
  assert.equal(b.run(`select count(*) from estudio_joana.eventos where protocolo = '${r.protocolo}' and tipo = 'recebimento_confirmado'`, false), "0");
  assert.equal(c.situacao, "recebido", "a confirmação técnica não é resposta: o pedido continua esperando a Joana");
  const entregue = b.run(`select entregue_em from prova_eventos.envios where event_id = '${e.corpo.eventId}'`, false);
  assert.equal(Date.parse(b.run(`select confirmado_em from estudio_joana.recebimento where evento = ${e.corpo.data.seq}`, false)), Date.parse(entregue), "hora da entrega");
  // resposta definitiva: estudio_responder com responde_a (o idem da mensagem) — e depois o estudio_confirmar do D1
  const resp = await mcp.estudio_responder({ protocolo: r.protocolo, texto: "Oi Carla, vou cuidar disso.", responde_a: e.corpo.data.seq });
  assert.equal(resp.ja_existia, false);
  assert.equal((await mcp.estudio_responder({ protocolo: r.protocolo, texto: "repetida", responde_a: e.corpo.data.seq })).ja_respondida, true);
  const ok = await N.tratar({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "estudio_confirmar", arguments: { eventId: e.corpo.eventId } } }, JOANA_MCP, deps);
  assert.ok(JSON.parse(ok.result.content[0].text).confirmado_em);
  c = conversa(r.protocolo); assert.equal(c.situacao, "em_conversa");
  assert.equal(c.eventos.filter((x) => x.tipo === "resposta_joana").length, 1); assert.equal(confirmacoes(r.protocolo), 1);
  const t = b.rpc("recebimento_tempos", { login_mcp: JOANA_MCP, protocolo: r.protocolo }).itens[0];
  assert.ok(t.ate_confirmacao_s >= 0 && t.ate_confirmacao_s <= t.ate_resposta_s, JSON.stringify(t));
});

test("V04 sem duplicidade: ciclos repetidos não reenviam; duas assinaturas = dois eventos e UMA confirmação técnica", async () => {
  await assinar(JOANA_MCP, "https://joana-reserva.exemplo.com/eventos");
  const r = reg(); await ciclo(); await ciclo(); await ciclo();
  const evs = deste(r.protocolo);
  assert.equal(evs.length, 2, "um evento por assinatura"); assert.notEqual(evs[0].corpo.eventId, evs[1].corpo.eventId);
  assert.equal(b.run(`select count(*) from prova_eventos.envios where corpo::jsonb #>> '{data,protocolo}' = '${r.protocolo}'`, false), "2");
  conversa(r.protocolo); assert.equal(confirmacoes(r.protocolo), 1);
  for (let i = 0; i < 3; i++) conversa(r.protocolo);                                              // leituras repetidas não confirmam de novo
  assert.equal(confirmacoes(r.protocolo), 1);
  b.run(`update prova_eventos.assinaturas set cancelada_em = now() where url = 'https://joana-reserva.exemplo.com/eventos'`, false);   // volta a uma assinatura
});

test("V05 queda do callback: sem entrega não há confirmação; a nova tentativa do D1 (mesmo eventId) entrega e confirma UMA vez", async () => {
  callback.status = 503; const r = reg(); await ciclo();
  const [e] = deste(r.protocolo); assert.ok(e); assert.equal(confirmacoes(r.protocolo), 0);
  assert.equal(conversa(r.protocolo).eventos.filter((x) => x.tipo === "recebimento_confirmado").length, 0);
  callback.status = 200;
  b.run(`update prova_eventos.envios set criado_em = criado_em - interval '3 minutes' where event_id = '${e.corpo.eventId}'`, false);   // passa a espera 2^1 min
  await ciclo();
  const evs = deste(r.protocolo); assert.equal(evs.length, 2); assert.equal(evs[1].corpo.eventId, e.corpo.eventId, "mesmo eventId");
  conversa(r.protocolo); assert.equal(confirmacoes(r.protocolo), 1);
  await ciclo(); conversa(r.protocolo); assert.equal(confirmacoes(r.protocolo), 1);
});

test("V06 evento ESGOTADO (5 tentativas): o v0.2 para; a mensagem continua na caixa da Joana (recuperação) e o monitor avisa", async () => {
  callback.status = 500; const r = reg(); await ciclo();
  const [e] = deste(r.protocolo);
  for (let i = 0; i < 6; i++) { b.run(`update prova_eventos.envios set criado_em = criado_em - interval '40 minutes' where event_id = '${e.corpo.eventId}'`, false); await ciclo(); }
  assert.equal(b.run(`select tentativas from prova_eventos.envios where event_id = '${e.corpo.eventId}'`, false), "5");
  callback.status = 200;
  const it = b.rpc("recebimento_proximos", { login_mcp: JOANA_MCP, consumidor: "joana-chatgpt", limite: 50 }).itens.find((i) => i.protocolo === r.protocolo);
  assert.ok(it, "a caixa da Joana ainda entrega a mensagem"); assert.ok(!it.confirmado_em);
  const m = b.js("select public.estudio_joana_monitor()", false);
  assert.ok(m.envios.esgotados_sem_resposta >= 1); assert.ok(m.motivos.includes("há eventos esgotados sem resposta (a mensagem continua na caixa da Joana)"));
  b.rpc("responder", { login_mcp: JOANA_MCP, protocolo: r.protocolo, texto: "Respondido pela caixa.", responde_a: it.evento, idem: it.idem_resposta });
});

test("V07 compatibilidade — lacunas do v0.2 que a caixa do D4 cobre: mensagem anterior à assinatura e pedido de correção não viram evento", async () => {
  b.run(`update prova_eventos.assinaturas set criada_em = now() where cancelada_em is null`, false);   // como uma assinatura nova
  const antes = reg(); await new Promise((ok) => setTimeout(ok, 20));
  b.run(`update prova_eventos.assinaturas set criada_em = now() where cancelada_em is null`, false);
  await ciclo();
  assert.equal(deste(antes.protocolo).length, 0, "o v0.2 só emite o que chegou depois da assinatura");
  const s = b.rpc("recebimento_situacao", { login_mcp: JOANA_MCP, protocolo: antes.protocolo });
  assert.equal(s.contagem.pendentes + s.contagem.recebidas, 1, "a caixa do D4 tem a mensagem");
  assert.equal(b.js("select public.estudio_joana_monitor()", false).caixa.sem_confirmacao >= 1, true);
  const it = b.rpc("recebimento_proximos", { login_mcp: JOANA_MCP, consumidor: "joana-chatgpt", limite: 50 }).itens.find((i) => i.protocolo === antes.protocolo);
  b.rpc("responder", { login_mcp: JOANA_MCP, protocolo: antes.protocolo, texto: "Respondido pela caixa.", responde_a: it.evento, idem: it.idem_resposta });
});

test("V07-B a confirmação vem só do evento CERTO: outra inscrição não confirma; a entrega de uma mensagem não confirma a outra do mesmo pedido; hora = 1ª entrega; a caixa também confirma", () => {
  // linhas do v0.2 povoadas direto nas tabelas do D1 (só no laboratório) para fixar horas e inscrições
  const r = reg(); msg(r.protocolo, "Segunda mensagem fictícia");
  const [e1, e2] = b.run(`select string_agg(evento::text, ',' order by evento) from estudio_joana.recebimento where protocolo = '${r.protocolo}'`, false).split(",").map(Number);
  const real = b.run(`select id from prova_eventos.assinaturas where nome = 'solutions.estudio.mensagem' and cancelada_em is null order by criada_em limit 1`, false);
  const outra = "ass-outro-" + hex(8);
  b.run(`insert into prova_eventos.assinaturas (id, user_id, nome, url, host, segredo, verificada_em, refresh_before)
         values ('${outra}', '${JOANA_MCP}', 'outro.evento', 'https://outro.exemplo.com/e', 'outro.exemplo.com', 'whsec_ficticio', now(), now() + interval '20 hours')`, false);
  const envio = (ass, seq, quando) => b.run(`insert into prova_eventos.envios (event_id, assinatura, corpo, token_sha, tentativas, status_http, entregue_em)
    values ('evt_est_${hex(16)}', '${ass}', '{"data":{"protocolo":"${r.protocolo}","seq":${seq}}}', 'sha-ficticio', 1, 200, '${quando}')`, false);
  envio(outra, e1, "2026-12-21T10:00:01Z");
  conversa(r.protocolo); assert.equal(confirmacoes(r.protocolo), 0, "inscrição de outro evento não confirma");
  envio(real, e1, "2026-12-21T10:00:09Z"); envio(real, e1, "2026-12-21T10:00:05Z");
  const caixa = b.rpc("recebimento_proximos", { login_mcp: JOANA_MCP, consumidor: "v07b", limite: 50 }).itens.filter((i) => i.protocolo === r.protocolo);
  const i1 = caixa.find((i) => i.evento === e1), i2 = caixa.find((i) => i.evento === e2);
  assert.equal(Date.parse(i1.confirmado_em), Date.parse("2026-12-21T10:00:05Z"), "a caixa já confirma, com a hora da 1ª entrega");
  assert.ok(!i2.confirmado_em, "a outra mensagem do mesmo pedido segue sem confirmação");
  assert.equal(confirmacoes(r.protocolo), 1);
  for (const it of caixa) b.rpc("responder", { login_mcp: JOANA_MCP, protocolo: r.protocolo, texto: "Respondido (V07-B).", responde_a: it.evento, idem: it.idem_resposta });
});

test("V08 fonte de leitura do D5: assinatura, agenda, última execução e última verificação; ok → atenção → parado", async () => {
  psql(`-d ${DB} -q -v ON_ERROR_STOP=1 -f -`, ORIG["supabase/prova/prova_eventos_v02_agenda.sql"]);   // a agenda do D1, sem mudança
  await ciclo();
  let m = b.js("select public.estudio_joana_monitor()", false);
  assert.equal(m.contrato, "estudio_joana.monitor/1"); assert.equal(m.situacao, "ok", JSON.stringify(m.motivos));
  assert.deepEqual([m.agenda.existe, m.agenda.ativa, m.agenda.periodicidade], [true, true, "* * * * *"]);
  assert.equal(m.assinatura.valida, true); assert.ok(m.assinatura.horas_restantes > 23); assert.ok(m.assinatura.verificada_em);
  assert.equal(m.ultima_verificacao.resultado, "succeeded"); assert.ok(m.ultima_execucao_ok.agenda.em); assert.ok(m.ultima_execucao_ok.ultima_entrega_2xx);
  assert.doesNotMatch(JSON.stringify(m), /whsec_|exemplo\.com|Pedido fictício|Carla/);              // sem segredo, URL, texto ou pessoa
  b.run(`update prova_eventos.assinaturas set refresh_before = now() + interval '1 hour' where cancelada_em is null`, false);
  m = b.js("select public.estudio_joana_monitor()", false); assert.equal(m.situacao, "atencao"); assert.ok(m.motivos.includes("assinatura vence em menos de 2 h (renovar)"));
  b.run(`insert into cron.job_run_details (jobid, status, start_time, end_time) select jobid, 'failed', clock_timestamp(), clock_timestamp() from cron.job where jobname = 'eventos-estudio'`, false);
  m = b.js("select public.estudio_joana_monitor()", false); assert.ok(m.motivos.includes("última verificação falhou"));
  b.run(`update cron.job set active = false where jobname = 'eventos-estudio'`, false);
  m = b.js("select public.estudio_joana_monitor()", false); assert.equal(m.situacao, "parado");
  b.run(`update cron.job set active = true where jobname = 'eventos-estudio'`, false);
  b.run(`update cron.job_run_details set start_time = start_time - interval '1 hour', end_time = end_time - interval '1 hour'`, false);
  m = b.js("select public.estudio_joana_monitor()", false); assert.equal(m.situacao, "parado"); assert.ok(m.motivos.includes("última verificação há mais de 5 min"));
  b.run(`update prova_eventos.assinaturas set refresh_before = now() - interval '1 minute' where cancelada_em is null`, false);
  m = b.js("select public.estudio_joana_monitor()", false); assert.equal(m.assinatura.valida, false); assert.equal(m.situacao, "parado");
  b.run(`update prova_eventos.assinaturas set refresh_before = now() + interval '20 hours' where cancelada_em is null`, false);
  await ciclo(); assert.equal(b.js("select public.estudio_joana_monitor()", false).situacao, "ok");
});

test("V09 acesso do D5: o papel estudio_monitor_leitura (sem login) lê o monitor e nada mais; anon e authenticated não leem", () => {
  const como = (papel, sql) => b.tenta(`set role ${papel}; ${sql}`);
  assert.equal(como("estudio_monitor_leitura", "select public.estudio_joana_monitor()->>'contrato'").ok, true);
  for (const sql of ["select public.estudio_joana('versao', '{}')", "select count(*) from prova_eventos.envios", "select public.prova_eventos('situacao', '{}')",
                     "select count(*) from estudio_joana.recebimento"]) assert.equal(como("estudio_monitor_leitura", sql).ok, false, sql);
  for (const p of ["anon", "authenticated"]) assert.equal(como(p, "select public.estudio_joana_monitor()").ok, false, p);
  assert.equal(b.run("select rolcanlogin from pg_roles where rolname = 'estudio_monitor_leitura'", false), "f");
});

test("V10 volta do v0.2 (a do D1): o canal segue atendendo e confirmando pela caixa; o monitor mostra a agenda desligada", async () => {
  psql(`-d ${DB} -q -v ON_ERROR_STOP=1 -f -`, ORIG["supabase/prova/prova_eventos_v02_volta.sql"]);
  psql(`-d ${DB} -q -v ON_ERROR_STOP=1 -f -`, ORIG["supabase/prova/prova_eventos_p0.sql"]);
  const r = reg(); assert.equal(r.status, 201); assert.equal(conversa(r.protocolo).situacao, "recebido");
  const it = b.rpc("recebimento_proximos", { login_mcp: JOANA_MCP, consumidor: "joana-chatgpt", limite: 50 }).itens.find((i) => i.protocolo === r.protocolo);
  assert.equal(b.rpc("recebimento_confirmar", { login_mcp: JOANA_MCP, evento: it.evento }).status, 201);
  const m = b.js("select public.estudio_joana_monitor()", false); assert.equal(m.agenda.existe, false); assert.equal(m.situacao, "parado");
});
