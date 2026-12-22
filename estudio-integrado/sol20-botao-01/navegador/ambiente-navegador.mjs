// D8 · o ambiente que a pts-hml do D4 espera (Deno.env, Deno.serve, fetch do banco/GitHub/chave), dentro da página.
// É importado ANTES da pts-hml (central-navegador.mjs), como os ganchos do laboratório do D4. Valores fictícios de laboratório.
export const LAB = { porta: null, rpc: null, github: null, chave: null };
const amb = { SUPABASE_URL: "http://banco.ficticio", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service-role-ficticia-de-laboratorio", PTS_ANCORA_CHAVE: "ancora-ficticia-de-laboratorio-0123456789", D4_GITHUB_LEITURA: "leitura-ficticia" };
globalThis.Deno = { env: { get: (k) => amb[k] }, serve: (f) => { LAB.porta = f; } };
// supabase-js do D4 → public.<rpc>(op, p) no banco da página (ganchos.mjs do D4 faz o mesmo com o psql)
globalThis.criarClienteLab = () => ({ storage: {}, rpc: async (n, { op, p }) => { try { return { data: await LAB.rpc(n, op, p), error: null }; } catch (e) { console.warn("Central do D4 (rpc " + n + "/" + op + "):", e.message); return { data: null, error: { message: e.message, code: e.code } }; } } });
const fetchDaPagina = globalThis.fetch.bind(globalThis);
globalThis.fetch = async (u, o = {}) => {
  const url = new URL(typeof u === "string" ? u : u.url, location.href), J = (x, s = 200) => new Response(typeof x === "string" || x instanceof Uint8Array ? x : JSON.stringify(x), { status: s });
  const cab = (k) => (o.headers instanceof Headers ? o.headers.get(k) : o.headers?.[k] ?? o.headers?.[k.toLowerCase()]);
  if (url.host === "banco.ficticio") return cab("Authorization") === "Bearer renato" ? J({ email: "renato.couto@laboratorio.invalid" }) : J({}, 401);
  if (url.host === "raw.githubusercontent.com") return J(LAB.chave);
  if (url.host !== "api.github.com") return fetchDaPagina(u, o);
  if ((o.method ?? "GET") !== "GET" || cab("authorization") !== "Bearer leitura-ficticia") return J({ message: "só leitura" }, 403);
  const g = LAB.github; if (!g) return J({}, 503);
  let m = /^\/repos\/([\w-]+\/[\w-]+)\/git\/ref\/heads\/(.+)$/.exec(url.pathname);
  if (m) { const r = decodeURIComponent(m[2]), s = g.ponta(m[1], r); return s ? J({ ref: "refs/heads/" + r, object: { sha: s } }) : J({}, 404); }
  m = /^\/repos\/([\w-]+\/[\w-]+)\/compare\/main\.\.\.([0-9a-f]{40})$/.exec(url.pathname); if (m) { const b = g.base(m[1], m[2]); return b ? J({ merge_base_commit: { sha: b } }) : J({}, 404); }
  m = /^\/repos\/([\w-]+\/[\w-]+)\/contents\/(.+)$/.exec(url.pathname); if (m) { const b = g.arquivo(m[1], url.searchParams.get("ref"), decodeURIComponent(m[2])); return b === null ? J({}, 404) : J(b); }
  return J({}, 404);
};
