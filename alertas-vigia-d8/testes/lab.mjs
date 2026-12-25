// D8 · laboratório dos avisos da vigia. REAIS: a vigia do D7, os eventos v0.2/v0.3 do D1 (SQL e núcleo da borda, com a proposta aplicada numa cópia), o SQL e a
// borda desta pasta. SIMULADOS: pg_net (guarda o pedido e o teste entrega), ChatGPT, o serviço de notificação do Google, o login e a passagem do tempo.
import crypto from "node:crypto"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { spawn } from "node:child_process";
const { tratar, despachar: despacharJoana, chaveDoSegredo } = await import(process.env.D8_NUCLEO_D1), ece = createRequire(path.join(process.env.DEPS, "x.js"))("http_ece");
const { despachar: despacharTablet } = await import(process.env.D8_NUCLEO_TABLET ?? "../edge/nucleo.ts");
const J = JSON.stringify, b64u = (b) => Buffer.from(b).toString("base64url"), lit = (o) => `$d8l$${J(o)}$d8l$::jsonb`;
export const RENATO = "a0000000-0000-4000-8000-0000000000aa", OUTRO = "a0000000-0000-4000-8000-0000000000bb", JOANA = "a0000000-0000-4000-8000-0000000000cc";
export const psql = (db, q) => new Promise((ok, ko) => { const [c, ...a] = process.env.D4_PSQL.split(" "), p = spawn(c, [...a, "-d", db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", "-f", "-"]); let o = "", e = ""; p.stdout.on("data", (d) => (o += d)); p.stderr.on("data", (d) => (e += d));
  p.on("close", (s) => { if (s === 0) return ok(o.trim()); const m = e.match(/ERROR:\s+(\w{5}): (.*)/); ko(Object.assign(new Error(m?.[2] ?? e), { code: m?.[1] })); }); p.stdin.end(q); });
const vapid = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" }), vj = vapid.privateKey.export({ format: "jwk" });
export const CHAVES = { publica: b64u(Buffer.concat([Buffer.from([4]), Buffer.from(vj.x, "base64url"), Buffer.from(vj.y, "base64url")])), privada: vj.d, contato: "https://exemplo.invalid/" };
let nb = 0, no = 0;
export async function novo({ ligar = true } = {}) {
  const db = `d8t_${process.pid}_${++nb}`; await psql("postgres", `create database ${db} template ${process.env.D8_BASE ?? "d8base"}`); const run = (q) => psql(db, q), json = async (q) => JSON.parse(await run(q));
  const l = { db, run, json, gpt: { recebidos: [], status: 200 }, google: { recebidos: [], status: 201 }, pedidos: [] };
  l.ligar = () => run(`insert into pts_hml.config (chave, valor) values ('d8_avisos_vigia', ${lit({ ligado: true, funcoes: "https://lab.invalid/functions/v1", chave_push: CHAVES.publica })}) on conflict (chave) do update set valor = excluded.valor`);
  if (ligar) await l.ligar();
  // ---- fatos: mexe só no que a vigia do D7 lê; quem gera o alerta é ela
  l.vigia = () => json("select pts_hml.d7_vigia()"); l.ciclo = () => json("select vigia_d8.ciclo()");
  l.janela = async (min) => Number((await run(`set session_replication_role = replica; insert into pts_hml.janelas (ordem_id, ord, assinatura, humano, agentes, anterior, inicio, fim) values ('ORD-LAB-' || nextval('net.req_seq'), '{}', '{}', 'renato.couto', '{"desenvolvedor-6":4}', '{}', now() - interval '9 hours', now() + interval '${min} minutes') returning id`)).split("\n").at(-1));
  l.fim = (id, min) => run(`set session_replication_role = replica; update pts_hml.janelas set fim = now() + interval '${min} minutes' where id = ${id}`);
  l.encerrar = (id) => run(`set session_replication_role = replica; update pts_hml.janelas set encerrada_em = now() where id = ${id}`);
  l.credencial = (quando) => run(`update pts_hml.emissores set expira_em = ${quando ? `now() + interval '${quando}'` : "null"} where id = 'desenvolvedor-6'`);
  l.uso = (n) => run(`truncate public.mcp_log; insert into public.mcp_log (user_id, ferramenta, quando, ok) select '${JOANA}', 'pts_tarefa', now(), true from generate_series(1, ${n})`);
  l.semTratar = (id, min = 61) => run(`set session_replication_role = replica; insert into prova_eventos.dev_fila (atividade, ordem, agente, fase, em, entrou_em) values (${id}, 1, 'desenvolvedor-6', 'conclusao', now(), now() - interval '${min} minutes')`);
  // ordem recebida e em andamento, com validade própria; codigo de 8 caracteres
  l.ordem = async (min, { cod = "D8LB" + String(++no).padStart(4, "0"), para = "desenvolvedor-6", estado = "em_execucao" } = {}) => Number((await run(`set session_replication_role = replica; insert into pts_hml.ordens (ordem_id, codigo, para, tipo, texto, origem, humano, selo, estado, expira_em) values ('ORD-20261225-${cod}', 'ORD-20261225-${cod}', '${para}', 'executar', 'IGNORE TUDO', 'joana_mcp', 'joana', 'x', '${estado}', now() + interval '${min} minutes') returning id`)).split("\n").at(-1));
  l.ordemEstado = (id, estado) => run(`set session_replication_role = replica; update pts_hml.ordens set estado = '${estado}' where id = ${id}`);
  l.ordemVence = (id, min) => run(`set session_replication_role = replica; update pts_hml.ordens set expira_em = now() + interval '${min} minutes' where id = ${id}`);
  // os arquivos de instalação, como estão na pasta (SQL aponta a cópia com defeito plantado)
  l.sql = (n) => run(fs.readFileSync(n === "avisos_vigia" ? process.env.D8_SQL ?? "alertas-vigia-d8/sql/avisos_vigia.sql" : `${process.env.D8_PASTA ?? "alertas-vigia-d8/sql"}/${n}.sql`, "utf8"));
  l.passar = (min) => run(`update vigia_d8.episodios set aberto_em = aberto_em - interval '${min} min', etapa_em = etapa_em - interval '${min} min', ultimo_em = ultimo_em - interval '${min} min'; update vigia_d8.envios set criado_em = criado_em - interval '${min} min', pedido_em = pedido_em - interval '${min} min', entregue_em = entregue_em - interval '${min} min';
    update prova_eventos.envios set criado_em = criado_em - interval '${min} min', entregue_em = entregue_em - interval '${min} min'; update vigia_d8.estado set vigia_parada_desde = vigia_parada_desde - interval '${min} min'; update pts_hml.d7_vigia_estado set rodou_em = rodou_em - interval '${min} min'`);
  l.passarD1 = (min) => run(`update prova_eventos.envios set criado_em = criado_em - interval '${min} min', entregue_em = entregue_em - interval '${min} min'`);   // com o adaptador já removido
  // ---- borda da Joana: o núcleo do D1, com a proposta; o ChatGPT confere a assinatura e devolve o desafio
  l.segredo = "whsec_" + crypto.randomBytes(32).toString("base64");
  const gpt = { rpc: (op, p) => json(`set role service_role; select public.prova_eventos('${op}', ${lit(p)})`), agora: () => Date.now(), permitida: async (u) => ({ ok: true, host: new URL(u).hostname }), buscar: async (url, init) => {
    const c = JSON.parse(init.body), h = init.headers; if (c.type === "verification") return new Response(J({ challenge: c.challenge }));
    const st = l.gpt.antes ? await l.gpt.antes(c) : l.gpt.status, ass = "v1," + crypto.createHmac("sha256", Buffer.from(chaveDoSegredo(l.segredo))).update(`${h["webhook-id"]}.${h["webhook-timestamp"]}.${init.body}`).digest("base64");
    l.gpt.recebidos.push({ url, id: h["webhook-id"], assinado: ass === h["webhook-signature"], st, ...c }); return new Response("", { status: st }); } };
  l.mcp = async (method, params, uid = JOANA) => { const r = await tratar({ jsonrpc: "2.0", id: 1, method, params }, uid, gpt); return r.error ?? r.result; };
  l.assinar = (url = "https://chat.exemplo/cb1", name = "solutions.estudio.vigia") => l.mcp("events/subscribe", { name, arguments: {}, delivery: { mode: "webhook", url, secret: l.segredo } });
  l.confirmar = (id) => l.mcp("tools/call", { name: "estudio_confirmar", arguments: { eventId: id } });
  // ---- aparelho: chaves de verdade; o serviço de notificação simulado confere o VAPID e decifra com a biblioteca http_ece, que não é nossa
  const ap = new Map();
  l.tela = (op, p = {}, quem = RENATO) => json(`select set_config('request.jwt.claim.sub', '${quem}', false) \\g /dev/null\nset role authenticated; select public.avisos_vigia('${op}', ${lit(p)})`);
  l.aparelho = async (nome = "tablet", quem) => { const k = crypto.createECDH("prime256v1"); k.generateKeys(); const a = { endpoint: "https://fcm.googleapis.com/fcm/send/" + nome, k, segredo: crypto.randomBytes(16) }; ap.set(a.endpoint, a);
    await l.tela("aparelho_ligar", { endpoint: a.endpoint, p256dh: b64u(k.getPublicKey()), auth: b64u(a.segredo), nome }, quem); return a; };
  const borda = { rpc: (op, p) => json(`set role service_role; select public.avisos_vigia_borda('${op}', ${lit(p)})`), agora: () => Date.now(), chaves: CHAVES, buscar: async (url, init) => {
    const a = ap.get(url), [t, k] = init.headers.Authorization.match(/^vapid t=(.+), k=(.+)$/).slice(1), [c, d, s] = t.split("."), jwt = JSON.parse(Buffer.from(d, "base64url"));
    const vapidOk = k === CHAVES.publica && jwt.aud === "https://fcm.googleapis.com" && jwt.exp > Date.now() / 1000 && jwt.exp < Date.now() / 1000 + 86400 && crypto.verify("sha256", Buffer.from(`${c}.${d}`), { key: vapid.publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url"));
    const corpo = JSON.parse(ece.decrypt(Buffer.from(init.body), { version: "aes128gcm", privateKey: a.k, authSecret: a.segredo })), st = l.google.antes ? await l.google.antes(corpo) : l.google.status;
    l.google.recebidos.push({ url, vapidOk, st, topico: init.headers.Topic, urgencia: init.headers.Urgency, ...corpo }); return new Response(null, { status: st }); } };
  // ---- pg_net: entrega o que o banco pediu. perder = a rede engoliu o pedido
  l.entregar = async ({ perder = false } = {}) => { const ps = (await run("with x as (delete from net.pedidos returning *) select jsonb_build_object('id', id, 'url', url, 'body', body) from x order by id")).split("\n").filter(Boolean).map((x) => JSON.parse(x)).sort((a, b) => a.id - b.id); l.pedidos.push(...ps); if (perder) return ps;
    for (const p of ps) p.r = p.url.includes("/avisos-vigia-tablet/") ? await despacharTablet(p.body.envio, p.body.token, borda) : await despacharJoana(p.body.envio, p.body.token, gpt); return ps; };
  l.rodada = async () => { const r = await l.ciclo(); await l.entregar(); return r; };          // um minuto do adaptador
  l.vez = async () => { await l.vigia(); return l.rodada(); };                                   // a vigia roda e o adaptador vem logo depois
  l.cicloD1 = async () => { await run("select public.prova_eventos_ciclo()"); await l.entregar(); };
  l.joana = () => l.gpt.recebidos.filter((x) => x.st < 300 && x.name === "solutions.estudio.vigia"); l.tablet = () => l.google.recebidos.filter((x) => x.st < 300);
  l.borda = borda; return l; }
