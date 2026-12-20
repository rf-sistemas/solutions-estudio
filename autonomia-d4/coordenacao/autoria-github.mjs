// D4 · DEV102 correções finais v16 · item 9 / V-6 — porta de AUTORIA para a Edge (sem clone git): API REST do GitHub.
// Parecer D3 db9a5df: no v16 o MCP sempre devolvia "conferir-autoria" porque autoria.mjs precisa de clone local. Esta porta faz a mesma
// conferência pela API (GET /repos/{dono}/{repo}/compare/{base}...{commit}, paginado) e classifica com a MESMA regra de autoria.mjs.
// Falha FECHADA (verificado=false → decisão do Renato) em: repositório fora da lista, identidades do D3 não confirmadas pelo Renato,
// commit que não é sha de 40, base ausente, HTTP ≠ 200, rede, resposta truncada, commit final diferente do entregue, mais que o limite,
// e base que não é ancestral do commit (status "behind"/"identical" com commits faltando).
// Nada aqui cria credencial: o token (leitura, só contents:read nos repositórios da lista) é decisão/provisão do Renato; sem token → falha fechada.
// deno-lint-ignore-file no-explicit-any
import { classificarCommits } from "./autoria.mjs";

export const API_GITHUB = "https://api.github.com";
export const LIMITE_COMMITS = 1000, POR_PAGINA = 100;

const SHA40 = /^[0-9a-f]{40}$/;
const falha = (motivo) => ({ verificado: false, d3: null, motivo });

/** identidades = { emails, nomes, logins, sessoes, marcadores, confirmadas_por } — só vale se confirmadas_por === "renato.couto" */
export function portaAutoriaGitHub({ fetch: f = globalThis.fetch, token, repos = [], base = "main", identidades, limite = LIMITE_COMMITS } = {}) {
  return async (entrega) => {
    try {
      if (!identidades || identidades.confirmadas_por !== "renato.couto") return falha("identidades do D3 não confirmadas pelo Renato (V-6, sugestão b do D3)");
      if (!token) return falha("sem token de leitura do GitHub para a porta de autoria");
      const repo = entrega?.repo, commit = entrega?.commit, b = entrega?.base ?? base;
      if (!repos.includes(repo)) return falha(`repositório ${repo ?? "?"} fora da lista autorizada da porta de autoria`);
      if (!SHA40.test(commit ?? "")) return falha("commit da entrega não é sha de 40 caracteres");
      if (!b) return falha("sem base para comparar");
      const commits = [];
      let total = null, status = null;
      for (let pagina = 1; ; pagina++) {
        const url = `${API_GITHUB}/repos/${repo}/compare/${encodeURIComponent(b)}...${commit}?per_page=${POR_PAGINA}&page=${pagina}`;
        const r = await f(url, { headers: { accept: "application/vnd.github+json", authorization: `Bearer ${token}`, "x-github-api-version": "2022-11-28" } });
        if (!r || r.status !== 200) return falha(`GitHub respondeu ${r?.status ?? "sem resposta"} em compare`);
        const j = await r.json();
        if (total === null) { total = j.total_commits; status = j.status; }
        if (!Number.isInteger(total)) return falha("resposta do compare sem total_commits");
        if (total > limite) return falha(`entrega com ${total} commits além da base (limite ${limite}): conferência manual`);
        const lote = Array.isArray(j.commits) ? j.commits : [];
        commits.push(...lote);
        if (commits.length >= total || lote.length === 0) break;
      }
      if (commits.length !== total) return falha(`compare truncado: ${commits.length} de ${total} commits`);
      if (!["ahead", "diverged"].includes(status) && total > 0) return falha(`base e commit em situação ${status}`);
      if (total > 0 && commits[commits.length - 1]?.sha !== commit) return falha("o último commit do compare não é o commit entregue");
      if (total === 0 && status !== "identical") return falha(`nenhum commit e situação ${status}`);
      const norm = commits.map((c) => ({ sha: c.sha, an: c.commit?.author?.name ?? "", ae: c.commit?.author?.email ?? "", cn: c.commit?.committer?.name ?? "",
        ce: c.commit?.committer?.email ?? "", msg: c.commit?.message ?? "", al: c.author?.login ?? "", cl: c.committer?.login ?? "" }));
      return { ...classificarCommits(norm, identidades), fonte: "github-api", base: b };
    } catch (e) {
      return falha("falha ao consultar o GitHub: " + String(e?.message ?? e).slice(0, 160));
    }
  };
}
