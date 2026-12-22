// D8 · integração D1 × D4 × D7 em LABORATÓRIO (21/12/2026). Nada sai da máquina; dados fictícios; nada é implantado.
//
//   tela   = SOL do D7 (claude/d7-joana-rapida-correcao @ee266bf), servida do worktree do D7 SEM troca de arquivo:
//            conversa do D5 1.0.1 + Joana rápida 1.1.0 + encaixe do D8 + cliente/adaptador do D4 que o D7 carrega.
//            Variante D4_PAGINA=v54: só os arquivos /joana-estudio-d4/* da página passam a vir do D4 v5.4 (c7ad67c).
//   rota   = rota HTTP do D4 v5.4 (rota/estudio-joana.ts + conferir-cadastro.ts) atrás do anfitrião do D8.
//   banco  = D4 v5.4 + Joana integral do D1 (v1 → implantado → v1.1) num Postgres 16 descartável (bin/banco-integrado.sh).
//   função = o atender.mjs do D1 v1.1 (@ebefe36) SEM mudança, chamado por NOTIFY no lugar do pg_net; o MODELO é simulado
//            (texto fixo marcado "[LAB D8]", em trechos) — nada imita a Joana e nada chama a OpenAI.
//   Realtime = canal de teste com a forma do supabase-js (o mesmo artifício do D7), alimentado pelas linhas REAIS de
//            joana_memoria.rascunhos, com a regra da RLS do D1 (só o solicitante recebe a linha).
//   Joana pelo ChatGPT = as ferramentas MCP do D4 v5.4 com o login fictício da Joana (estudio_recebimento / estudio_responder).
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";

const env = (k) => { const v = process.env[k]; if (!v) throw new Error(`variável ${k} ausente: rode por bin/rodar-integrado.sh`); return v; };
export const D4WT = env("D4_WT"), D7WT = env("D7_WT"), D1WT = env("D1_WT"), D8 = env("D8_RAIZ");
const PG = createRequire(env("PG_MODULO"))("pg");
const PW = process.env.PLAYWRIGHT || "/opt/node-tools/node_modules/playwright/index.mjs";
const CHROME = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".png": "image/png", ".css": "text/css", ".webmanifest": "application/manifest+json", ".json": "application/json" };
export const ORIGEM = "http://estudio.laboratorio.invalid";
export const SEGREDO = "d8".repeat(32);   // o mesmo que bin/banco-integrado.sh grava no Vault do laboratório
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
export const sha256hex = async (t) => createHash("sha256").update(t).digest("hex");

export async function montar({ d4Pagina = process.env.D4_PAGINA || "v4" } = {}) {
  const apoio = await import(join(D4WT, "joana-estudio-d4/testes/apoio/banco.mjs"));
  const b = apoio.banco(process.env.D4_DB);
  const { rotaEstudioJoana } = await import(join(D4WT, "joana-estudio-d4/rota/estudio-joana.ts"));
  const { criarConferenciaCadastro } = await import(join(D4WT, "joana-estudio-d4/rota/conferir-cadastro.ts"));
  const { ferramentasJoanaEstudio } = await import(join(D4WT, "joana-estudio-d4/mcp/joana-estudio.ts"));
  const { criarAnfitriao, armazemMemoria } = await import(join(D8, "estudio-integrado/canal-d4/anfitriao-rota.mjs"));
  const { atender } = await import(join(D1WT, "protocolo/joana-integral/v11/funcao/atender.mjs"));
  const pool = new PG.Pool({ host: env("PGSOCK"), port: Number(env("PGPORT")), user: env("PGUSER"), database: process.env.D4_DB, max: 8 });

  // ---------- banco ----------
  const sql = async (q, p = []) => (await pool.query(q, p)).rows;
  // a função do Supabase fala com o banco como service_role (supabase-js com a chave de serviço)
  async function rpcServico(fn, args) {
    const c = await pool.connect();
    try {
      await c.query("begin"); await c.query("set local role service_role");
      await c.query("select set_config('request.jwt.claims', '{\"role\":\"service_role\"}', true)");
      const r = await c.query(`select public.${fn}($1::text, $2::jsonb) as r`, [args.op, JSON.stringify(args.p ?? {})]);
      await c.query("commit"); return r.rows[0].r;
    } catch (e) { await c.query("rollback").catch(() => {}); throw e; } finally { c.release(); }
  }
  async function configurar(chave, valor) { await sql("update joana_memoria.config set valor = $2::jsonb, por = 'lab-d8', em = clock_timestamp() where chave = $1", [chave, JSON.stringify(valor)]); }
  // ativação do TST como no ativar-tst.sql do D1 (url local; sem cron: a recuperação é chamada pelo teste no lugar da agenda de 1 min)
  async function ligarIntegral(ligada = true) {
    await configurar("url_funcao", "http://lab-d8.invalid/functions/v1/joana-integral-tst"); await configurar("ligada", ligada);
    await sql(`alter table estudio_joana.eventos ${ligada ? "enable" : "disable"} trigger joana_integral_imediato`);
  }

  // ---------- "função joana-integral-tst" (executor local) ----------
  const fx = { modo: "como_esta", atraso_ms: 60, trechos: 4, cair: null, parado: false, chamadas: [], resultados: [], contextos: [] };
  // modelo SIMULADO no formato SSE da Responses API (o núcleo do D1 lê exatamente estes eventos)
  function modeloSimulado(seq) {
    return async function* (pedido) {
      const ultima = [...(pedido.input || [])].reverse().find((x) => x.role === "user");
      const txt = `[LAB D8] resposta simulada à mensagem seq ${seq}.`;
      const partes = txt.match(new RegExp(`.{1,${Math.ceil(txt.length / fx.trechos)}}`, "g"));
      for (const [i, d] of partes.entries()) {
        if (fx.cair === "durante" && i === 2) { fx.cair = null; throw new Error("queda simulada da função no meio da resposta"); }
        await espera(fx.atraso_ms); yield { type: "response.output_text.delta", delta: d };
      }
      yield { type: "response.completed", response: { usage: { input_tokens: 0, output_tokens: 0 } } };
      void ultima;
    };
  }
  // C-1/C-3 (correção proposta ao D1, provada aqui SEM mudar o núcleo): a porta 'responder' do D4 v5.x só aceita o login da Joana
  // e liga a resposta à mensagem por responde_a. O adaptador acrescenta os dois — é o que o D1 precisa fazer no nucleo.mjs.
  const JOANA_INTEGRAL_LOGIN = apoio.JOANA_MCP;   // no laboratório: o login fictício de papel 'joana' (no real: decisão do D4/Renato, ver CORRECOES.md)
  const rpcDaFuncao = (seq) => async (fn, args) => {
    if (fn === "joana_integral" && args.op === "contexto") { const r = await rpcServico(fn, args); fx.contextos.push(r); return r; }
    if (fx.modo === "corrigido" && fn === "estudio_joana" && args.op === "responder")
      return rpcServico(fn, { op: "responder", p: { ...args.p, login_mcp: JOANA_INTEGRAL_LOGIN, responde_a: seq } });
    return rpcServico(fn, args);
  };
  async function executar(msg) {
    fx.chamadas.push({ ...msg, em: Date.now() });
    if (fx.parado) return { feito: false, motivo: "função fora do ar (simulado)" };
    const r = await atender(msg, { rpc: rpcDaFuncao(msg.seq), segredo: SEGREDO, modelo: modeloSimulado(msg.seq), sha256hex, agora: () => Date.now() })
      .catch((e) => ({ feito: false, motivo: String(e?.message || e) }));
    fx.resultados.push({ ...msg, ...r }); return r;
  }
  const ouvinte = new PG.Client({ host: env("PGSOCK"), port: Number(env("PGPORT")), user: env("PGUSER"), database: process.env.D4_DB });
  await ouvinte.connect(); await ouvinte.query("listen d8_net");
  const emCurso = new Set();
  ouvinte.on("notification", (n) => {
    let x; try { x = JSON.parse(n.payload); } catch { return; }
    if (!/^[a-f0-9]{64}$/.test(x.segredo || "")) return;   // como o index.ts do D1: sem o segredo do Vault = 403
    const msg = { protocolo: x.body?.protocolo, seq: Number(x.body?.seq) };
    const p = executar(msg); emCurso.add(p); p.finally(() => emCurso.delete(p));
  });
  const ocioso = async () => { while (emCurso.size) await Promise.allSettled([...emCurso]); };

  // ---------- Realtime de teste alimentado pelas linhas reais de joana_memoria.rascunhos ----------
  const assinantes = new Set();   // { page, uid }
  let ultimoRt = new Date(0).toISOString(), rtParado = false;
  const rtLaco = setInterval(async () => {
    if (rtParado || !assinantes.size) return;
    let linhas; try { linhas = await sql("select protocolo, seq_origem, solicitante::text, texto, final, erro, to_char(atualizado_em at time zone 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') as atualizado_em from joana_memoria.rascunhos where atualizado_em > $1::timestamptz order by atualizado_em", [ultimoRt]); } catch { return; }
    for (const l of linhas) {
      ultimoRt = l.atualizado_em;
      for (const a of assinantes) {
        if (a.uid !== l.solicitante) continue;   // RLS do D1: rascunho_do_solicitante
        await a.page.evaluate((r) => { for (const c of (window.__rt?.canais || [])) if (!c.fechado && c.cfg && c.cfg.filter === "protocolo=eq." + r.protocolo) c.cb({ new: r }); }, { ...l, seq_origem: Number(l.seq_origem) }).catch(() => {});
      }
    }
  }, 120);
  const RT_FALSO = () => {
    window.__rt = { canais: [] };
    window.supabase = { createClient: () => ({ realtime: { setAuth: async () => {} }, removeChannel: (c) => { if (c) c.fechado = true; },
      channel: (nome) => { const c = { nome, on(t, cfg, cb) { c.cfg = cfg; c.cb = cb; return c; }, subscribe(cb) { c.estado = cb; window.__rt.canais.push(c); setTimeout(() => cb && cb("SUBSCRIBED"), 0); return c; }, unsubscribe() { c.fechado = true; } }; return c; } }) };
  };

  // ---------- rota + anfitrião + página ----------
  const cadastro = criarConferenciaCadastro(b.rpcAsync, apoio.CHAVE_TESTE);
  const rota = (m, u, t, usr, rpc, arm) => rotaEstudioJoana(m, u, t, usr, rpc, arm, cadastro);
  const sessoesMap = new Map();
  const atenderRota = criarAnfitriao({ rota, sessoes: { async conferir(t) { return sessoesMap.get(t) || null; } }, rpc: b.rpcAsync, armazem: armazemMemoria(), origens: [ORIGEM] });
  const chamadasRota = []; let rotaFora = false, regraRede = null;
  const PESSOAS = "ana.ficticia,bruno.ficticio,giane.ficticia";
  const TAG = 'data-pessoas="renato.couto" data-ligado="1"></script>';
  const srv = createServer((q, r) => {
    const cam = decodeURIComponent(new URL(q.url, "http://x").pathname);
    // D8_ENCAIXE=novo: o encaixe do D8 deste ramo (com a C-7) no lugar do que o D7 carrega (3589450); o resto da página não muda
    // D8_PAGINA_D4_RAIZ=<checkout>: os /joana-estudio-d4/* da página vêm desse checkout (ex.: adaptador da Joana RC2 do D1 @a05bed8), sem copiar
    const raiz = process.env.D8_PAGINA_D4_RAIZ && cam.startsWith("/joana-estudio-d4/") ? process.env.D8_PAGINA_D4_RAIZ
      : d4Pagina === "v54" && cam.startsWith("/joana-estudio-d4/") ? D4WT
      : process.env.D8_ENCAIXE === "novo" && cam === "/estudio-integrado/canal-d4/encaixe-sol/sol-canal-joana.js" ? D8 : D7WT;
    // D8_ENCAIXE_ARQ=<arquivo>: valida um encaixe vindo de outro ramo (ex.: a Joana RC2 do D1 @a05bed8) sem copiá-lo para cá
    const arqEnc = process.env.D8_ENCAIXE_ARQ && cam === "/estudio-integrado/canal-d4/encaixe-sol/sol-canal-joana.js" ? process.env.D8_ENCAIXE_ARQ : null;
    const f = arqEnc || join(raiz, cam); if (!arqEnc && (!f.startsWith(raiz) || !existsSync(f))) { r.writeHead(404); return r.end(); }
    let corpo = readFileSync(f);
    if (cam === "/index.html") { const t = corpo.toString(); if (!t.includes(TAG)) throw new Error("index.html do D7 mudou a linha do encaixe"); corpo = t.replace(TAG, `data-pessoas="${PESSOAS}" data-ligado="1"></script>`); }
    r.writeHead(200, { "Content-Type": TIPOS[extname(cam)] || "application/octet-stream", "Cache-Control": "no-store" }); r.end(corpo);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const { chromium } = await import(PW); const nav = await chromium.launch({ executablePath: CHROME });

  const IDS = { ana: apoio.ANA, bruno: apoio.BRUNO, carla: apoio.CARLA }, USR = { ana: "ana.ficticia", bruno: "bruno.ficticio", carla: "carla.ficticia" };
  async function pagina(u = "ana", { contexto, estado } = {}) {
    const ctx = contexto || await nav.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block", ...(estado ? { storageState: estado } : {}) });
    const p = await ctx.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
    if (!contexto) await ctx.route((x) => !x.href.startsWith(base), async (rt) => {
      const q = rt.request(), url = new URL(q.url());
      if (!url.hostname.endsWith(".supabase.co")) return rt.abort();
      const m = /^\/functions\/v1\/estudio-joana(\/estudio\/v1\/.*)$/.exec(url.pathname);
      if (m) {
        if (rotaFora) return rt.abort("internetdisconnected");
        // regra de falha por chamada (testes de queda): "abortar" (não chega ao servidor), "perder_resposta" (o servidor grava, a resposta
        // não volta), { atrasar: ms } (chega depois)
        const regra = regraRede ? regraRede({ u, metodo: q.method(), cam: m[1] }) : null;
        if (regra === "abortar") { chamadasRota.push({ u, metodo: q.method(), cam: m[1], em: Date.now(), abortada: true }); return rt.abort("internetdisconnected"); }
        if (regra && regra.atrasar) await new Promise((r) => setTimeout(r, regra.atrasar));
        chamadasRota.push({ u, metodo: q.method(), cam: m[1], em: Date.now() });
        const x = await atenderRota({ metodo: q.method(), url: m[1] + url.search, cabecalhos: { ...q.headers(), origin: ORIGEM }, corpo: q.postData() });
        if (regra === "perder_resposta") return rt.abort("connectionreset").catch(() => {});
        return rt.fulfill({ status: x.status, headers: { ...x.cabecalhos, "access-control-allow-origin": "*" }, body: JSON.stringify(x.corpo) });
      }
      if (url.pathname === "/functions/v1/estudio-motor") return rt.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ pedido: null, mensagens: [], versoes: [] }) });
      if (url.pathname.startsWith("/rest/v1/projetos")) return rt.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([{ id: "teste", nome: "Projeto interno de teste (fictício)", codigo: "TST", sigla: "TS", cor: "#334155", ativo: true, ordem: 1 }]) });
      return rt.fulfill({ status: 200, contentType: "application/json", body: url.pathname.startsWith("/rest/") ? "[]" : "{}" });
    });
    const id = IDS[u], token = "lab-" + Math.random().toString(36).slice(2) + Date.now().toString(36) + "xxxxxxxx";
    sessoesMap.set(token, { id, nome: u + " (fictício)", ativo: true });
    await p.addInitScript((s) => { if (!sessionStorage.getItem("__sessao_teste")) { sessionStorage.setItem("sol_sessao", s); sessionStorage.setItem("__sessao_teste", "1"); } },
      JSON.stringify({ access_token: token, user: { id, email: USR[u] + "@teste.invalid", user_metadata: { usuario: USR[u], nome: u } } }));
    await p.goto(`${base}/index.html`);
    await p.waitForFunction(() => typeof E !== "undefined" && E.projeto && document.getElementById("txt"), null, { timeout: 20000 });
    await p.waitForFunction(() => window.SolCanalJoana && SolCanalJoana.decidir({ ia: "auto", projeto: "teste", token: "x" }), null, { timeout: 20000 });
    await p.evaluate(RT_FALSO);
    const a = { page: p, uid: id }; assinantes.add(a);
    return { p, ctx, erros, u, sair: async () => { assinantes.delete(a); if (!contexto) await ctx.close(); else await p.close(); } };
  }

  // envio pela caixa da conversa (o caminho do toque em Enviar); devolve o protocolo e a seq DESTA mensagem
  const RE_REG = /Registrado para a Joana com o protocolo (DEM-\d{8}-[0-9A-Z]{8})/;
  const registros = (p) => p.evaluate((re) => [...document.querySelectorAll("#fio .m")].map((m) => (m.textContent.match(new RegExp(re)) || [])[1]).filter(Boolean), RE_REG.source);
  async function enviar(p, texto, { arquivo, esperar = true } = {}) {
    const antes = (await registros(p)).length;
    if (arquivo) await p.setInputFiles("#fArquivo", arquivo);
    await p.evaluate(() => { E.ia = "joana"; }); await p.fill("#txt", texto); await p.click("#btEnv");
    if (!esperar) return { antes };
    await p.waitForFunction(([n, re]) => [...document.querySelectorAll("#fio .m")].filter((m) => new RegExp(re).test(m.textContent)).length > n, [antes, RE_REG.source], { timeout: 20000 });
    const prot = (await registros(p)).pop();
    return { prot, seq: await seqDe(prot, texto) };
  }
  async function eventos(prot) { return (await sql("select seq::int, tipo, autor, texto, dados from estudio_joana.eventos where protocolo = $1 order by seq", [prot])); }
  async function seqDe(prot, texto) { const e = (await eventos(prot)).filter((x) => x.autor === "solicitante" && x.texto === texto).pop(); return e ? e.seq : null; }
  const bolhas = (p) => p.evaluate(() => [...document.querySelectorAll(".ec-bolha .corpo")].map((c) => c.textContent));
  const esperarBolha = (p, re, timeout = 10000) => p.waitForFunction((s) => [...document.querySelectorAll(".ec-bolha .corpo")].some((c) => new RegExp(s).test(c.textContent) && !c.closest(".ec-escrevendo")), re.source, { timeout });
  const estadoCartao = (p, prot) => p.evaluate((pr) => (document.querySelector(`.ec-cartao[data-protocolo="${pr}"] .ec-rot`) || {}).dataset?.estado || null, prot);

  // ---------- a Joana pelo caminho atual (ChatGPT → MCP do D4), só ferramentas, sem modelo ----------
  const joana = {}; const zf = new Proxy(function () {}, { get: () => () => zf, apply: () => zf });
  ferramentasJoanaEstudio((nome, _d, _s, fn) => (joana[nome] = fn), zf, b.rpcAsync, { loginMcp: apoio.JOANA_MCP });

  async function fechar() { clearInterval(rtLaco); await ocioso(); await nav.close(); srv.close(); await ouvinte.end(); await pool.end(); }
  return { b, apoio, sql, rpcServico, configurar, ligarIntegral, fx, executar, ocioso, pagina, enviar, eventos, seqDe, bolhas, esperarBolha, estadoCartao, registros, joana,
    chamadasRota, rede: { fora: (v) => { rotaFora = v; }, regra: (f) => { regraRede = f; } }, nav, base, realtime: { parar: (v) => { rtParado = v; } }, fechar, d4Pagina };
}
