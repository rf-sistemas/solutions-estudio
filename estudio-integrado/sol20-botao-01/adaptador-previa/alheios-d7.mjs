// D8 · adaptador da prévia do Maestro — a TELA do D7 (@83f6ccd, claude/d7-alteracoes-maestro-dados) SEM CÓPIA no git:
// cada arquivo de alteracoes-maestro/ (e o símbolo marca/simbolo.png que a tela usa) é lido do commit (git show), conferido pelo blob e escrito em .alheios-d7/<commit>/ (fora do git).
// Nada do D7 é alterado; a página de integração do D8 só carrega esses arquivos como estão.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const AQUI = dirname(fileURLToPath(import.meta.url));
export const RAIZ = resolve(AQUI, "../../..");
export const D7 = { dono: "D7 (Alterações do Maestro: tela e contrato ALTERACAO-MAESTRO/1)", commit: process.env.D7_COMMIT || "83f6ccd", ramo: "claude/d7-alteracoes-maestro-dados", pastas: ["alteracoes-maestro", "marca/simbolo.png"] };
export const DESTINO = resolve(AQUI, "../.alheios-d7");
const git = (...a) => execFileSync("git", ["-C", RAIZ, ...a], { maxBuffer: 64 << 20 });
/** a tela da assinatura do Maestro (ordem 22/12 15:03Z): D7 @f1644d3, ramo claude/d7-assinatura-passkey; usa também alteracoes-maestro/ do mesmo commit */
export const D7_ASSINATURA = { dono: "D7 (Assinatura do Maestro por passkey, Galaxy Tab S9)", commit: process.env.D7_ASSINATURA || "f1644d3", ramo: "claude/d7-assinatura-passkey", pastas: ["assinatura-maestro", "alteracoes-maestro", "marca/simbolo.png"] };
export function extrairD7(destino = DESTINO, qual = D7) {
  const base = join(destino, qual.commit);
  if (existsSync(join(base, "PROCEDENCIA.json"))) return base;
  try { git("cat-file", "-e", qual.commit + "^{commit}"); } catch { git("fetch", "-q", "origin", qual.ramo); }
  const completo = git("rev-parse", qual.commit).toString().trim(), proc = [];
  for (const rel of git("ls-tree", "-r", "--name-only", qual.commit, "--", ...qual.pastas).toString().trim().split("\n")) {
    const c = git("show", `${qual.commit}:${rel}`), blob = git("rev-parse", `${qual.commit}:${rel}`).toString().trim();
    if (execFileSync("git", ["-C", RAIZ, "hash-object", "--stdin"], { input: c }).toString().trim() !== blob) throw new Error("conteúdo diferente do commit do D7: " + rel);
    const alvo = join(base, rel); mkdirSync(dirname(alvo), { recursive: true }); writeFileSync(alvo, c);
    proc.push({ dono: qual.dono, commit: completo, arquivo: rel, blob, sha256: createHash("sha256").update(c).digest("hex") });
  }
  writeFileSync(join(base, "PROCEDENCIA.json"), JSON.stringify(proc, null, 1));
  return base;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log("tela do D7 em " + extrairD7() + " e " + extrairD7(DESTINO, D7_ASSINATURA));
