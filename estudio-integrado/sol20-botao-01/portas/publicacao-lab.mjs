// D8 · publicação SIMULADA no laboratório (ordem da Joana de 22/12, 15:03Z, itens 3 e 4). Nada sai da máquina: sem GitHub, sem merge real,
// sem site real. Três passos, cada um idempotente (pode ser repetido depois de uma queda sem fazer duas vezes):
//   1. mergeSimulado: junta o commit AUTORIZADO ao main do repositório bare do laboratório (junção normal, como num PR).
//      modo "squash" cria OUTRO commit com o mesmo conteúdo: serve para provar que a Central do D4 não reconhece (ESTADOS.md, Limites).
//   2. implantarSite: copia a árvore do main para a pasta do "site" do laboratório (o papel do GitHub Pages).
//   3. conferirSite: o conteúdo aprovado (os arquivos que o commit mudou) está, byte a byte, no site?
// "Incorporado ao main" NÃO é decidido aqui: quem comprova é a Central do D4 (POST /maestro/publicacao), lendo o git do laboratório.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { git, extrair } from "./git-lab.mjs";

const sha256 = (b) => createHash("sha256").update(b).digest("hex");
const cru = (lab, repo, args) => { try { return execFileSync("git", ["--git-dir", lab.bare(repo), ...args], { stdio: ["ignore", "pipe", "ignore"] }); } catch { return null; } };
export const noMain = (lab, repo, commit) => cru(lab, repo, ["merge-base", "--is-ancestor", commit, "main"]) !== null;
export const ponta = (lab, repo, ramo = "main") => cru(lab, repo, ["rev-parse", "--verify", "-q", "refs/heads/" + ramo])?.toString().trim() ?? null;
export const pastaSite = (lab, repo) => join(lab.dir, "site", repo.replace(/\W+/g, "_"));

/** junta o commit ao main do laboratório. Já está no main = nada a fazer (idempotente). */
export function mergeSimulado(lab, { repo, commit, modo = "normal" }) {
  if (noMain(lab, repo, commit)) return { feito: false, ja_estava: true, main: ponta(lab, repo), modo };
  const w = mkdtempSync(join(lab.dir, "merge-"));
  try {
    git(w, ["clone", "-q", "-b", "main", lab.bare(repo), "."]);
    if (modo === "squash") { git(w, ["merge", "-q", "--squash", commit], "merge-simulado"); git(w, ["commit", "-q", "-m", `junção (squash) de ${commit.slice(0, 7)} — SIMULADA no laboratório`], "merge-simulado"); }
    else git(w, ["merge", "-q", "--no-ff", "-m", `junção de ${commit.slice(0, 7)} — SIMULADA no laboratório`, commit], "merge-simulado");
    git(w, ["push", "-q", "origin", "HEAD:main"]);
  } finally { rmSync(w, { recursive: true, force: true }); }
  return { feito: true, ja_estava: false, main: ponta(lab, repo), modo };
}

/** "implantação" do site do laboratório: a árvore do main inteira na pasta do site */
export function implantarSite(lab, { repo }) {
  const main = ponta(lab, repo), dir = pastaSite(lab, repo);
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true }); extrair(lab, repo, main, dir);
  return { main, dir };
}

/** o conteúdo aprovado está no site? compara byte a byte cada arquivo que o commit aprovado mudou em relação à base */
export function conferirSite(lab, { repo, commit, base }) {
  const dir = pastaSite(lab, repo); if (!existsSync(dir)) return { ok: false, motivo: "o site do laboratório ainda não foi implantado" };
  const arquivos = (cru(lab, repo, ["diff", "--name-only", base, commit])?.toString().trim() || "").split("\n").filter(Boolean);
  if (!arquivos.length) return { ok: false, motivo: "o commit aprovado não muda nenhum arquivo" };
  const conferidos = [];
  for (const a of arquivos) {
    const esperado = cru(lab, repo, ["show", `${commit}:${a}`]), f = join(dir, a);
    if (!existsSync(f)) return { ok: false, motivo: `${a} não está no site` };
    const visto = readFileSync(f); if (!esperado || !visto.equals(esperado)) return { ok: false, motivo: `${a} no site não é o aprovado` };
    conferidos.push({ arquivo: a, sha256: sha256(visto) });
  }
  return { ok: true, arquivos: conferidos };
}
