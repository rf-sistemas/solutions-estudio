#!/usr/bin/env node
// "Porta" do laboratório: o gancho pre-receive de cada repositório descartável chama este arquivo.
// Decide cada atualização de ramo pela identidade AUTENTICADA (no laboratório, a porta recebe a identidade em LAB_IDENTIDADE,
// como o GitHub recebe a do App ou da conta; o commit não escolhe quem é). Regras (as mesmas do registro, entrega 4):
//   R1 identidade conhecida e ativa;            R2 papel grava só na classe certa (ESCRITA_POR_PAPEL);
//   R3 só nos ramos da própria identidade;      R4 ramos nunca de dois desenvolvedores (conferido na carga);
//   R5 sem apagar e sem reescrever;             R6 main só pela integração, com aprovação de um revisor que não é autor.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ESCRITA_POR_PAPEL, casaRamo } from "../../registro-agentes/registro-core.mjs";

const ZERO = /^0+$/;
export function carregarLab(arq) {
  const L = JSON.parse(fs.readFileSync(arq, "utf8")), erros = [];
  // R4 na carga: nenhum padrão de ramo pode ser de duas identidades no mesmo repositório
  const vistos = [];
  for (const i of L.identidades) for (const [repo, ps] of Object.entries(i.escrita || {})) for (const p of ps) {
    for (const v of vistos) if (v.repo === repo && v.agente !== i.agente && (casaRamo(v.p, p.replace(/\*+/g, "x")) || casaRamo(p, v.p.replace(/\*+/g, "x")))) erros.push(`R4: ${p} (${i.agente}) e ${v.p} (${v.agente}) em ${repo}`);
    vistos.push({ repo, p, agente: i.agente });
  }
  if (erros.length) throw new Error(erros.join("; "));
  return L;
}
const git = (dir, ...a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8" }).trim();
// outro repositório, de dentro do gancho: sem as variáveis GIT_* do push em curso (senão o git lê o repositório errado)
const SEM_GIT = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")));
const gitOutro = (dir, ...a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8", env: SEM_GIT, stdio: ["ignore", "pipe", "ignore"] }).trim();

/** Decide as atualizações de um push. ctx = { lab, repo, dir, identidade, raiz } → { ok, motivos[] } */
export function decidir(ctx, atualizacoes) {
  const { lab, repo, dir, identidade, raiz } = ctx, motivos = [];
  const cfg = lab.repositorios[repo]; if (!cfg) return { ok: false, motivos: [`repositório ${repo} fora do laboratório`] };
  const integ = identidade === lab.integracao.identidade;
  const eu = lab.identidades.find((i) => i.agente === identidade);
  if (!integ && !eu) return { ok: false, motivos: [`R1: identidade desconhecida (${identidade || "nenhuma"})`] };
  if (eu && !eu.ativa) return { ok: false, motivos: [`R1: identidade ${identidade} inativa`] };
  for (const { antigo, novo, ref } of atualizacoes) {
    const ramo = ref.replace(/^refs\/heads\//, "");
    if (!ref.startsWith("refs/heads/")) { motivos.push(`${ref}: só ramos`); continue; }
    if (ZERO.test(novo)) { motivos.push(`R5: ${ramo}: apagar ramo é proibido`); continue; }
    if (!ZERO.test(antigo) && git(dir, "merge-base", antigo, novo) !== antigo) { motivos.push(`R5: ${ramo}: reescrita (não é avanço)`); continue; }
    const protegido = cfg.protegidos.some((p) => casaRamo(p, ramo));
    if (integ) {
      if (!protegido) { motivos.push(`R6: a integração só grava ramo protegido (${ramo})`); continue; }
      const m = conferirAprovacao({ lab, repo, dir, raiz, antigo, novo }); if (m) motivos.push(`R6: ${ramo}: ${m}`);
      continue;
    }
    if (protegido) { motivos.push(`R6: ${ramo} é protegido: só a integração, com aprovação`); continue; }
    if (!(ESCRITA_POR_PAPEL[eu.papel] || []).includes(cfg.classe)) { motivos.push(`R2: ${eu.papel} não grava em repositório de ${cfg.classe}`); continue; }
    if (!(eu.escrita[repo] || []).some((p) => casaRamo(p, ramo))) motivos.push(`R3: ${ramo} não é ramo de ${identidade}`);
  }
  return { ok: motivos.length === 0, motivos };
}

/** R7 (entrega 5, pessoa × projeto): leitura só dos repositórios listados em "leitura" da identidade ativa.
 *  No laboratório, o servidor chama a porta pelo uploadpack.packObjectsHook (antes de mandar qualquer objeto). */
export function decidirLeitura({ lab, repo, identidade }) {
  if (!lab.repositorios[repo]) return { ok: false, motivos: [`repositório ${repo} fora do laboratório`] };
  if (identidade === lab.integracao.identidade) return { ok: true, motivos: [] };
  const eu = lab.identidades.find((i) => i.agente === identidade);
  if (!eu) return { ok: false, motivos: [`R1: identidade desconhecida (${identidade || "nenhuma"})`] };
  if (!eu.ativa) return { ok: false, motivos: [`R1: identidade ${identidade} inativa`] };
  if (!(eu.leitura || []).includes(repo)) return { ok: false, motivos: [`R7: ${identidade} não é membro do projeto de ${repo} (leitura negada)`] };
  return { ok: true, motivos: [] };
}

// Diário de pushes aceitos (lado do servidor): commit → identidade que o empurrou. É ele, não o autor do commit, que diz quem fez.
export const diario = (raiz) => path.join(raiz, "diario.jsonl");
export function quemEmpurrou(raiz, repo, commit) {
  if (!fs.existsSync(diario(raiz))) return null;
  for (const l of fs.readFileSync(diario(raiz), "utf8").split("\n").filter(Boolean)) { const x = JSON.parse(l); if (x.repo === repo && x.commits.includes(commit)) return x.identidade; }
  return null;
}
/** Aprovação = arquivo aprovacoes/<commit>.json em ramo de revisor no repositório de auditoria, empurrado por um revisor ativo
 *  que não empurrou nenhum commit do trecho integrado (sem autoaprovação). */
function conferirAprovacao({ lab, repo, dir, raiz, antigo, novo }) {
  const trecho = git(dir, "rev-list", ZERO.test(antigo) ? novo : `${antigo}..${novo}`).split("\n").filter(Boolean);
  const autores = new Set(trecho.map((c) => quemEmpurrou(raiz, repo, c)));
  if (autores.has(null)) return "há commit sem registro de quem empurrou";
  const aud = path.join(raiz, "auditoria.git");
  const refs = gitOutro(aud, "for-each-ref", "--format=%(refname:short)", "refs/heads").split("\n").filter(Boolean);
  for (const r of refs) {
    let txt; try { txt = gitOutro(aud, "show", `${r}:aprovacoes/${novo}.json`); } catch { continue; }
    const quem = quemEmpurrou(raiz, "auditoria", gitOutro(aud, "log", "-1", "--format=%H", r, "--", `aprovacoes/${novo}.json`));
    const id = lab.identidades.find((i) => i.agente === quem);
    if (!id || !id.ativa || !lab.integracao.exige_aprovacao_de.includes(id.papel)) continue;
    if (autores.has(quem)) return `autoaprovação: ${quem} empurrou commit do trecho`;
    let a; try { a = JSON.parse(txt); } catch { continue; }
    if (a.commit === novo && a.decisao === "aprovado") return null;
  }
  return `sem aprovação de ${lab.integracao.exige_aprovacao_de.join("/")} para ${novo.slice(0, 12)}`;
}

// modo leitura (R7): argv = --leitura, arquivo do laboratório, depois o comando que o git quer rodar (git pack-objects ...)
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv[2] === "--leitura") {
  const [arq, ...cmd] = process.argv.slice(3);
  const gitDir = process.env.GIT_DIR ? path.resolve(process.env.GIT_DIR) : process.cwd();
  const repo = path.basename(gitDir).replace(/\.git$/, "");
  const r = decidirLeitura({ lab: carregarLab(arq), repo, identidade: process.env.LAB_IDENTIDADE || null });
  if (!r.ok) { for (const m of r.motivos) console.error(`RECUSADO: ${m}`); process.exit(1); }
  const { spawnSync } = await import("node:child_process");
  const x = spawnSync(cmd[0], cmd.slice(1), { stdio: "inherit" }); process.exit(x.status ?? 1);
}
// modo gancho: argv = repo, arquivo do laboratório, raiz; stdin = "<antigo> <novo> <ref>" por linha
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv[2] !== "--leitura") {
  const [repo, arq, raiz, modo] = process.argv.slice(2);
  const linhas = fs.readFileSync(0, "utf8").split("\n").filter(Boolean).map((l) => { const [antigo, novo, ref] = l.split(" "); return { antigo, novo, ref }; });
  const dir = process.cwd(), identidade = process.env.LAB_IDENTIDADE || null;
  if (modo === "pos") { // post-receive: registra no diário o que entrou
    // só commits que entram agora pela primeira vez: quem empurrou primeiro é quem fez (um ramo novo sobre a main não "rouba" a autoria)
    const novos = [...new Set(linhas.flatMap(({ antigo, novo }) => ZERO.test(novo) ? [] : git(dir, "rev-list", ZERO.test(antigo) ? novo : `${antigo}..${novo}`).split("\n").filter(Boolean)))].filter((c) => quemEmpurrou(raiz, repo, c) === null);
    fs.appendFileSync(diario(raiz), JSON.stringify({ repo, identidade, commits: novos }) + "\n");
    process.exit(0);
  }
  const r = decidir({ lab: carregarLab(arq), repo, dir, identidade, raiz }, linhas);
  if (!r.ok) { for (const m of r.motivos) console.error(`RECUSADO: ${m}`); process.exit(1); }
  console.error(`ACEITO: ${identidade}`);
}
