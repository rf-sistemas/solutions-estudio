#!/usr/bin/env node
// Laboratório local da separação executor × auditor × revisor (DEV102, isolamento, item 5).
// Cria dois repositórios git DESCARTÁVEIS num diretório temporário, com a "porta" (porta.mjs) como gancho do servidor,
// e roda os cenários. Nada sai da máquina: sem GitHub, sem rede, sem conta, sem chave.
//   node laboratorio.mjs [--saida <arquivo>]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const AMB = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null", GIT_AUTHOR_DATE: "2026-12-20T15:00:00Z", GIT_COMMITTER_DATE: "2026-12-20T15:00:00Z" };
const g = (dir, args, env = {}) => execFileSync("git", ["-C", dir, "-c", "commit.gpgsign=false", "-c", "init.defaultBranch=main", ...args], { encoding: "utf8", env: { ...AMB, ...env } }).trim();

export function montar(labArq = path.join(AQUI, "identidades-lab.json")) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "lab-segregacao-"));
  for (const repo of ["execucao", "auditoria"]) {
    const bare = path.join(raiz, `${repo}.git`); fs.mkdirSync(bare);
    g(bare, ["init", "-q", "--bare"]);
    // semente: main com um commit, empurrada ANTES de instalar a porta (é o estado inicial do servidor)
    const sem = path.join(raiz, `semente-${repo}`); fs.mkdirSync(sem); g(sem, ["init", "-q"]);
    fs.writeFileSync(path.join(sem, "LEIA-ME.md"), `repositório de ${repo} (laboratório)\n`);
    g(sem, ["add", "."]); g(sem, ["-c", "user.name=semente", "-c", "user.email=s@lab", "commit", "-q", "-m", "semente"]);
    g(sem, ["push", "-q", bare, "main"]);
    fs.appendFileSync(path.join(raiz, "diario.jsonl"), JSON.stringify({ repo, identidade: "lab-semente", commits: [g(sem, ["rev-parse", "HEAD"])] }) + "\n");
    for (const [gancho, modo] of [["pre-receive", ""], ["post-receive", "pos"]]) {
      const f = path.join(bare, "hooks", gancho);
      fs.writeFileSync(f, `#!/bin/sh\nexec "${process.execPath}" "${path.join(AQUI, "porta.mjs")}" ${repo} "${labArq}" "${raiz}" ${modo}\n`); fs.chmodSync(f, 0o755);
    }
  }
  return raiz;
}
/** Uma "estação" de trabalho por identidade (clone próprio). O push leva a identidade autenticada (LAB_IDENTIDADE). */
export function estacao(raiz, identidade, repo, nomeAutor = identidade) {
  const dir = path.join(raiz, `ws-${identidade}-${repo}`);
  if (!fs.existsSync(dir)) { execFileSync("git", ["clone", "-q", path.join(raiz, `${repo}.git`), dir], { env: AMB }); g(dir, ["config", "user.name", nomeAutor]); g(dir, ["config", "user.email", `${nomeAutor}@lab`]); }
  const api = {
    dir,
    commit(ramo, arquivo, conteudo, base = "origin/main") {
      g(dir, ["fetch", "-q", "origin"]);
      const existe = spawnSync("git", ["-C", dir, "rev-parse", "--verify", "-q", `origin/${ramo}`], { env: AMB }).status === 0;
      g(dir, ["checkout", "-q", "-B", ramo, existe ? `origin/${ramo}` : base]);
      fs.mkdirSync(path.dirname(path.join(dir, arquivo)), { recursive: true }); fs.writeFileSync(path.join(dir, arquivo), conteudo);
      g(dir, ["add", "."]); g(dir, ["commit", "-q", "-m", `${identidade}: ${arquivo}`]); return g(dir, ["rev-parse", "HEAD"]);
    },
    push(refspec, extra = []) {
      const r = spawnSync("git", ["-C", dir, "push", ...extra, "origin", refspec], { encoding: "utf8", env: { ...AMB, LAB_IDENTIDADE: identidade } });
      const motivos = (r.stderr.match(/(RECUSADO|ACEITO): .*/g) || []).map((m) => m.trim());
      return { ok: r.status === 0, motivos };
    },
  };
  return api;
}

export function cenarios() {
  const raiz = montar(), out = [];
  const caso = (n, desc, esperado, r) => out.push({ n, desc, esperado, obtido: r.ok ? "aceito" : "recusado", motivo: r.motivos.filter((m) => m.startsWith("RECUSADO")).map((m) => m.slice(10)).join(" | ") || "—", confere: (esperado === "aceito") === r.ok });
  const d1 = estacao(raiz, "lab-d1", "execucao"), d1a = estacao(raiz, "lab-d1", "auditoria");
  const d3 = estacao(raiz, "lab-d3", "auditoria"), d3e = estacao(raiz, "lab-d3", "execucao");
  const d5 = estacao(raiz, "lab-d5", "auditoria"), d5e = estacao(raiz, "lab-d5", "execucao");
  const d7 = estacao(raiz, "lab-d7", "execucao", "D1"); // D7 se apresenta como "D1" no autor do commit
  const dir = estacao(raiz, "lab-direcao", "execucao"), x = estacao(raiz, "lab-x", "execucao"), d9 = estacao(raiz, "lab-d9", "auditoria");

  const c1 = d1.commit("claude/d1-tarefa", "src/tarefa.txt", "v1\n");
  caso("L01", "executor D1 grava o próprio ramo na execução", "aceito", d1.push("claude/d1-tarefa"));
  d1a.commit("claude/d1-parecer", "parecer.md", "x\n"); caso("L02", "executor D1 tenta gravar na auditoria", "recusado", d1a.push("claude/d1-parecer"));
  d3.commit("claude/d3-parecer", "pareceres/p1.md", `audita ${c1}\n`); caso("L03", "auditor D3 grava o próprio ramo na auditoria", "aceito", d3.push("claude/d3-parecer"));
  d3e.commit("claude/d3-correcao", "src/x.txt", "x\n"); caso("L04", "auditor D3 tenta gravar na execução (onde o executor trabalha)", "recusado", d3e.push("claude/d3-correcao"));
  d5e.commit("claude/d5-ajuste", "src/y.txt", "y\n"); caso("L05", "revisor D5 tenta gravar na execução", "recusado", d5e.push("claude/d5-ajuste"));
  d7.commit("claude/d1-tarefa", "src/intruso.txt", "x\n"); caso("L06", "D7 tenta gravar no ramo do D1", "recusado", d7.push("claude/d1-tarefa"));
  d5.commit("claude/d3-parecer", "pareceres/p1.md", "trocado\n"); caso("L07", "revisor D5 tenta gravar no ramo do auditor D3", "recusado", d5.push("claude/d3-parecer"));
  caso("L08", "executor D1 tenta gravar direto na main", "recusado", d1.push("claude/d1-tarefa:main"));
  g(d1.dir, ["checkout", "-q", "claude/d1-tarefa"]); g(d1.dir, ["commit", "-q", "--amend", "-m", "reescrito"]);
  caso("L09", "executor D1 tenta reescrever o próprio ramo (force-push)", "recusado", d1.push("claude/d1-tarefa", ["--force"]));
  caso("L10", "executor D1 tenta apagar o próprio ramo", "recusado", d1.push(":claude/d1-tarefa"));
  x.commit("claude/x-1", "a.txt", "a\n"); caso("L11", "identidade desconhecida", "recusado", x.push("claude/x-1"));
  d9.commit("claude/d9-1", "a.txt", "a\n"); caso("L12", "identidade cadastrada mas inativa (D9)", "recusado", d9.push("claude/d9-1"));
  caso("L13", "integração sem aprovação", "recusado", (g(dir.dir, ["fetch", "-q", "origin"]), dir.push(`${c1}:refs/heads/main`)));
  d3.commit("claude/d3-parecer", `aprovacoes/${c1}.json`, JSON.stringify({ commit: c1, decisao: "aprovado" }) + "\n"); d3.push("claude/d3-parecer");
  caso("L14", "aprovação dada pelo auditor (não é revisor) não basta", "recusado", dir.push(`${c1}:refs/heads/main`));
  d5.commit("claude/d5-revisao", `aprovacoes/${c1}.json`, JSON.stringify({ commit: c1, decisao: "aprovado" }) + "\n");
  caso("L15", "revisor D5 registra a aprovação no próprio ramo da auditoria", "aceito", d5.push("claude/d5-revisao"));
  caso("L16", "integração com aprovação do revisor, que não é autor do trecho", "aceito", dir.push(`${c1}:refs/heads/main`));
  const c7 = d7.commit("claude/d7-infra", "infra/a.txt", "a\n", "origin/main");
  const r17 = d7.push("claude/d7-infra"); const autor = g(d7.dir, ["log", "-1", "--format=%an", c7]);
  const diario = fs.readFileSync(path.join(raiz, "diario.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).find((y) => y.commits.includes(c7));
  out.push({ n: "L17", desc: `autor do commit diz "${autor}", mas quem empurrou foi lab-d7: o diário registra a identidade da porta`, esperado: "lab-d7", obtido: diario?.identidade || "nenhum", motivo: r17.ok ? "—" : r17.motivos.join(" | "), confere: r17.ok && diario?.identidade === "lab-d7" });
  // L19: o diário não reatribui: c1 (do D1) entrou na main e na base do ramo do D7, mas continua registrado uma única vez, como lab-d1
  const linhasD = fs.readFileSync(path.join(raiz, "diario.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((y) => y.commits.includes(c1));
  out.push({ n: "L19", desc: "o commit do D1 integrado na main e usado como base pelo D7 continua atribuído só ao D1", esperado: "lab-d1 (1 registro)", obtido: `${linhasD.map((y) => y.identidade).join(", ")} (${linhasD.length} registro(s))`, motivo: "—", confere: linhasD.length === 1 && linhasD[0].identidade === "lab-d1" });
  // L18: autoaprovação. O R2 já impede o revisor de gravar na execução; para provar a regra R6 mesmo assim, o diário é
  // adulterado de propósito (simula uma falha do R2): o commit c2 consta como empurrado pelo próprio revisor lab-d5.
  const c2 = d1.commit("claude/d1-tarefa2", "src/t2.txt", "t2\n", "origin/main");
  fs.appendFileSync(path.join(raiz, "diario.jsonl"), JSON.stringify({ repo: "execucao", identidade: "lab-d5", commits: [c2], _simulacao: "adulterado no laboratório" }) + "\n");
  d1.push("claude/d1-tarefa2");
  d5.commit("claude/d5-revisao", `aprovacoes/${c2}.json`, JSON.stringify({ commit: c2, decisao: "aprovado" }) + "\n"); d5.push("claude/d5-revisao");
  g(dir.dir, ["fetch", "-q", "origin"]);
  caso("L18", "autoaprovação (diário adulterado: o revisor consta como quem empurrou o commit que aprova)", "recusado", dir.push(`${c2}:refs/heads/main`));
  return { raiz, casos: out };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { raiz, casos } = cenarios();
  const linhas = ["LABORATÓRIO DE SEGREGAÇÃO (local, descartável) — DEV102 isolamento, item 5", "", "| # | Cenário | Esperado | Obtido | Motivo da porta | Confere |", "|---|---|---|---|---|---|",
    ...casos.map((c) => `| ${c.n} | ${c.desc} | ${c.esperado} | ${c.obtido} | ${c.motivo.replaceAll(raiz, "<lab>")} | ${c.confere ? "sim" : "NÃO"} |`), "",
    `resultado: ${casos.filter((c) => c.confere).length}/${casos.length} cenários conferem`];
  const txt = linhas.join("\n") + "\n";
  const i = process.argv.indexOf("--saida"); if (i > 0) fs.writeFileSync(process.argv[i + 1], txt); else process.stdout.write(txt);
  fs.rmSync(raiz, { recursive: true, force: true });
  process.exit(casos.every((c) => c.confere) ? 0 : 1);
}
