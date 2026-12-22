// D4 · DEV102 correções finais v16 · item 9 / V-6 — porta de autoria pela API do GitHub (fetch FALSO: nenhum acesso à rede, nenhum token real).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { portaAutoriaGitHub } from "../coordenacao/autoria-github.mjs";
import { autoriaDaEntrega } from "../coordenacao/autoria.mjs";
import { registrarProximoPasso } from "../mcp/central-fila.ts";
import { D1 } from "../coordenacao/proximo-passo.mjs";
import { entrega, sha40, REPO } from "./apoio/vinculo.mjs";

const S_D1 = "Claude-Session: https://claude.ai/code/session_D1xxxx", S_D3 = "Claude-Session: https://claude.ai/code/session_D3yyyy";
const IDS = { sessoes: ["session_D3yyyy"], logins: ["d3-bot"], emails: [], nomes: [], marcadores: [], confirmadas_por: "renato.couto" };
const cm = (marca, msg, login = null) => ({ sha: sha40(marca), author: login ? { login } : null, committer: null,
  commit: { author: { name: "Claude", email: "noreply@anthropic.com" }, committer: { name: "Claude", email: "noreply@anthropic.com" }, message: msg } });
/** GitHub falso: compare com paginação de 100; registra as URLs e cabeçalhos */
const gh = (commits, { status = "ahead", total = commits.length, http = 200, corta = Infinity } = {}) => {
  const urls = [], f = async (url, init) => {
    urls.push({ url, init }); if (http !== 200) return { status: http, json: async () => ({}) };
    const pg = Number(new URL(url).searchParams.get("page")), pp = Number(new URL(url).searchParams.get("per_page"));
    return { status: 200, json: async () => ({ status, total_commits: total, commits: commits.slice((pg - 1) * pp, Math.min(pg * pp, corta)) }) };
  };
  return { f, urls };
};
const porta = (g, o = {}) => portaAutoriaGitHub({ fetch: g.f, token: "falso", repos: [REPO], identidades: IDS, ...o });
const ent = (commit) => ({ repo: REPO, ramo: "claude/d1-x", commit });

test("AG-1 falha FECHADA sem identidades do D3 confirmadas pelo Renato, sem token ou com repositório fora da lista — nem chama o GitHub", async () => {
  const g = gh([cm("a", S_D1)]);
  for (const o of [{ identidades: undefined }, { identidades: { ...IDS, confirmadas_por: "joana" } }, { token: undefined }, { repos: ["outro/repo"] }]) {
    const r = await porta(g, o)(ent(sha40("a"))); assert.equal(r.verificado, false, JSON.stringify(o)); assert.equal(r.d3, null);
  }
  assert.equal((await porta(g)(ent("abc1234"))).verificado, false, "commit curto");
  assert.equal(g.urls.length, 0);
});
test("AG-2 entrega só do D1: verificada, sem D3; URL do compare base...commit e token só no cabeçalho", async () => {
  const g = gh([cm("a", S_D1), cm("b", S_D1)]);
  const r = await porta(g)(ent(sha40("b")));
  assert.deepEqual([r.verificado, r.d3, r.conferidos, r.fonte], [true, false, 2, "github-api"]);
  assert.equal(g.urls[0].url, `https://api.github.com/repos/${REPO}/compare/main...${sha40("b")}?per_page=100&page=1`);
  assert.equal(g.urls[0].init.headers.authorization, "Bearer falso"); assert.doesNotMatch(g.urls[0].url, /falso/);
});
test("AG-3 commit do D3 (pela sessão na mensagem OU pelo login do GitHub) → d3=true com os commits", async () => {
  assert.deepEqual((await porta(gh([cm("a", S_D1), cm("b", "fix\n" + S_D3)]))(ent(sha40("b")))).commits, [sha40("b").slice(0, 7)]);
  const r = await porta(gh([cm("a", S_D1, "d3-bot"), cm("b", S_D1)]))(ent(sha40("b")));
  assert.deepEqual([r.d3, r.commits], [true, [sha40("a").slice(0, 7)]]);
});
test("AG-4 paginação: 150 commits em 2 páginas, o do D3 na 2ª é achado; contraprova: resposta truncada → falha fechada", async () => {
  const lista = Array.from({ length: 150 }, (_, i) => cm("p" + i, i === 140 ? S_D3 : S_D1));
  const g = gh(lista), r = await porta(g)(ent(sha40("p149")));
  assert.deepEqual([r.verificado, r.d3, r.conferidos, g.urls.length], [true, true, 150, 2]);
  assert.equal((await porta(gh(lista, { corta: 100 }))(ent(sha40("p149")))).verificado, false);
});
test("AG-5 falha FECHADA: HTTP ≠ 200, rede caída, acima do limite, último commit ≠ entregue, base não ancestral", async () => {
  const um = [cm("a", S_D1)];
  const casos = [porta(gh(um, { http: 404 })), porta({ f: async () => { throw new Error("rede"); } }), porta(gh(um, { total: 5000 })),
    porta(gh(um), { limite: 0 })];
  for (const p of casos) assert.equal((await p(ent(sha40("a")))).verificado, false);
  assert.equal((await porta(gh(um))(ent(sha40("outro")))).verificado, false, "o compare não termina no commit entregue");
  assert.equal((await porta(gh([], { status: "behind" }))(ent(sha40("a")))).verificado, false);
});
test("AG-6 paridade: a porta do GitHub e a porta git local (autoria.mjs) classificam o MESMO histórico igual", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d4-autoria-")), git = (...a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8" }).trim();
  git("init", "-q"); git("config", "user.name", "Claude"); git("config", "user.email", "noreply@anthropic.com");
  git("commit", "-q", "--allow-empty", "-m", "base"); const base = git("rev-parse", "HEAD");
  for (const [i, s] of [[1, S_D1], [2, S_D3], [3, S_D1]]) git("commit", "-q", "--allow-empty", "-m", `c${i}\n\n${s}`);
  const shas = git("rev-list", "--reverse", `${base}..HEAD`).split("\n"), msgs = shas.map((s) => git("log", "-1", "--format=%B", s));
  const fake = shas.map((s, i) => ({ sha: s, author: null, committer: null, commit: { author: { name: "Claude", email: "noreply@anthropic.com" }, committer: { name: "Claude", email: "noreply@anthropic.com" }, message: msgs[i] } }));
  const local = autoriaDaEntrega({ dir, base, commit: shas[2], d3: IDS });
  const api = await porta(gh(fake))({ ...ent(shas[2]), base });
  assert.deepEqual([api.verificado, api.d3, api.commits, api.conferidos], [local.verificado, local.d3, local.commits, local.conferidos]);
  assert.equal(local.d3, true);
});
test("AG-7 integração no MCP (central_proximo_passo): com a porta, a entrega do D1 deixa de ficar em 'conferir-autoria'; D3 na entrega → conflito; porta falha → decisão", async () => {
  const TSK = "TSK-20261220-AUTOR1";
  const ordens = [{ id: 1, codigo: "ORD-1", para: D1, tipo: "executar", tarefa: TSK, texto: "[finalidade: execucao] x", estado: "concluida",
    criada_em: new Date(Date.now() - 3600e3).toISOString(), expira_em: new Date(Date.now() + 5 * 3600e3).toISOString(),
    atividade: [{ fase: "conclusao", detalhe: entrega("ent-ag7"), em: new Date(Date.now() - 600e3).toISOString() }] }];
  const historico = async () => ({ ordens, canais: [], historico: { projeto: "sol", repositorios: ["rf-sistemas/solutions-estudio"], tarefa: TSK, completo: true, total: 1 } });
  const roda = async (extras) => { const regs = {}; registrarProximoPasso((n, d, s, fn) => (regs[n] = fn), async () => assert.fail("painel"), { string: () => ({ regex: () => ({}) }) }, { historico, ...extras }); return regs.central_proximo_passo({ tarefa: TSK }); };
  assert.equal((await roda({})).etapa, "conferir-autoria", "sem a porta (como no v16 auditado pelo D3): fica em conferir");
  assert.equal((await roda({ autoria: porta(gh([cm("ent-ag7", S_D1)])) })).etapa, "3-encaminhar-d3");
  assert.equal((await roda({ autoria: porta(gh([cm("x", S_D3), { ...cm("ent-ag7", S_D1) }])) })).etapa, "conflito-de-interesse");
  assert.equal((await roda({ autoria: porta(gh([]), { identidades: undefined }) })).etapa, "autoria-nao-verificada");
  assert.equal((await roda({ autoria: async () => { throw new Error("porta caiu"); } })).etapa, "autoria-nao-verificada");
});
