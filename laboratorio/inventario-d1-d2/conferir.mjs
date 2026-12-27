// Confere o INVENTARIO contra o git. Só lê: sem rede, sem banco, não grava nada.
//   git fetch --unshallow origin '+refs/heads/*:refs/remotes/origin/*'   (uma vez; os commits citados estão em ramos)
//   node laboratorio/inventario-d1-d2/conferir.mjs            → afirmações + funções de banco disputadas; saída 0 = tudo confere
import { spawnSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const AQUI = import.meta.dirname, RAIZ = path.resolve(AQUI, "../..");
const git = (...a) => { const r = spawnSync("git", ["-C", RAIZ, ...a], { encoding: "utf8", maxBuffer: 1 << 28 }); return { ok: r.status === 0, s: r.stdout || "" }; };
/** null = confere; senão o motivo. Commit ausente nunca vira "não existe": é falta de prova. */
export function conferir(a, g = git) {
  if (!g("cat-file", "-e", a.commit + "^{commit}").ok) return "commit fora deste clone (buscar todos os ramos)";
  const tem = g("cat-file", "-e", `${a.commit}:${a.arquivo}`).ok;
  if (!a.padrao) return tem === a.deve_existir ? null : a.deve_existir ? "arquivo ausente" : "o arquivo existe";
  if (!tem) return "arquivo ausente";
  const achou = new RegExp(a.padrao).test(g("show", `${a.commit}:${a.arquivo}`).s);
  return achou === a.deve_existir ? null : a.deve_existir ? "trecho não encontrado" : "o trecho existe";
}
export const funcoes = (sql) => new Set([...sql.matchAll(/create\s+or\s+replace\s+function\s+([\w.]+)\s*\(/gi)].map((m) => m[1].toLowerCase()));
/** Funções do banco que o pacote do D2 regrava e que ramo aberto de outro também regrava. A guarda de arquivos não vê isto: os arquivos têm nomes diferentes. */
export function disputadas(d2, ramos) {
  const alvo = funcoes(d2), out = {};
  for (const { ramo, sql } of ramos) for (const f of funcoes(sql)) if (alvo.has(f)) (out[f] ||= []).push(ramo);
  return { total: alvo.size, disputadas: out };
}
function ramosComSql(pacote) {
  const l = [];
  for (const r of git("for-each-ref", "--format=%(refname:short)", "refs/remotes/origin").s.split("\n").filter((x) => x.includes("/") && !/\/(HEAD|main|ponte-agentes)$/.test(x))) {
    if (git("merge-base", "--is-ancestor", pacote, r).ok) continue;
    const b = git("merge-base", "origin/main", r).s.trim(); if (!b) continue;
    const fs_ = git("diff", "--name-only", "--diff-filter=AM", b, r, "--", "*.sql").s.split("\n").filter((f) => f && !/(^|\/)(testes?|base|evidencias)\/|volta|revert/.test(f));
    if (fs_.length) l.push({ ramo: r.replace("origin/", ""), sql: fs_.map((f) => git("show", `${r}:${f}`).s).join("\n") });
  }
  return l;
}
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const A = JSON.parse(fs.readFileSync(path.join(AQUI, "afirmacoes.json"), "utf8")); let ruins = 0;
  for (const a of A) { const m = conferir(a); if (m) ruins++; console.log(`${m ? "FALHOU" : "ok    "} ${a.id} ${a.texto} · ${a.commit.slice(0, 7)}:${a.arquivo}${m ? " → " + m : ""}`); }
  console.log(`afirmações: ${A.length - ruins} conferem, ${ruins} falham\n`);
  const D2 = "87ce8d03056e78bca54d031ad232b3997d28d28e", d = disputadas(git("show", D2 + ":integracao-d2/sql/d2_integracao.sql").s, ramosComSql(D2));
  console.log(`funções do banco que o D2 regrava: ${d.total}; também regravadas em outro ramo: ${Object.keys(d.disputadas).length}`);
  for (const [f, r] of Object.entries(d.disputadas).sort()) console.log(`  ${f}: ${r.length} ramo(s) — ${r.slice(0, 3).join(", ")}${r.length > 3 ? ", …" : ""}`);
  process.exit(ruins ? 1 : 0);
}
