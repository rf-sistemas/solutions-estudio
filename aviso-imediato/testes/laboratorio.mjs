// Laboratório do aviso imediato: PG16 descartável (rodar.sh), PostgREST e Supabase Realtime SIMULADOS sobre o banco de verdade.
//  - rpc: executa public.avisos_imediatos como `authenticated` com o login do token (a permissão é a do SQL real).
//  - Realtime: lê o WAL por replicação lógica a cada 100 ms (o padrão do Supabase) e, como o walrus, entrega a cada pessoa só a linha que a
//    RLS deixa ler e só as colunas com permissão. Protocolo Phoenix; do outro lado está o supabase-js 2.120.0 de verdade.
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { fileURLToPath } from "node:url";
const req = createRequire(path.join(process.env.DEPS, "x.js"));
const pg = req("pg"), { WebSocketServer } = req("ws");
export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SDK = fs.readFileSync(path.join(process.env.DEPS, "node_modules/@supabase/supabase-js/dist/umd/supabase.js"));
const MODULO = process.env.MODULO || path.join(RAIZ, "aviso-imediato/aviso-imediato.js");
const conf = { host: process.env.PGHOST, user: process.env.PGUSER, database: process.env.BANCO };
export const PESSOAS = { ana: "a0000000-0000-4000-8000-00000000000a", bruno: "b0000000-0000-4000-8000-00000000000b", caio: "c0000000-0000-4000-8000-00000000000c", fora: "d0000000-0000-4000-8000-00000000000d" };
/** R-2: "ana~2" é o login renovado da mesma pessoa */
const dono = (t) => String(t || "").split("~")[0];
const claims = (nome) => ({ sub: PESSOAS[nome], role: "authenticated", email: nome + "@ficticio.test" });

export async function abrir() {
  const db = new pg.Pool({ ...conf, max: 8 }), wal = new pg.Client(conf); await wal.connect();
  const sql = async (q, v) => (await db.query(q, v)).rows;
  /** roda como a pessoa, igual ao PostgREST; nome null = anon */
  async function como(nome, q, v) {
    const c = await db.connect();
    try {
      await c.query("begin");
      if (nome) await c.query("select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify(claims(nome)), PESSOAS[nome]]);
      await c.query("set local role " + (nome ? "authenticated" : "anon")); const r = await c.query(q, v); await c.query("commit"); return r.rows;
    } catch (e) { await c.query("rollback"); throw e; } finally { c.release(); }
  }
  // fixtures: tarefa e ordem são semeadas; a ATIVIDADE entra pelo caminho normal, com os gatilhos da Central e do v0.3 ligados
  let n = 0; const uid = () => (++n).toString().padStart(4, "0");
  const semear = async (qs) => { const c = await db.connect(); try { await c.query("begin; set local session_replication_role = replica"); let r; for (const [q, v] of qs) r = await c.query(q, v); await c.query("commit"); return r.rows; } catch (e) { await c.query("rollback"); throw e; } finally { c.release(); } };
  async function ordem({ projeto = "teste", agente = "dev1-claude", tipo = "executar", estado = "concluida", pts = "atribuida" } = {}) {
    const k = uid(), tarefa = projeto && "TSK-20261223-AV" + k, codigo = "ORD-20261223-TSTA" + k;
    const qs = projeto ? [[`insert into pts_hml.tarefas (id, projeto, ambiente, emissor, corpo_sha256, envelope, estado, seq, executor, camada, processamento, peso)
      values ($1, $2, 'homologacao', 'solutions-estudio', repeat('a', 64), '{}', $3, 2, 'dev1-claude', 'externa', 'nenhum', 1)`, [tarefa, projeto, pts]]] : [];
    qs.push([`insert into pts_hml.ordens (para, tarefa, tipo, texto, origem, humano, selo, estado, ordem_id) values ($1, $2, $3, 'ordem fictícia', 'joana_mcp', 'joana', 'x', $4, $5) returning id`, [agente, tarefa, tipo, estado, codigo]]);
    return { id: (await semear(qs))[0].id, codigo, tarefa, agente };
  }
  const atividade = async (o, fase = "conclusao", detalhe = "SEGREDO-DO-DETALHE") => Number((await sql("insert into pts_hml.ordem_atividade (ordem, agente, fase, detalhe, por) values ($1, $2, $3, $4, $2) returning id", [o.id, o.agente, fase, detalhe]))[0].id);

  /* ---------- servidor ---------- */
  const lab = { db, sql, como, semear, ordem, atividade, rt: { ligado: true, atrasoSystem: 0, repetir: 1, recusar: false }, rpc: { falhar: false, atraso: 0, status: null, vencidos: new Set() }, pedidos: [], inscricoes: [], leituras: [], quadros: [], rotas: new Map() };
  const TIPO = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/json" };
  const srv = http.createServer(async (q, r) => {
    const u = new URL(q.url, "http://x"); let corpo = ""; for await (const b of q) corpo += b;
    const env = (st, c, t = "application/json") => { r.writeHead(st, { "content-type": t, "access-control-allow-origin": "*", "access-control-allow-headers": "*" }); r.end(typeof c === "string" || Buffer.isBuffer(c) ? c : JSON.stringify(c)); };
    if (u.pathname === "/sdk.js") return env(200, SDK, TIPO[".js"]);
    if (u.pathname === "/aviso-imediato/aviso-imediato.js") return env(200, fs.readFileSync(MODULO), TIPO[".js"]);
    if (u.pathname === "/lab") return env(200, `<!doctype html><html lang=pt-BR><meta charset=utf-8><title>lab</title><body><script src=/sdk.js></script><script src=/aviso-imediato/aviso-imediato.js></script>
      <script>window.token=null;window.entrar=(quem,id,tempos)=>{token=quem;EstudioAvisoImediato.iniciar({pessoa:id,tempos,fonte:EstudioAvisoImediato.fonteSupabase({url:location.origin,anon:"anon-lab",token:()=>token})})}</script>`, TIPO[".html"]);
    if (lab.rotas.has(u.pathname)) return env(200, lab.rotas.get(u.pathname), TIPO[path.extname(u.pathname)] || "text/html; charset=utf-8");
    if (/^\/(rest|functions|auth)\//.test(u.pathname)) {
      if (q.method === "OPTIONS") return env(200, "");
      lab.pedidos.push({ metodo: q.method, caminho: u.pathname });
      if (u.pathname !== "/rest/v1/rpc/avisos_imediatos") return env(200, []);
      const token = (q.headers.authorization || "").replace("Bearer ", ""), quem = dono(token), vencido = lab.rpc.vencidos.has(token), falhar = lab.rpc.falhar, atraso = lab.rpc.atraso;
      lab.leituras.push(token);
      if (atraso) await new Promise((ok) => setTimeout(ok, atraso));
      if (vencido) return env(401, { code: "PGRST303", message: "JWT expired" });   // R-2: vale o login com que o pedido SAIU
      if (falhar) return env(500, { message: "falha simulada" });
      if (lab.rpc.status) return env(lab.rpc.status.http, { code: lab.rpc.status.code, message: lab.rpc.status.message || "recusa simulada" });   // v1: 401 (login vencido) e 404 (leitura ausente) como o PostgREST responde
      try { return env(200, (await como(PESSOAS[quem] ? quem : null, "select public.avisos_imediatos($1::jsonb) r", [JSON.stringify(JSON.parse(corpo).p || {})]))[0].r); }
      catch (e) { return env(e.code === "42501" ? 403 : 400, { code: e.code, message: e.message }); }
    }
    const f = path.join(RAIZ, decodeURIComponent(u.pathname)); if (!f.startsWith(RAIZ + "/") || !fs.existsSync(f) || !fs.statSync(f).isFile()) return env(404, "");
    env(200, fs.readFileSync(f), TIPO[path.extname(f)] || "application/octet-stream");
  });
  const wss = new WebSocketServer({ noServer: true });
  srv.on("upgrade", (q, s, h) => { if (!lab.rt.ligado || !q.url.startsWith("/realtime/v1/websocket")) return s.destroy(); wss.handleUpgrade(q, s, h, (ws) => {
    ws.canais = new Map();
    const manda = ws.manda = (topic, event, payload, ref = null, jr = null) => { if (lab.calar) return;   /* v1 (V-4): conexão muda, que não fecha */ const t = ws.lista ? [jr, ref, topic, event, payload] : { topic, event, payload, ref, join_ref: jr }; lab.quadros.push({ quem: ws.canais.get(topic)?.quem, event, payload }); if (ws.readyState === 1) ws.send(JSON.stringify(t)); };
    ws.on("message", (b) => { let m = JSON.parse(b); if (Array.isArray(m)) { ws.lista = true; m = { join_ref: m[0], ref: m[1], topic: m[2], event: m[3], payload: m[4] }; }
      if (m.event === "phx_join") {
        const pc = m.payload.config.postgres_changes.map((x, i) => ({ id: i + 1, ...x })), canal = { quem: dono(m.payload.access_token), pc, pronto: false }; ws.canais.set(m.topic, canal); lab.inscricoes.push(Date.now());
        manda(m.topic, "phx_reply", { status: "ok", response: { postgres_changes: pc } }, m.ref, m.join_ref);
        if (lab.rt.recusar) return setTimeout(() => manda(m.topic, "system", { status: "error", extension: "postgres_changes", channel: m.topic, message: "Unable to subscribe to changes with given parameters" }), 20);   // R-1: sem o SQL, a inscrição é aceita e logo recusada
        setTimeout(() => { canal.pronto = true; manda(m.topic, "system", { status: "ok", extension: "postgres_changes", channel: m.topic, message: "Subscribed to PostgreSQL" }); }, lab.rt.atrasoSystem);   // só daqui em diante o banco é ouvido
      } else if (m.event === "access_token") { const c = ws.canais.get(m.topic); if (c) c.quem = dono(m.payload.access_token); }
      else if (m.event === "phx_leave") { ws.canais.delete(m.topic); manda(m.topic, "phx_reply", { status: "ok", response: {} }, m.ref, m.join_ref); }
      else if (m.event === "heartbeat") manda("phoenix", "phx_reply", { status: "ok", response: {} }, m.ref); });
  }); });
  lab.derrubar = () => { for (const w of wss.clients) w.terminate(); };
  await wal.query("select pg_create_logical_replication_slot('rt_' || current_database(), 'test_decoding', true)");
  let fim = false;
  const laco = (async () => { while (!fim) {
    const { rows } = await wal.query("select data from pg_logical_slot_get_changes('rt_' || current_database(), null, null)");
    for (const { data } of rows) { const m = /^table prova_eventos\.dev_fila: INSERT: atividade\[bigint\]:(\d+)/.exec(data); if (m) await entregar(Number(m[1])); }
    await new Promise((ok) => setTimeout(ok, 100));
  } })();
  async function entregar(id) {
    if (!(await sql("select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'prova_eventos' and tablename = 'dev_fila'")).length) return;
    for (const ws of wss.clients) for (const [topic, c] of ws.canais) {
      if (!c.pronto || !PESSOAS[c.quem] || !c.pc.some((x) => x.schema === "prova_eventos" && x.table === "dev_fila")) continue;
      try {
        const cols = (await como(c.quem, "select attname from pg_attribute where attrelid = 'prova_eventos.dev_fila'::regclass and attnum > 0 and not attisdropped and has_column_privilege(attrelid, attnum, 'select')")).map((x) => x.attname);
        const [l] = await como(c.quem, `select ${cols.join(",")} from prova_eventos.dev_fila where atividade = $1`, [id]); if (!l) continue;
        const rec = Object.fromEntries(Object.entries(l).map(([k, v]) => [k, k === "atividade" ? Number(v) : v]));
        for (let i = 0; i < lab.rt.repetir; i++) ws.manda(topic, "postgres_changes", { ids: [c.pc[0].id], data: { schema: "prova_eventos", table: "dev_fila", type: "INSERT", commit_timestamp: new Date().toISOString(), columns: cols.map((name) => ({ name, type: name === "atividade" ? "int8" : "text" })), record: rec, errors: null } });
      } catch { /* sem permissão na tabela: nada é entregue */ }
    }
  }
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); lab.url = "http://127.0.0.1:" + srv.address().port;
  lab.fechar = async () => { fim = true; await laco; lab.derrubar(); srv.closeAllConnections(); srv.close(); await wal.query("select pg_drop_replication_slot('rt_' || current_database())"); await wal.end(); await db.end(); };
  return lab;
}
