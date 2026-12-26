// D8 · laboratório da retomada. REAIS: a Central (saldo, fila, emissão, cancela e gatilhos), os eventos v0.3 do D1 (SQL e núcleo da borda, com a proposta aplicada
// numa cópia) e o SQL desta pasta. SIMULADOS: pg_net, ChatGPT, sessões dos desenvolvedores e a passagem do tempo (as datas recuam).
import crypto from "node:crypto"; import fs from "node:fs"; import { spawn } from "node:child_process";
const { tratar, despachar, chaveDoSegredo } = await import(process.env.D8_NUCLEO);
const J = JSON.stringify, lit = (o) => `$d8l$${J(o)}$d8l$::jsonb`; export const JOANA = "a0000000-0000-4000-8000-0000000000cc", D1 = "dev1-claude", D3 = "desenvolvedor-3", T = (n) => `TSK-20261226-LAB00${n}`, EV = "solutions.estudio.retomada";
const avulso = (db, q) => new Promise((ok, ko) => { const [c, ...a] = process.env.D4_PSQL.split(" "), p = spawn(c, [...a, "-d", db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"]); let o = "", e = ""; p.stdout.on("data", (d) => (o += d)); p.stderr.on("data", (d) => (e += d));
  p.on("close", (s) => (s === 0 ? ok(o.trim()) : ko(new Error(e.match(/ERROR:\s+(.*)/)?.[1] ?? e)))); p.stdin.end(q); });
// D8_SESSAO=1: uma sessão por banco, reaproveitada e limpa a cada pedido (discard all), para percorrer milhares de minutos virtuais. Sem ela, um processo por pedido
const ses = new Map(), FIM = "--d8-fim--";
function sessao(db) { const [c, ...a] = process.env.D4_PSQL.split(" "), p = spawn(c, [...a, "-d", db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"]), s = { p, o: "", e: "", fila: Promise.resolve(), vez: null };
  p.stdout.on("data", (d) => { s.o += d; if (s.vez && s.o.endsWith(FIM + "\n")) { const v = s.vez, t = s.o.slice(0, -FIM.length - 1).trim(); s.vez = null; s.o = s.e = ""; v.ok(t); } }); p.stderr.on("data", (d) => (s.e += d)); p.stdin.on("error", () => {});
  p.on("close", () => { ses.delete(db); s.vez?.ko(new Error(s.e.match(/ERROR:\s+(.*)/)?.[1] ?? (s.e || "sessão encerrada"))); s.vez = null; }); return s; }
const reaproveitado = (db, q) => { const s0 = ses.get(db) ?? sessao(db); ses.set(db, s0); const r = s0.fila.then(() => new Promise((ok, ko) => { const s = ses.get(db) ?? sessao(db); ses.set(db, s); s.vez = { ok, ko }; s.p.stdin.write(q + "\n;\n\\echo " + FIM + "\ndiscard all;\n"); })); s0.fila = r.catch(() => {}); return r; };
export const psql = (db, q) => (process.env.D8_SESSAO && db !== "postgres" ? reaproveitado : avulso)(db, q), psqlAvulso = avulso;
let nb = 0, no = 0;
export async function novo({ ligar = true, assinar = true } = {}) {
  const db = `d8r_${process.pid}_${++nb}`; await psql("postgres", `create database ${db} template ${process.env.MOLDE ?? "d8base"}`); const run = (q) => psql(db, q), json = async (q) => JSON.parse(await run(q)), cru = (q) => run("set session_replication_role = replica; " + q);
  const l = { db, run, json, cru, recebidos: [], status: 200, desligarBanco: () => psql("postgres", `drop database ${db} with (force)`) };
  l.sql = (n) => run(fs.readFileSync(`${process.env.D8_PASTA}/${n}.sql`, "utf8"));
  l.ligar = (extra = {}) => run(`insert into pts_hml.config (chave, valor) values ('d8_retomada', ${lit({ ligado: true, funcoes: "https://lab.invalid/functions/v1", ...extra })}) on conflict (chave) do update set valor = excluded.valor`);
  if (ligar) await l.ligar();
  // ---- fatos da Central
  l.janela = async (min, agentes, escopo, inicio = 0) => Number(await cru(`insert into pts_hml.janelas (ordem_id, ord, assinatura, humano, agentes, anterior, inicio, fim, versao, escopo) values ('ORD-20261226-JAN' || lpad((nextval('net.req_seq') % 100000)::text, 5, '0'), '{}', '{}', 'renato.couto', ${lit(agentes)}, '{}', now() - interval '${inicio} minutes', now() + interval '${min} minutes', 'JANELA/2', ${escopo ? lit(escopo) : "null"}) returning id`));
  // ordem pelo caminho oficial: emitir_unico e, se couber, a cancela. Devolve o que a Central respondeu
  l.emitir = async (para, tarefa, fin, { min = 300, tipo = para === D3 ? "auditar" : "executar" } = {}) => { const cod = "ORD-20261226-LB" + String(++no).padStart(6, "0"), ord = { v: "ORD/1", ordem_id: cod, para, tarefa, tipo, classe: "comum", texto: `[finalidade: ${fin}] trabalho de laboratório @${"a".repeat(40)}`, emissor: "joana", expira_em: new Date(Date.now() + min * 6e4).toISOString() };
    const r = await json(`select public.pts_central_d4('emitir_unico', ${lit({ ord, assinatura: { a: "x" }, conferida: "true", origem: "joana_mcp", humano: "joana" })})`); await l.usou("ordem_emitir", r.status === 201);
    if (r.acionar) r.cancela = (await l.avaliar?.(r.id)) ?? await json(`select public.pts_central_d4('acionar_seguro', '{"id": ${r.id}}')`); return { ...r, cod }; };
  l.retomar = async (cod) => { await l.usou("ordem_retomar_pendente"); return json(`select public.pts_central_d4('acionar_retomada', jsonb_build_object('id', id, 'quem', 'joana')) from pts_hml.ordens where ordem_id = '${cod}'`); };
  // o que já aconteceu antes: ordem acionada há "ha" minutos e, se "fim" for dado, terminada há "fim" minutos
  l.passada = async (para, tarefa, ha, fim, estado = "concluida") => Number(await cru(`with o as (insert into pts_hml.ordens (ordem_id, codigo, para, tarefa, tipo, texto, origem, humano, selo, ord, assinatura, emissor_ord, classe, estado, criada_em, atualizada_em, expira_em)
      select c, c, '${para}', '${tarefa}', 'executar', '[finalidade: x' || floor(random() * 1e9) || '] x', 'joana_mcp', 'joana', 'x', '{}', '{}', 'joana', 'comum', '${fim == null ? "em_execucao" : estado}', now() - interval '${ha} minutes', now() - interval '${fim ?? ha} minutes', now() + interval '5 hours' from (select 'ORD-20261226-PA${String(++no).padStart(6, "0")}' c) z returning id),
      a as (insert into pts_hml.acionamentos_central (ordem, agente, em, resultado) select id, '${para}', now() - interval '${ha} minutes', 'aceito' from o returning 1) ${fim == null ? "" : `, f as (insert into pts_hml.ordem_atividade (ordem, agente, fase, detalhe, por, em) select id, '${para}', '${estado === "impedida" ? "impedimento" : "conclusao"}', 'x', 'x', now() - interval '${fim} minutes' from o returning 1)`} select id from o`));
  l.terminar = (id, estado = "concluida") => cru(`update pts_hml.ordens set estado = '${estado}', atualizada_em = now() where id = ${id}; insert into pts_hml.ordem_atividade (ordem, agente, fase, detalhe, por) select id, para, '${estado === "impedida" ? "impedimento" : "conclusao"}', 'x', 'x' from pts_hml.ordens where id = ${id}`);
  l.usou = (f, ok = true, ha = 0) => run(`insert into public.mcp_log (user_id, ferramenta, quando, ok) values ('${JOANA}', '${f}', clock_timestamp() - interval '${ha} minutes', ${ok})`);
  l.eventoD1 = (ordem, ha, tratada = null) => cru(`insert into prova_eventos.dev_fila (atividade, ordem, agente, fase, em, entrou_em, tratada_em) values (${900000 + ++no}, ${ordem}, '${D3}', 'conclusao', now() - interval '${ha} minutes', now() - interval '${ha} minutes', ${tratada == null ? "null" : `now() - interval '${tratada} minutes'`})`);
  l.passar = (min) => { const m = `- interval '${min} minutes'`; return cru(`update pts_hml.janelas set inicio = inicio ${m}, fim = fim ${m}; update pts_hml.acionamentos_central set em = em ${m}; update pts_hml.ordens set criada_em = criada_em ${m}, atualizada_em = atualizada_em ${m}, expira_em = expira_em ${m}; update pts_hml.ordens set ord = jsonb_set(ord, '{expira_em}', to_jsonb(expira_em)) where ord ? 'expira_em';
    update pts_hml.ordem_atividade set em = em ${m}; update pts_hml.decisoes set criado_em = criado_em ${m}; update public.mcp_log set quando = quando ${m}; update prova_eventos.dev_fila set entrou_em = entrou_em ${m}, em = em ${m}, tratada_em = tratada_em ${m};
    update prova_eventos.envios set criado_em = criado_em ${m}, entregue_em = entregue_em ${m}, confirmado_em = confirmado_em ${m}; update retomada_d8.avisos set criado_em = criado_em ${m}; update retomada_d8.envios set pedido_em = pedido_em ${m}`); };
  l.sit = async (ag) => (await json(`select coalesce(jsonb_agg(to_jsonb(s)), '[]') from retomada_d8.situacao() s`)).find((x) => x.agente === ag);
  // ---- canal: o núcleo do D1 com a proposta; o ChatGPT simulado confere a assinatura e devolve o desafio
  l.segredo = "whsec_" + crypto.randomBytes(32).toString("base64");
  const gpt = { rpc: (op, p) => json(`set role service_role; select public.prova_eventos('${op}', ${lit(p)})`), agora: () => Date.now(), permitida: async (u) => ({ ok: true, host: new URL(u).hostname }), buscar: async (url, init) => {
    const c = JSON.parse(init.body), h = init.headers; if (c.type === "verification") return new Response(J({ challenge: c.challenge })); const ass = "v1," + crypto.createHmac("sha256", Buffer.from(chaveDoSegredo(l.segredo))).update(`${h["webhook-id"]}.${h["webhook-timestamp"]}.${init.body}`).digest("base64");
    l.recebidos.push({ url, st: l.status, assinado: ass === h["webhook-signature"], ...c }); return new Response("", { status: l.status }); } };
  l.mcp = async (method, params) => { const r = await tratar({ jsonrpc: "2.0", id: 1, method, params }, JOANA, gpt); return r.error ?? r.result; };
  l.assinar = (url = "https://chat.exemplo/cb1", name = EV) => l.mcp("events/subscribe", { name, arguments: {}, delivery: { mode: "webhook", url, secret: l.segredo } });
  l.confirmar = (id) => l.mcp("tools/call", { name: "estudio_confirmar", arguments: { eventId: id } });
  if (assinar) await l.assinar();
  l.entregar = async ({ perder = false } = {}) => { const ps = (await run("with x as (delete from net.pedidos returning *) select jsonb_build_object('id', id, 'body', body) from x order by id")).split("\n").filter(Boolean).map((x) => JSON.parse(x)); if (!perder) for (const p of ps) p.r = await despachar(p.body.envio, p.body.token, gpt); return ps; };
  l.ciclo = () => json("select retomada_d8.ciclo()"); l.minuto = async (o) => { const r = await l.ciclo(); await l.entregar(o); return r; };
  l.cicloD1 = async () => { await run("select public.prova_eventos_ciclo()"); await l.entregar(); };
  // m minutos virtuais, um ciclo por minuto, com o ciclo do D1 junto
  l.correr = async (m) => { for (let i = 0; i < m; i++) { await l.passar(1); await l.minuto(); } };
  l.ok = () => l.recebidos.filter((x) => x.st < 300 && x.name === EV); return l; }
