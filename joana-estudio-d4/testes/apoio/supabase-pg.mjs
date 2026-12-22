// D4 · S20-6 — duplo do supabase-js sobre o Postgres DESCARTÁVEL, como service_role (as permissões do banco valem). Sem rede.
import { execFile } from "node:child_process";
const [cmd, ...base] = process.env.D4_PSQL.split(" "), lit = (v) => v === null || v === undefined ? "null" : "'" + String(v).replace(/'/g, "''") + "'";
export const consulta = (q, papel = "service_role") => new Promise((ok, no) => { const p = execFile(cmd, [...base, "-d", globalThis.LAB.banco, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"], { encoding: "utf8" }, (e, o, x) => e ? no(new Error(x)) : ok(o.trim())); p.stdin.end(`${papel ? `set role ${papel};\n` : ""}${q};\n`); });
export function createClient() {
  const from = (t) => { let w = [], ord = "", lim = "", op = "select", v; const a = { select: () => a, eq: (k, x) => (w.push(`${k} = ${lit(x)}`), a), in: (k, x) => (w.push(`${k} in (${x.map(lit)})`), a), lt: (k, x) => (w.push(`${k} < ${lit(x)}`), a), gte: (k, x) => (w.push(`${k} >= ${lit(x)}`), a),
      order: (k, o) => (ord = ` order by ${k}${o?.ascending === false ? " desc" : ""}`, a), limit: (n) => (lim = ` limit ${n}`, a), update: (x) => (op = "update", v = x, a), insert: (x) => (op = "insert", v = x, a), upsert: (x) => (op = "insert", v = x, a),
      single: () => um(), maybeSingle: () => um(), then: (ok, no) => roda().then((data) => ({ data, error: null }), (error) => ({ data: null, error })).then(ok, no) };
    const um = () => roda().then((d) => ({ data: d[0] ?? null, error: null }), (error) => ({ data: null, error }));
    const roda = async () => { const onde = w.length ? " where " + w.join(" and ") : "", ks = Object.keys(v || {});
      const q = op === "select" ? `select x from public.${t} x${onde}${ord}${lim}` : op === "update" ? `update public.${t} x set ${ks.map((k) => `${k} = ${lit(v[k])}`)}${onde} returning x` : `insert into public.${t} as x (${ks}) values (${ks.map((k) => lit(v[k]))}) returning x`;
      const o = await consulta(op === "select" ? `select coalesce(json_agg(x), '[]') from (${q}) y` : `with y as (${q}) select coalesce(json_agg(x), '[]') from y`); return JSON.parse(o); }; return a; };
  return { from, auth: { getUser: async (t) => ({ data: { user: LAB.sessoes[t] ? { email: LAB.sessoes[t] } : null } }) }, storage: { from: () => ({ createSignedUrl: async () => ({ data: null }), upload: async () => ({}), download: async () => ({ data: null }) }) },
    rpc: async (n, p) => { if (n === "ler_segredo") return { data: "chave-ficticia", error: null }; if (LAB.rpc) return LAB.rpc(n, p);
      try { return { data: JSON.parse(await consulta(`select public.${n}(${lit(p.op)}, ${lit(JSON.stringify(p.p))}::jsonb)`)), error: null }; } catch (error) { return { data: null, error }; } } };
}
