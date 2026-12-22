// D8 · SOL20-BOTAO-01 · repositórios git LOCAIS do laboratório (bare, em diretório temporário): laboratorio/app-ficticio e laboratorio/pareceres.
// Nada vai ao GitHub. Datas e autores fixos: o mesmo conteúdo sobre o mesmo pai dá o MESMO commit (reexecução não cria commit novo).
import { execFileSync } from "node:child_process";
import { mkdirSync, cpSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
export const TEMPLATE = join(dirname(fileURLToPath(import.meta.url)), "..", "app-ficticio");
const ENV_FIXO = (quem) => ({ ...process.env, GIT_AUTHOR_NAME: quem, GIT_AUTHOR_EMAIL: `${quem}@laboratorio.invalid`, GIT_COMMITTER_NAME: quem,
  GIT_COMMITTER_EMAIL: `${quem}@laboratorio.invalid`, GIT_AUTHOR_DATE: "2026-12-22T03:00:00Z", GIT_COMMITTER_DATE: "2026-12-22T03:00:00Z", GIT_CONFIG_NOSYSTEM: "1", HOME: "/tmp" });
export const git = (cwd, args, quem = "laboratorio") => execFileSync("git", ["-c", "init.defaultBranch=main", "-c", "advice.detachedHead=false", ...args], { cwd, env: ENV_FIXO(quem), stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
export const REPOS = { "laboratorio/app-ficticio": "app-ficticio.git", "laboratorio/pareceres": "pareceres.git" };
/** cria os dois repositórios bare com o main inicial (app fictício no estado ANTES; pareceres vazio) */
export function criarRepositorios(dir) {
  mkdirSync(dir, { recursive: true });
  for (const [nome, pasta] of Object.entries(REPOS)) {
    const bare = join(dir, pasta); if (existsSync(bare)) continue;
    git(dir, ["init", "-q", "--bare", bare]);
    const w = join(dir, "_semente-" + pasta); mkdirSync(w);
    git(w, ["init", "-q"]);
    if (nome === "laboratorio/app-ficticio") cpSync(TEMPLATE, w, { recursive: true });
    else execFileSync("sh", ["-c", "echo '# Pareceres do laboratório SOL20-BOTAO-01 (fictício)' > LEIA-ME.md"], { cwd: w });
    git(w, ["add", "-A"]); git(w, ["commit", "-q", "-m", "estado inicial (fictício)"]); git(w, ["push", "-q", bare, "HEAD:main"]);
  }
  return { dir, bare: (repo) => join(dir, REPOS[repo]), base: git(join(dir, REPOS["laboratorio/app-ficticio"]), ["rev-parse", "main"]) };
}
/** evidência do git para o E-7 do D1: { repo: { ramo: sha da ponta } } lida por ls-remote dos bare */
export function pontas(lab) {
  const out = {};
  for (const repo of Object.keys(REPOS)) {
    out[repo] = {};
    const s = git(lab.dir, ["ls-remote", "--heads", lab.bare(repo)]);
    for (const l of s.split("\n").filter(Boolean)) { const [sha, ref] = l.split("\t"); out[repo][ref.replace("refs/heads/", "")] = sha; }
  }
  return out;
}
/** extrai a árvore de um commit para uma pasta (para renderizar ou comparar) */
export function extrair(lab, repo, commit, destino) {
  mkdirSync(destino, { recursive: true });
  execFileSync("sh", ["-c", `git --git-dir="$1" archive "$2" | tar -x -m -C "$3"`, "sh", lab.bare(repo), commit, destino]);
  return destino;
}
