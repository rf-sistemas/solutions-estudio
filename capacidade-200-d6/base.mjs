// D6 · capacidade 200/24 h: banco descartável com as regras REAIS da Central e relógio simulado (libfaketime). SÓ LABORATÓRIO, socket local, dados fictícios.
import fs from "node:fs"; import { execSync } from "node:child_process"; import { createRequire } from "node:module";
const RAIZ = process.env.LAB_RAIZ, TRAB = process.env.LAB_TRAB, pg = createRequire(TRAB + "/")("pg"), B = process.env.PGBIN || "/usr/lib/postgresql/16/bin";
export const { assinarPasskey } = await import(`${RAIZ}/joana-estudio-d4/testes/apoio/assinar.mjs`); export const K = await import(`${RAIZ}/custodia/ordens-core.mjs`);
export const J = JSON.stringify, T0 = Date.UTC(2027, 0, 4, 3, 0, 0);           // segunda-feira, 00:00 na Bahia
export const iso = (t) => new Date(t).toISOString().replace(/\.\d+Z$/, "Z");
export function sorteio(s) { return () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const sh = (c) => execSync(c, { stdio: ["ignore", "pipe", "pipe"], shell: "/bin/bash" }).toString();
/** sobe uma cópia do molde; falso = relógio simulado */
export async function banco(nome, { falso = true, conexoes = 1 } = {}) {
  const d = `${TRAB}/bd-${nome}`, s = `${TRAB}/so-${nome}`; sh(`rm -rf ${d} ${s}; cp -a ${TRAB}/molde ${d}; mkdir -p ${s}; chown postgres ${s}`);
  const rel = (t) => { fs.writeFileSync(s + "/clk.n", iso(t).replace("T", " ").replace("Z", "") + "\n", { mode: 0o644 }); fs.renameSync(s + "/clk.n", s + "/clk"); }; rel(T0);
  const env = falso ? `LD_PRELOAD=${process.env.FAKETIME || "/usr/lib/x86_64-linux-gnu/faketime/libfaketime.so.1"} FAKETIME_TIMESTAMP_FILE=${s}/clk FAKETIME_NO_CACHE=1 FAKETIME_DONT_FAKE_MONOTONIC=1 ` : "";
  sh(`su postgres -c "${env}${B}/pg_ctl -D ${d} -o '-p 5400 -k ${s}' -l ${s}/log -w start" >/dev/null 2>&1`);
  const pool = new pg.Pool({ host: s, port: 5400, user: "postgres", database: "sim", max: conexoes }); pool.on("error", () => {});
  const lat = {}; const q = async (sql, p) => (await pool.query(sql, p)).rows;
  const rpc = async (fn, op, p = {}) => { const t = performance.now(); try { return (await pool.query(`select public.${fn}($1,$2::jsonb) r`, [op, J(p)])).rows[0].r; } finally { (lat[`${fn}.${op}`] ??= []).push(performance.now() - t); } };
  return { rel, q, rpc, lat, pool, dir: s, fim: async () => { await pool.end(); sh(`su postgres -c "${B}/pg_ctl -D ${d} -m immediate -w stop" >/dev/null 2>&1; rm -rf ${d} ${s}`); } };
}
/** cadastra as pistas (um canal, um emissor e uma rotina por pista) e, se pedido, abre os limites que hoje estão fixos no código */
export async function preparar(b, pistas, { limites = "hoje", ritmo = true, travaTarefa = false, tarefas = [], quota = 200, politicas = {}, filaRapida = false } = {}) {
  if (filaRapida) await b.q(fs.readFileSync(new URL("./fila-rapida.proposta.sql", import.meta.url), "utf8"));
  await b.q("delete from pts_hml.canais where agente not in ('dev1-claude','desenvolvedor-2','desenvolvedor-3')");
  for (const p of pistas) {
    await b.q("insert into pts_hml.emissores (id, nome, ativo) values ($1,$1,true) on conflict (id) do update set ativo = true, expira_em = null", [p.emissor]);
    await b.q("insert into pts_hml.agentes (id, emissor, modo) values ($1,$2,'manual') on conflict (id) do nothing", [p.id, p.emissor]);
    await b.q("insert into pts_hml.canais (agente, tipo, emissor, intervalo_min, limite_dia, ativo) values ($1,'claude_code_api',$2,10,12,false) on conflict (agente) do update set emissor = excluded.emissor, intervalo_min = 10", [p.id, p.emissor]); }
  if (limites === "aberto") await b.q(fs.readFileSync(new URL("./abrir-limites.lab.sql", import.meta.url), "utf8"));
  const pol = {}; for (const p of pistas) pol[p.id] = { teto_24h: limites === "aberto" ? quota : p.id.startsWith("desenvolvedor-2") ? 12 : 24, max_janela: limites === "aberto" ? quota : 12, custo_brl_acionamento: 0, orcamento_brl_24h: 0, bloqueado: false, ...politicas };
  await b.q("update pts_hml.config set valor = valor || $1::jsonb where chave = 'central_politica'", [J(pol)]);
  if (limites === "aberto") await b.q("update pts_hml.canais set limite_dia = $1 where agente = any($2)", [quota, pistas.map((p) => p.id)]);
  await b.q("update pts_hml.config set valor = $1::jsonb where chave = 'd1_intervalo_por_conclusao'", [J(ritmo)]);
  if (travaTarefa) await b.q(fs.readFileSync(new URL("./trava-por-tarefa.lab.sql", import.meta.url), "utf8"));
  await b.q("set session_replication_role = replica"); for (const t of tarefas) await b.q("insert into pts_hml.tarefas (id, projeto, ambiente, emissor, corpo_sha256, envelope, estado, seq, executor, revisor, camada, processamento, peso) values ($1,'teste','homologacao','solutions-estudio',md5($1)||md5($1),'{}','criada',0,'dev1-claude','desenvolvedor-3','x','x',1) on conflict do nothing", [t]); await b.q("set session_replication_role = origin");
}
let ns = 0; const A32 = "0123456789ABCDEFGHJKLMNPQRSTVWXYZ"; export const codigo = (t, pre = "ORD") => { let n = ++ns * 7919 + 1048576, s = ""; for (let i = 0; i < 8; i++) { s = A32[n % 32] + s; n = Math.floor(n / 32); } return `${pre}-${iso(t).slice(0, 10).replaceAll("-", "")}-${s}`; };
/** janela JANELA/2 assinada pela passkey FICTÍCIA e conferida pelo próprio banco */
export async function janela(b, t, quant, tetos, horas = 24) {
  const L = (o) => Object.entries(o).sort().map(([a, n]) => `${a}=${n}`).join(" "), ord = { versao: "ORD/1", ordem_id: codigo(t), emissor: "renato.couto", chave_id: "passkey", classe: "janela", tarefa: "TSK-20261213-DEV102", emitida_em: iso(t), expira_em: iso(t + horas * 36e5), texto: `JANELA/2 ${L(quant)} | teto24 ${L(tetos)} | escopo *` };
  return b.rpc("pts_central_janela", "abrir", { versao: "JANELA/2", ord, assinatura: assinarPasskey(K.canonicoOrdem(ord)), humano: "renato.couto", agentes: quant, teto24: tetos, escopo: null, fim: ord.expira_em });
}
export const ordem = (t, d, para, validadeH) => ({ versao: "ORD/1", ordem_id: codigo(t), emissor: "joana", chave_id: "teste", classe: "hml_baixo_risco", para, tarefa: d.tarefa, tipo: d.tipo ?? "executar", texto: `[finalidade: ${d.id}] demanda fictícia de laboratório`, emitida_em: iso(t), expira_em: iso(t + validadeH * 36e5) });
export const emitir = (b, ord) => b.rpc("pts_central_d4", "emitir_unico", { ord, assinatura: { lab: true }, conferida: true, origem: "joana_mcp", humano: "joana" });
export const cancelar = (b, t, cod, tarefa, txt) => b.rpc("pts_central", "emitir", { ord: { versao: "ORD/1", ordem_id: codigo(t), emissor: "joana", chave_id: "teste", classe: "cancelar", tarefa, referencia: cod, texto: txt, emitida_em: iso(t), expira_em: iso(t + 36e5) }, assinatura: { lab: true }, conferida: true, origem: "joana_mcp", humano: "joana" });
export const pct = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
