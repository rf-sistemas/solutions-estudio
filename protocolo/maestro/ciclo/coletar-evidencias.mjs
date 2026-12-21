// Coleta a evidência real do git para a conciliação (D1, 21/12/2026). Só leitura no GitHub: ls-remote e fetch de objetos para uma
// pasta temporária própria (nunca empurra nada). Uso: node coletar-evidencias.mjs <painel ou leitura-hml.json> <escopo.json> <saida.json>
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import crypto from "node:crypto"; import { execFileSync } from "node:child_process";
const [ENT, ESC, SAI] = process.argv.slice(2);
const L = JSON.parse(fs.readFileSync(ENT, "utf8")), painel = L.rpc ? L.rpc["pts_central:painel{dias:14}"] : L;
const escopo = JSON.parse(fs.readFileSync(ESC, "utf8"));
const git = (dir, ...a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const citados = new Set(), shas = new Set();
for (const o of painel.ordens) if (o.tipo === "executar" && o.estado === "concluida") for (const a of o.atividade || []) if (a.fase === "conclusao") {
  const r = (a.detalhe || "").match(/\bramo\s+((?:entrega|claude)\/[\w./-]*[\w-])/i), c = (a.detalhe || "").match(/\bcommit\s+([0-9a-f]{7,40})\b/i);
  if (r) citados.add(r[1]); if (c) shas.add(c[1].toLowerCase());
}
const lido_em = new Date().toISOString(), ramos = {}, commits = {};
const D3 = /desenvolvedor-?3|\bd3\b|auditor/i;
for (const repo of Object.keys(escopo.repositorios)) {
  let ls; try { ls = execFileSync("git", ["ls-remote", `https://github.com/${repo}`, "refs/heads/*"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); } catch { ramos[repo] = {}; continue; }
  ramos[repo] = {};
  for (const l of ls.split("\n").filter(Boolean)) { const [sha, ref] = l.split("\t"); const r = ref.replace("refs/heads/", ""); if (citados.has(r)) ramos[repo][r] = sha; }
  if (!Object.keys(ramos[repo]).length) continue;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "concil-")); git(dir, "init", "-q");
  const refs = Object.keys(ramos[repo]).map((r) => `+refs/heads/${r}:refs/c/${r}`);
  git(dir, "fetch", "-q", "--filter=blob:none", `https://github.com/${repo}`, ...refs);
  for (const s of shas) {
    let full; try { full = git(dir, "rev-parse", "--verify", "-q", s + "^{commit}"); } catch { continue; }
    const [an, ae] = git(dir, "log", "-1", "--format=%an%x09%ae", full).split("\t");
    const contido_em = Object.keys(ramos[repo]).filter((r) => { try { git(dir, "merge-base", "--is-ancestor", full, `refs/c/${r}`); return true; } catch { return false; } });
    commits[full] = { repo, existe: true, autor: `${an} <${ae}>`, d3: D3.test(an + " " + ae), contido_em };
  }
  fs.rmSync(dir, { recursive: true, force: true });
}
const corpo = { versao: "MAESTRO-EVIDENCIA-GIT/1", lido_em, repositorios: Object.keys(escopo.repositorios), ramos, commits };
const txt = JSON.stringify(corpo, null, 1); corpo.sha256 = crypto.createHash("sha256").update(txt).digest("hex");
fs.writeFileSync(SAI, JSON.stringify(corpo, null, 1)); console.log(SAI, corpo.sha256, Object.keys(commits).length, "commits");
