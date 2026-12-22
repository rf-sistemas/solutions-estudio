// D8 · Central do D4 em LABORATÓRIO para o fluxo SOL20: a pts-hml REAL do D4 @825bd24 (index.ts + patch + decisao-maestro.ts), com o SQL
// d4_decisao_segura.sql num Postgres 16 DESCARTÁVEL, carregada no Node do mesmo jeito que o laboratório do próprio D4
// (decisao-segura-d4/testes/apoio/central.mjs e ganchos.mjs, reaproveitados SEM alteração a partir de um worktree do commit dele).
// O que muda em relação ao laboratório do D4: o "GitHub" que a rota lê são os repositórios git LOCAIS do laboratório do D8
// (laboratorio/app-ficticio e laboratorio/pareceres), lidos byte a byte. Nada sai da máquina: sem HML, sem GitHub, sem rede.
// Simulados aqui (e marcados assim): a sessão do Renato (Bearer de laboratório), a passkey (chave FICTÍCIA do D4) e a leitura do GitHub.
// Pré-requisito: source decisao-segura-d4/testes/base.sh no worktree do D4 (exporta D4_PSQL e D4_PTS_INDEX e cria o molde ds_novo).
import { createHash, createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const D4 = { commit: process.env.D4_COMMIT || "825bd24", ramo: "claude/d4-decisao-segura" };
/** como o laboratório do D8 aparece para a Central: o projeto fictício "teste" do D4 e os dois repositórios dele */
export const REPO_D4 = "rf-sistemas/solutions-estudio", PAR_D4 = "rf-sistemas/solutions-tests", TELA = "index.html";
export const REPO_LAB = { [REPO_D4]: "laboratorio/app-ficticio", [PAR_D4]: "laboratorio/pareceres" };
export const RENATO_EMAIL_FICTICIO = "renato.couto@rflogistica.com.br";   // o mesmo e-mail fictício do laboratório do D4 (operadores)
const h = (x) => createHash("sha256").update(x).digest("hex");

let pronto = null, porta = null, git = null;
const amb = { SUPABASE_URL: "http://banco.ficticio", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service-role-ficticia-de-laboratorio", PTS_ANCORA_CHAVE: "ancora-ficticia-de-laboratorio-0123456789", D4_GITHUB_LEITURA: "leitura-ficticia" };
/** leituras do "GitHub" feitas pela rota (para o diário e os testes) */
export const leiturasGitHub = [];

/** carrega uma vez por processo: ganchos do D4 (banco descartável como service_role), passkey fictícia do D4 e a pts-hml com o patch */
export function carregarCentralD4() {
  return (pronto ??= (async () => {
    const raiz = process.env.D4_RAIZ; if (!raiz || !process.env.D4_PSQL || !process.env.D4_PTS_INDEX) throw new Error("Central do D4: rode com D4_RAIZ, D4_PSQL e D4_PTS_INDEX (bin/central-d4.sh)");
    const apoio = (f) => import(pathToFileURL(join(resolve(raiz), "decisao-segura-d4/testes/apoio", f)).href);
    const { consulta, lit } = await apoio("ganchos.mjs"), { assinarPasskey, CHAVE_TESTE } = await apoio("assinar.mjs");
    const cliente = await import(pathToFileURL(join(resolve(raiz), "decisao-segura-d4/cliente/decisao-cliente.mjs")).href);
    const imp = h(Buffer.from(CHAVE_TESTE.spki, "base64url")).slice(0, 32);
    const CHAVE = { v: 1, humano: "renato.couto", alg: -7, ...CHAVE_TESTE, impressao: imp, desde: "2026-12-01T00:00:00Z", posse: assinarPasskey(JSON.stringify({ v: "PTS-POSSE/1", impressao: imp, humano: "renato.couto" })) };
    globalThis.LAB = { banco: "" }; globalThis.Deno = { env: { get: (k) => amb[k] }, serve: (f) => { porta = f; } };
    const fetchOriginal = globalThis.fetch;
    globalThis.fetch = async (u, o = {}) => {
      const url = new URL(typeof u === "string" ? u : u.url), J = (x, s = 200) => new Response(typeof x === "string" || x instanceof Uint8Array ? x : JSON.stringify(x), { status: s });
      if (url.host === "banco.ficticio") { const s = o.headers?.Authorization; return s === "Bearer renato" ? J({ email: RENATO_EMAIL_FICTICIO }) : s === "Bearer joana" ? J({ email: "joana@ficticio.invalid" }) : J({}, 401); }
      if (url.host === "raw.githubusercontent.com") return J(CHAVE);
      if (url.host !== "api.github.com") return fetchOriginal(u, o);
      if ((o.method ?? "GET") !== "GET" || o.headers?.authorization !== "Bearer leitura-ficticia") return J({ message: "só leitura" }, 403);
      if (!git) return J({}, 503);
      leiturasGitHub.push(url.pathname + url.search); if (git.fora) return J({}, git.fora);
      let m = /^\/repos\/([\w-]+\/[\w-]+)\/git\/ref\/heads\/(.+)$/.exec(url.pathname);
      if (m) { const s = git.ponta(m[1], decodeURIComponent(m[2])); return s ? J({ ref: "refs/heads/" + decodeURIComponent(m[2]), object: { sha: s } }) : J({}, 404); }
      m = /^\/repos\/([\w-]+\/[\w-]+)\/compare\/main\.\.\.([0-9a-f]{40})$/.exec(url.pathname); if (m) { const b = git.base(m[1], m[2]); return b ? J({ merge_base_commit: { sha: b } }) : J({}, 404); }
      m = /^\/repos\/([\w-]+\/[\w-]+)\/contents\/(.+)$/.exec(url.pathname); if (m) { const b = git.arquivo(m[1], url.searchParams.get("ref"), decodeURIComponent(m[2])); return b === null ? J({}, 404) : J(new Uint8Array(b)); }
      return J({}, 404);
    };
    await import(pathToFileURL(resolve(process.env.D4_PTS_INDEX)).href);
    const kA = createHmac("sha256", amb.PTS_ANCORA_CHAVE).update("PTS-ANCORA/2").digest("hex"); let cab = createHmac("sha256", kA).update("PTS-CADEIA/1:1").digest("hex"); for (let i = 0; i < 20000; i++) cab = h(cab);
    return { consulta, lit, assinarPasskey, cliente, ancora: { cab, kA } };
  })());
}

/** o "GitHub" da rota = os bare do laboratório do D8, lidos sem cortar nenhum byte (o sha256 do D8 e o da Central têm de bater) */
export function gitDoLaboratorio(lab, apelidos) {
  const bare = (repo) => REPO_LAB[repo] && lab.bare(REPO_LAB[repo]);
  const cru = (repo, args) => { try { return execFileSync("git", ["--git-dir", bare(repo), ...args], { stdio: ["ignore", "pipe", "ignore"] }); } catch { return null; } };
  return {
    fora: 0,
    ponta(repo, ramo) { if (!bare(repo)) return null; const r = apelidos()[`${repo}|${ramo}`] ?? ramo, s = cru(repo, ["rev-parse", "--verify", "-q", "refs/heads/" + r]); return s ? s.toString().trim() : null; },
    base(repo, commit) { if (!bare(repo)) return null; const s = cru(repo, ["merge-base", "main", commit]); return s ? s.toString().trim() : null; },
    arquivo(repo, commit, caminho) { if (!bare(repo) || !/^[0-9a-f]{40}$/.test(commit || "")) return null; return cru(repo, ["show", `${commit}:${caminho}`]); },
  };
}

/**
 * abre a Central do D4 para UM laboratório do D8. novo=true cria um banco novo a partir do molde ds_novo (D4 + d4_decisao_segura.sql);
 * novo=false só se liga a um banco já criado (outro processo sobre o mesmo laboratório, ex.: o filho morto com SIGKILL).
 */
export async function abrirCentralD4({ lab, banco, novo = true, apelidos }) {
  const C = await carregarCentralD4(), { consulta, lit } = C;
  const meu = gitDoLaboratorio(lab, apelidos); git = meu; globalThis.LAB.banco = banco; globalThis.LAB.antesRpc = null;
  const sql = (q) => consulta(banco, q), js = async (q) => JSON.parse((await sql(q)).split("\n").pop());
  if (novo) {
    await consulta("postgres", `drop database if exists ${banco}`); await consulta("postgres", `create database ${banco} template ds_novo`);
    await sql(`insert into public.operadores (email, nome) values ('${RENATO_EMAIL_FICTICIO}', 'Fictício') on conflict do nothing; insert into pts_hml.config values ('ancora_janela_instalacao', to_jsonb(now() + interval '5 minutes')) on conflict (chave) do update set valor = excluded.valor; select pts_hml.ancora_instalar(1, '${C.ancora.cab}', 20000, 'pak1-${h(C.ancora.kA).slice(0, 8)}', null)`);
  }
  const pede = async (rota, corpo, { sessao = "renato", metodo = "POST" } = {}) => {
    globalThis.LAB.banco = banco; git = meu;   // um processo pode ter mais de um laboratório aberto: cada chamada usa o seu
    const r = await porta(new Request("http://x/pts-hml/pts/v1/" + rota, { method: metodo, headers: { ...(sessao ? { authorization: "Bearer " + sessao } : {}) }, ...(metodo === "POST" ? { body: JSON.stringify(corpo) } : {}) }));
    const tx = await r.text(); return { st: r.status, ...JSON.parse(tx || "{}") };
  };
  return { banco, sql, js, lit, pede, gh: meu, cliente: C.cliente, assinarPasskey: C.assinarPasskey };
}
