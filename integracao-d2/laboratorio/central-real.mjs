// A Central REAL no laboratório: a função HTTP pts-hml (index.ts, lida do git por SHA) respondendo em 127.0.0.1 sobre o PostgreSQL descartável.
// Trocados só na borda: o cliente do Supabase vira psql (mesmas funções do banco, como service_role) e o validador de envelope recusa tudo (só serve para criar tarefa, que aqui não se usa).
import { registerHooks } from "node:module"; import http from "node:http"; import { execFile, execFileSync } from "node:child_process"; import { promisify } from "node:util"; import { randomBytes } from "node:crypto";
const exec = promisify(execFile), [cmd, ...arg] = process.env.PSQL.split(" "), FN = process.env.LAB_FN, SQL = process.env.LAB_SQL;
const js = (s) => "data:text/javascript," + encodeURIComponent(s);
const TROCA = [[/^npm:ajv@/, js("export default class { compile() { const f = () => false; f.errors = []; return f; } }")], [/^npm:ajv-formats@/, js("export default () => {}")], [/^npm:@supabase\//, js("export const createClient = () => ({ rpc: (...a) => globalThis.__rpc(...a), storage: { from: () => { throw new Error('sem armazenamento no laboratório'); } } })")]];
registerHooks({ resolve(e, c, prox) { const t = TROCA.find(([r]) => r.test(e)); return t ? { url: t[1], shortCircuit: true } : prox(e, c); } });

export const segredos = { SUPABASE_URL: "http://laboratorio", SUPABASE_SERVICE_ROLE_KEY: "ficticia", PTS_ANCORA_CHAVE: "ancora-ficticia-de-laboratorio-0000" };
let tratador, atual; globalThis.Deno = { env: { get: (k) => segredos[k] }, serve: (f) => { tratador = f; } };
globalThis.fetch = async (u) => { throw new Error("rede proibida no laboratório: " + u); };
const q = (db, s) => [...arg, "-d", db, "-qtA", "-v", "ON_ERROR_STOP=1", "-c", s], lit = (o) => `$lab$${JSON.stringify(o)}$lab$::jsonb`;
globalThis.__rpc = async (fn, { op, p = {} }) => { if (!/^pts_[a-z0-9_]+$/.test(fn)) throw new Error("função " + fn);
  try { return { data: JSON.parse((await exec(cmd, q(atual, `set role service_role; select public.${fn}('${op}', ${lit(p)})`), { maxBuffer: 1 << 26 })).stdout.trim() || "null"), error: null }; }
  catch (e) { return { data: null, error: { message: /ERROR:\s+(.*)/.exec(e.stderr)?.[1] ?? e.message, code: /TAREFA OCUPADA|NÃO /.test(e.stderr) ? "P0001" : undefined } }; } };
await import("file://" + FN + "/index.ts");

export const registro = [];   // o que chegou à Central: método, rota, emissor do selo e resposta
export async function servir() {
  const s = http.createServer((r, w) => { let b = ""; r.on("data", (x) => (b += x)).on("end", async () => {
    const x = await tratador(new Request("http://x/pts-hml" + r.url, { method: r.method, headers: r.headers, ...(b ? { body: b } : {}) })), t = await x.text();
    registro.push({ m: r.method, rota: r.url, selo: b ? JSON.parse(b).integridade?.emissor : null, fase: b ? JSON.parse(b).fase : null, st: x.status }); w.writeHead(x.status, { "content-type": "application/json" }); w.end(t); }); });
  await new Promise((ok) => s.listen(0, "127.0.0.1", ok)); return { url: `http://127.0.0.1:${s.address().port}`, fechar: () => s.close() }; }
const bancos = [];
export function banco(molde) { const db = "lab_" + randomBytes(5).toString("hex"); execFileSync(cmd, [...arg, "-q", "-c", `create database ${db} template ${molde}`]); bancos.push(db); atual = db; registro.length = 0;
  const run = (s) => execFileSync(cmd, q(db, s), { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 }).trim();
  return { db, run, um: (s) => JSON.parse(run(s) || "null"), rpc: async (fn, op, p) => { const r = await globalThis.__rpc(fn, { op, p }); if (r.error) throw new Error(r.error.message); return r.data; },
    /** roda um arquivo do pacote; devolve a saída ou "ERRO <mensagem>" */
    arq: (f, ...antes) => { try { return execFileSync(cmd, [...arg, "-d", db, "-qtA", "-v", "ON_ERROR_STOP=1", ...antes.flatMap((a) => ["-c", a]), "-f", `${SQL}/${f}.sql`], { encoding: "utf8", stdio: "pipe" }); } catch (e) { return "ERRO " + (/ERROR:\s+(.*)/.exec(e.stderr)?.[1] ?? e.stderr); } } }; }
export const limpar = () => { for (const d of bancos.splice(0)) execFileSync(cmd, [...arg, "-q", "-c", `drop database if exists ${d} with (force)`]); };
