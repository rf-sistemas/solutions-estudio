// D4 · DEV102 (quarta missão) · V-6 — REFERÊNCIA da porta de autoria: a entrega a auditar contém commit do D3?
// Lê o git (clone local do repositório da entrega) entre a base e o commit entregue. Um commit é "do D3" se o autor ou quem fez o
// commit está na lista de identidades do D3, ou se a mensagem traz uma sessão Claude do D3 (Claude-Session) ou um marcador do D3.
// Todos os agentes assinam como "Claude <noreply@anthropic.com>": por isso a sessão é o sinal que separa D1 de D3.
// Falha fechado: commit inexistente, base inválida ou git indisponível → verificado=false (vira decisão do Renato).
import { execFileSync } from "node:child_process";

/** regra ÚNICA de autoria (git local e API do GitHub — autoria-github.mjs): commit do D3 = autor/committer na lista (e-mail, nome ou
 *  login do GitHub), sessão Claude do D3 na mensagem, ou marcador do D3 */
export function classificarCommits(commits, d3 = {}) {
  const emails = (d3.emails || []).map((e) => e.toLowerCase()), nomes = d3.nomes || [], logins = (d3.logins || []).map((l) => l.toLowerCase());
  const sessoes = d3.sessoes || [], marcadores = d3.marcadores || [];
  const doD3 = commits.filter((c) => emails.includes((c.ae || "").toLowerCase()) || emails.includes((c.ce || "").toLowerCase()) || nomes.includes(c.an) || nomes.includes(c.cn)
    || logins.includes((c.al || "").toLowerCase()) || logins.includes((c.cl || "").toLowerCase())
    || sessoes.some((s) => (c.msg || "").includes(s)) || marcadores.some((m) => new RegExp(m, "m").test(c.msg || "")));
  return { verificado: true, d3: doD3.length > 0, commits: doD3.map((c) => c.sha.slice(0, 7)), conferidos: commits.length };
}

export function autoriaDaEntrega({ dir, base, commit, d3 = {} }) {
  const git = (...a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  try {
    git("cat-file", "-e", commit + "^{commit}");
    const faixa = base ? `${base}..${commit}` : commit;
    const bruto = git("log", "--format=%H%x00%an%x00%ae%x00%cn%x00%ce%x00%B%x1e", faixa);
    const commits = bruto.split("\x1e").map((x) => x.replace(/^\n/, "")).filter(Boolean).map((x) => {
      const [sha, an, ae, cn, ce, msg] = x.split("\x00"); return { sha, an, ae, cn, ce, msg: msg || "" };
    });
    return classificarCommits(commits, d3);
  } catch (e) {
    return { verificado: false, d3: null, motivo: "não foi possível ler a entrega no git: " + String(e.stderr || e.message).split("\n")[0].slice(0, 160) };
  }
}
