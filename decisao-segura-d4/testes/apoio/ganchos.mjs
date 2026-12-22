// D4 · LABORATÓRIO: carrega a pts-hml REAL (index.ts + patch) no Node. Só as bibliotecas npm viram duplos; o banco é o Postgres descartável,
// chamado como service_role (as permissões do banco valem). Nenhuma chamada de rede sai.
import { registerHooks } from "node:module"; import { execFile } from "node:child_process";
const [cmd, ...base] = process.env.D4_PSQL.split(" ");
export const consulta = (banco, q, papel = null) => new Promise((ok, no) => { const p = execFile(cmd, [...base, "-d", banco, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", "-f", "-"], { encoding: "utf8", maxBuffer: 1 << 26 }, (e, o, x) => {
  if (!e) return ok(o.trim()); const m = /ERROR:\s+(\w{5}): (.*)/.exec(x); no(Object.assign(new Error(m?.[2] ?? x), { code: m?.[1] })); }); p.stdin.end(`${papel ? `set role ${papel};\n` : ""}${q};\n`); });
export const lit = (o) => "$j$" + JSON.stringify(o ?? {}) + "$j$::jsonb";
globalThis.criarClienteLab = () => ({ storage: {}, rpc: async (n, { op, p }) => { try { const h = globalThis.LAB.antesRpc; if (h) await h(n, op, p); const o = await consulta(globalThis.LAB.banco, `select public.${n}('${op}', ${lit(p)})`, "service_role"); return { data: o ? JSON.parse(o) : null, error: null }; } catch (error) { return { data: null, error }; } } });
const D = { "npm:ajv@8.17.1/dist/2020.js": "export default class { compile() { return () => true } }", "npm:ajv-formats@3.0.1": "export default () => {}", "npm:@supabase/supabase-js@2.49.4": "export const createClient = () => globalThis.criarClienteLab()" };
registerHooks({ resolve: (s, c, n) => D[s] ? { url: "data:text/javascript," + encodeURIComponent(D[s]), shortCircuit: true } : n(s, c) });
