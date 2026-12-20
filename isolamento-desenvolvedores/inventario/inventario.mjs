#!/usr/bin/env node
// Inventário do alcance COMPROVADO dos desenvolvedores nos repositórios do Estúdio (DEV102, isolamento, D7).
// Só leitura: lê clones locais (git) e a leitura da API do GitHub guardada em JSON. Não escreve em repositório nenhum.
//   node inventario.mjs --clones <dir com os clones> --github <github-leitura.json> [--saida <arquivo>]
// Atribuição: por prefixo de ramo e por nome de autor (ATRIBUICAO). O nome de autor é DECLARADO pelo próprio commit,
// não é prova de identidade; por isso cada commit também registra a impressão da chave que o assinou.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const REPOS = ["solutions-estudio", "solutions-tests", "maestro-canal", "ia-propria-solutions"];
export const DESENVOLVEDORES = ["D1", "D2", "D3", "D4", "D5", "D6", "D7"];
// regras de atribuição (a primeira que casa vence). Ramos: prefixos glob simples; autores: regex sobre o nome.
export const ATRIBUICAO = {
  ramos: [
    ["D1", ["claude/d1-*", "entrega/ord-*", "ponte-agentes"]],
    ["D3", ["claude/d3-*", "claude/project-thread-*"]],
    ["D5", ["claude/d5-*"]],
    ["D7", ["claude/d7-*"]],
  ],
  autores: [
    ["D1", /^(D1\b|D1 Solutions|Desenvolvedor 1|dev1-|ponte-agentes\[bot\])/],
    ["D2", /^(D2\b|Desenvolvedor[ -]2|IAP D2)/],
    ["D3", /^(D3\b|Desenvolvedor 3)/],
    ["D5", /^D5\b/],
    ["D7", /^D7\b/],
  ],
  conta_comum: /^(Claude|RFLOGISTICA|RF Sistemas|RF_Sistemas)$/, // sessão ou humano na conta RFLOGISTICA: indistinguível
};
export const casa = (padrao, ramo) => padrao.endsWith("*") ? ramo.startsWith(padrao.slice(0, -1)) : ramo === padrao;
export function agenteDoRamo(ramo) { for (const [d, ps] of ATRIBUICAO.ramos) if (ps.some((p) => casa(p, ramo))) return d; return null; }
export function agenteDoAutor(nome) {
  for (const [d, re] of ATRIBUICAO.autores) if (re.test(nome)) return d;
  return ATRIBUICAO.conta_comum.test(nome) ? "conta_comum" : "desconhecido";
}
/** Impressão SHA256 (formato do ssh-keygen) da chave que assinou um commit com assinatura SSH; "pgp" ou null. */
export function impressaoAssinatura(bruto) {
  const m = bruto.match(/^gpgsig (.*(?:\n .*)*)/m); if (!m) return null;
  const sig = m[1].replace(/\n /g, "\n");
  if (!sig.includes("SSH SIGNATURE")) return "pgp";
  const b = Buffer.from(sig.replace(/-----[^-]+-----/g, "").replace(/\s+/g, ""), "base64");
  if (b.subarray(0, 6).toString() !== "SSHSIG") return "invalida";
  const n = b.readUInt32BE(10), pub = b.subarray(14, 14 + n);
  return "SHA256:" + crypto.createHash("sha256").update(pub).digest("base64").replace(/=+$/, "");
}
const git = (dir, ...a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8", maxBuffer: 1 << 28 });

export function inventariarRepo(dir, nome) {
  const padrao = git(dir, "symbolic-ref", "--short", "refs/remotes/origin/HEAD").trim().replace(/^origin\//, "") || "main";
  const ramos = git(dir, "for-each-ref", "--format=%(refname:short)", "refs/remotes/origin").split("\n").filter((r) => r && r !== "origin/HEAD" && r !== "origin").map((r) => r.replace(/^origin\//, ""));
  const cacheAss = new Map();
  const assinatura = (c) => { if (!cacheAss.has(c)) cacheAss.set(c, impressaoAssinatura(git(dir, "cat-file", "commit", c))); return cacheAss.get(c); };
  const lista = (rng) => git(dir, "log", "--format=%H%x09%an%x09%cI", rng).split("\n").filter(Boolean).map((l) => { const [c, an, em] = l.split("\t"); return { c, an, em }; });
  const saida = [];
  for (const r of ramos.sort()) {
    const proprios = r === padrao ? lista(`origin/${r}`).slice(0, 50) : lista(`origin/${padrao}..origin/${r}`);
    const autores = {}, chaves = {};
    for (const x of proprios) { autores[x.an] = (autores[x.an] || 0) + 1; const k = assinatura(x.c) || "sem_assinatura"; chaves[k] = (chaves[k] || 0) + 1; }
    const porAutor = [...new Set(Object.keys(autores).map(agenteDoAutor))].sort();
    saida.push({ ramo: r, cabeca: git(dir, "rev-parse", `origin/${r}`).trim().slice(0, 12), ultimo_commit: proprios[0]?.em || git(dir, "log", "-1", "--format=%cI", `origin/${r}`).trim(),
      commits_proprios: r === padrao ? null : proprios.length, agente_pelo_ramo: agenteDoRamo(r), agentes_pelos_autores: porAutor, autores, chaves });
  }
  // todas as chaves de assinatura do repositório, com os autores que as usaram
  const porChave = {};
  for (const x of lista("--all")) { const k = assinatura(x.c) || "sem_assinatura"; (porChave[k] ||= {})[x.an] = (porChave[k][x.an] || 0) + 1; }
  return { repositorio: `rf-sistemas/${nome}`, ramo_padrao: padrao, ramos: saida, chaves_de_assinatura: porChave };
}

export function inventariar({ clones, github }) {
  const gh = github ? JSON.parse(fs.readFileSync(github, "utf8")) : {};
  const repos = REPOS.map((n) => ({ ...inventariarRepo(path.join(clones, n), n), github: gh.repositorios?.[`rf-sistemas/${n}`] || null }));
  const porDev = Object.fromEntries(DESENVOLVEDORES.map((d) => [d, { ramos_com_escrita: [], autoria_declarada_em: [] }]));
  for (const R of repos) for (const b of R.ramos) {
    if (b.ramo === R.ramo_padrao) continue;
    if (b.agente_pelo_ramo && b.commits_proprios) porDev[b.agente_pelo_ramo].ramos_com_escrita.push(`${R.repositorio}:${b.ramo}`);
    for (const d of b.agentes_pelos_autores) if (porDev[d] && d !== b.agente_pelo_ramo) porDev[d].autoria_declarada_em.push(`${R.repositorio}:${b.ramo}`);
  }
  const efetivo = Object.fromEntries(DESENVOLVEDORES.map((d) => [d, { conta_github: gh.conta?.login || "desconhecida",
    por_repositorio: Object.fromEntries(REPOS.map((n) => [`rf-sistemas/${n}`, gh.repositorios?.[`rf-sistemas/${n}`]?.permissions || "desconhecido"])) }]));
  return { versao: "INVENTARIO-ALCANCE/1", lido_em: gh.lido_em || null, fonte_github: gh.conta ? "API REST (GET) com a credencial da sessão" : "não lida",
    alcance_efetivo: efetivo, alcance_comprovado: porDev, repositorios: repos };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : null; };
  const inv = inventariar({ clones: arg("clones") || "..", github: arg("github") });
  const txt = JSON.stringify(inv, null, 1) + "\n";
  if (arg("saida")) fs.writeFileSync(arg("saida"), txt); else process.stdout.write(txt);
}
