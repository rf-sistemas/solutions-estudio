// Laboratório da integração: junta, num banco por caso, as peças REAIS dos quatro commits.
//   banco (coordenação + P-1 + ritmo + v0.3.1 + canal contínuo) · borda dos eventos (núcleo do D1) · mcp-estudio v28 inteiro em Deno · rota da tela · coordenador
// Simulados: ChatGPT, pg_net, Supabase (login, REST e registro de uso), agentes, D3 e a passagem do tempo. Dados fictícios.
import assert from "node:assert/strict"; import http from "node:http"; import crypto from "node:crypto"; import { spawn } from "node:child_process"; import { pathToFileURL } from "node:url";
const T = process.env.T, em = (p) => import(pathToFileURL(T + p).href), PSQL = process.env.PSQL.split(" ");
const C = await em("/coord/coordenacao-d4/testes/lab.mjs"), { registroSimulado } = await em("/coord/acionamento-d4/laboratorio/lab.mjs"), N = await em("/s/nucleo.ts");
export const { item, D, sha1, LOGIN, ANA } = C, hex = (n) => crypto.randomBytes(n / 2).toString("hex"), J = JSON.stringify, espera = (ms) => new Promise((r) => setTimeout(r, ms));
export const EV = "solutions.estudio.mensagem", DEV = "solutions.estudio.desenvolvedor", D1 = D(1);
const SEG = "whsec_" + Buffer.from("segredo-ficticio-de-teste-0123456789").toString("base64");
export const sql = (db, q) => new Promise((ok, ko) => { const p = spawn(PSQL[0], [...PSQL.slice(1), "-d", db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"]); let o = "", e = "";
  p.stdout.on("data", (d) => (o += d)); p.stderr.on("data", (d) => (e += d)); p.on("close", (c) => (c ? ko(new Error((e.match(/ERROR:\s*(.*)/)?.[1] ?? e).trim())) : ok(o.trim()))); p.stdin.end(q); });

// ---------- a Edge mcp-estudio v28 (167d0592), sem mudança, sobre um Supabase falso que fala com o banco do caso
const M = { db: null, perder: 0, chamadas: 0 }, filhos = [];
const sb = http.createServer((q, s) => { let c = ""; q.on("data", (d) => (c += d)); q.on("end", async () => {
  const u = new URL(q.url, "http://x"), nome = u.pathname.split("/").pop(), j = (o, st = 200, h = {}) => { s.writeHead(st, { "content-type": "application/json", ...h }); s.end(q.method === "HEAD" ? "" : J(o)); };
  try {
    if (u.pathname === "/auth/v1/user") return j({ id: Buffer.from((q.headers.authorization || "").split(".")[1], "base64").toString(), aud: "authenticated" });
    if (nome === "mcp_acessos") { const r = JSON.parse(await sql(M.db, `select coalesce((select to_jsonb(a) from public.mcp_acessos a where user_id = '${u.searchParams.get("user_id").slice(3)}'), 'null')`)); return j(r ? [r] : []); }
    if (nome === "mcp_log") return q.method === "POST" ? (s.writeHead(201), s.end()) : j([], 200, { "content-range": "*/0" });
    if (u.pathname.includes("/rpc/") && nome === "estudio_joana") { M.chamadas++; const a = JSON.parse(c); return j(JSON.parse(await sql(M.db, `select public.estudio_joana($o$${a.op}$o$, $j$${J(a.p)}$j$::jsonb)`))); }
    j({ message: "fora da bancada: " + u.pathname }, 400);
  } catch (e) { j({ message: String(e.message).slice(0, 300) }, 400); } }); });
let porta;
export async function subirEdge() {
  await new Promise((k) => sb.listen(0, "127.0.0.1", k)); const v = http.createServer(); await new Promise((k) => v.listen(0, "127.0.0.1", k)); porta = v.address().port; await new Promise((k) => v.close(k));
  const p = spawn(process.env.DENO, ["run", "-A", "--no-lock", "--node-modules-dir=none", process.env.INDICE ?? T + "/v28/protocolo/joana-integral/v18/mcp-estudio-v28/index.ts"], { stdio: ["ignore", "ignore", "pipe"],
    env: { ...process.env, DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${porta}`, NO_PROXY: "127.0.0.1", no_proxy: "127.0.0.1", SUPABASE_URL: `http://127.0.0.1:${sb.address().port}`, SUPABASE_ANON_KEY: "a", SUPABASE_SERVICE_ROLE_KEY: "s" } });
  let e = ""; p.stderr.on("data", (d) => (e += d)); filhos.push(p);
  for (let i = 0; i < 400 && p.exitCode === null; i++) { try { const r = await fetch(`http://127.0.0.1:${porta}/?saude=1`); if (r.ok) return assert.match((await r.json()).servidor, /^mcp-estudio v28/); } catch { /* subindo */ } await espera(100); }
  throw new Error("a v28 não subiu: " + e.slice(-500));
}
export const descerEdge = () => { filhos.forEach((p) => p.kill()); sb.close(); };
/** uma ferramenta do conector da Joana (v28). `cai`: o servidor grava, mas a resposta não chega à Joana */
async function usar(name, args = {}, { cai = false } = {}) {
  const r = await fetch(`http://127.0.0.1:${porta}/`, { method: "POST", headers: { authorization: `Bearer a.${Buffer.from(LOGIN).toString("base64")}.c`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: J({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) });
  const c = await r.json(); assert.equal(r.status, 200, J(c)); if (cai) return null; const t = c.result.content[0].text; return c.result.isError ? { erro: t } : JSON.parse(t);
}

// ---------- um caso = um banco
export async function novo({ base = process.env.MODELO ?? "junto", ligar = true } = {}) {
  const registro = registroSimulado(); for (const a of registro) if ([D(1), D(3)].includes(a.id)) a.limites = { ...a.limites, teto_24h: 24 };
  const l = await C.novo({ base, registro }), db = l.db, s = (q) => sql(db, q); M.db = db;
  const temCanal = (await s("select to_regprocedure('public.prova_eventos_canal(text,jsonb)') is not null")) === "t"; if (temCanal && ligar) await s("select public.prova_eventos_canal('ligar')");
  const antes = { ...l }, E = Object.assign(l, { s, usar, status: 202, recebidos: [], perder: false, temCanal });
  const deps = { rpc: async (op, p) => JSON.parse(await s(`select public.prova_eventos($o$${op}$o$, $j$${J(p)}$j$::jsonb)`)), agora: () => Date.now(), permitida: async () => ({ ok: true, host: "chatgpt.exemplo" }),
    buscar: async (url, i) => { const j = JSON.parse(i.body); if (j.type === "verification") return Response.json({ challenge: j.challenge }); E.recebidos.push({ onde: url.split("/").pop(), id: j.eventId, nome: j.name, data: j.data, status: E.status }); return new Response(null, { status: E.status }); } };
  const mcp = (method, params) => N.tratar({ jsonrpc: "2.0", id: 1, method, params }, LOGIN, deps);
  E.eventos = async (name, args) => { const r = (await mcp("tools/call", { name, arguments: args })).result; return r.isError ? { erro: r.content[0].text } : JSON.parse(r.content[0].text); };
  E.inscrever = async (onde, nome = EV) => { const r = await mcp("events/subscribe", { name: nome, arguments: {}, delivery: { mode: "webhook", url: "https://chatgpt.exemplo/" + onde, secret: SEG } }); assert.ok(r.result?.id, J(r)); return r.result.id; };
  E.vencer = (id) => s(`update prova_eventos.assinaturas set refresh_before = now() - interval '1 second' where id = '${id}'`);
  E.borda = async () => { const f = JSON.parse(await s("select coalesce(json_agg(json_build_object('id', id, 'b', body) order by id), '[]') from net.fila where not feito")); if (f.length) await s(`update net.fila set feito = true where id <= ${f.at(-1).id}`);
    if (!E.perder) for (const x of f) await N.despachar(x.b.envio, x.b.token, deps); return f.length; };
  E.ciclo = async () => { await s("select public.prova_eventos_ciclo()"); return E.borda(); };
  E.passarEventos = async (min) => { const i = `interval '${min} minutes'`; await s(`set session_replication_role = replica;
    update estudio_joana.eventos set em = em - ${i}, origem_em = origem_em - ${i}; update estudio_joana.recebimento set disponivel_em = disponivel_em - ${i}, confirmado_em = confirmado_em - ${i}, reservado_ate = reservado_ate - ${i};
    update prova_eventos.assinaturas set criada_em = criada_em - ${i}, verificada_em = verificada_em - ${i}, refresh_before = refresh_before - ${i}; update pts_hml.ordem_atividade set em = em - ${i};
    update prova_eventos.envios set criado_em = criado_em - ${i}, entregue_em = entregue_em - ${i}; update prova_eventos.dev_envios set pedido_em = pedido_em - ${i}; update prova_eventos.dev_fila set em = em - ${i}, entrou_em = entrou_em - ${i};
    update public.demanda_eventos set quando = quando - ${i}; update estudio_joana.marcas set valor = valor - ${i};` + (temCanal ? `update prova_eventos.canal_avisos set pedido_em = pedido_em - ${i}; update prova_eventos.canal_config set desde = desde - ${i};` : "")); };
  /** passa o tempo com um ciclo a cada `passo` minutos */
  E.correr = async (min, passo = 5) => { for (let t = 0; t < min; t += passo) { await E.passarEventos(passo); await E.ciclo(); } };
  E.mandar = async (prot, texto) => { const r = await l.falar(prot, texto); assert.equal(r.status, 201, J(r)); return l.ultima(prot); };
  E.sit = (seq) => s(`select situacao || coalesce(':' || resposta, '') from estudio_joana.recebimento where evento = ${seq}`);
  E.pend = async (prot) => { const r = await s(`select coalesce(string_agg(evento::text, ',' order by evento), '') from estudio_joana.recebimento where protocolo = '${prot}' and exige_resposta and situacao = 'pendente'`); return r ? r.split(",").map(Number) : []; };
  E.chegou = (seq) => E.recebidos.filter((x) => x.nome === EV && x.data.seq === seq).map((x) => x.onde);
  /** respostas da Joana gravadas na conversa: [texto, mensagem a que responde] */
  E.respostas = async (prot) => JSON.parse(await s(`select coalesce(jsonb_agg(jsonb_build_array(texto, dados->'responde_a') order by seq), '[]') from estudio_joana.eventos where protocolo = '${prot}' and tipo = 'resposta_joana'`));
  /** o que a Joana faz ao ser acordada: lê a mensagem pelo aviso e responde pela v28 citando o número que veio no aviso */
  E.atender = async (aviso, texto, opc) => { const m = await E.eventos("estudio_mensagem", { protocolo: aviso.data.protocolo, seq: aviso.data.seq }); return { lida: m.texto, ...(await usar("estudio_responder", { protocolo: aviso.data.protocolo, texto, responde_a: aviso.data.seq }, opc)) }; };
  E.erros = () => s("select coalesce(string_agg(detalhe, ' | '), '') from prova_eventos.registro where metodo = 'canal_erro'");
  const partida = async (its, x) => { const c = await l.pronto(its, x); await l.rodar(); await l.janela(c.prp); const r = await l.rodar(); assert.equal(r.acionadas.length, its.length, J(r.esperando)); return c; };
  const ult = async (c, n) => (await l.ordens(c.prp)).filter((o) => o.para === D(n)).at(-1);
  const recebe = async (cod) => { for (const f of ["recebida", "execucao"]) assert.equal((await l.fase(cod, D1, "sessão de teste", f)).status, 201); };
  const d1 = async (c) => { const o = await ult(c, 1); await recebe(o.codigo); assert.equal((await l.fase(o.codigo, D1, `Pronto.\nENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/${o.codigo.toLowerCase()} commit=${sha1(o.codigo)}`)).status, 201); return o; };
  const d3 = async (c, v) => { const o = await ult(c, 3); assert.equal((await l.direto(o.codigo, "auditando", "recebida")).status, 201); await l.parecer(v); return o; };
  Object.assign(l, { partida, ult, recebe, d1, d3, encerrar: async () => { await l.rot.fechar(); await sql("postgres", `drop database ${db} with (force)`); } });
  for (const k of Object.keys(antes)) assert.equal(l[k], antes[k], "nome repetido no laboratório: " + k);
  return l;
}
