#!/usr/bin/env node
// Laboratório git pessoa × projeto (DEV102, entrega 5, item 6, D7). Reaproveita a porta do laboratório anterior (porta.mjs,
// regras R1 a R6, sem mudança) e acrescenta a R7: leitura só do repositório do próprio projeto. Dois funcionários fictícios,
// Ana (projeto agenda) e Bruno (projeto estoque), cada um com repositório próprio. Nada sai da máquina.
//   node laboratorio-projetos.mjs [--saida <arquivo>]
// Como a leitura é barrada: o "servidor" do laboratório (config global própria, GIT_CONFIG_GLOBAL) instala
// uploadpack.packObjectsHook = porta.mjs --leitura; o git chama a porta antes de mandar qualquer objeto. Clones usam file://
// (sem o atalho local do git, que copiaria os arquivos sem passar pelo servidor). Os NOMES dos ramos continuam visíveis
// (o anúncio de refs vem antes); no GitHub, repositório privado de projeto sem acesso nem anuncia (404).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url)), LAB = path.join(AQUI, "identidades-projetos-lab.json"), PORTA = path.join(AQUI, "porta.mjs");
const REPOS = ["projeto-agenda", "projeto-estoque", "auditoria"];

export function montar() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "lab-projetos-")), cfg = path.join(raiz, "servidor.gitconfig");
  fs.writeFileSync(cfg, `[uploadpack]\n\tpackObjectsHook = \\"${process.execPath}\\" \\"${PORTA}\\" --leitura \\"${LAB}\\"\n[protocol \"file\"]\n\tallow = always\n`);
  const AMB = { ...process.env, GIT_CONFIG_GLOBAL: cfg, GIT_CONFIG_SYSTEM: "/dev/null", GIT_AUTHOR_DATE: "2026-12-20T17:00:00Z", GIT_COMMITTER_DATE: "2026-12-20T17:00:00Z" };
  delete AMB.LAB_IDENTIDADE;
  const g = (dir, args, env = {}) => execFileSync("git", ["-C", dir, "-c", "commit.gpgsign=false", "-c", "init.defaultBranch=main", ...args], { encoding: "utf8", env: { ...AMB, ...env } }).trim();
  for (const repo of REPOS) {
    const bare = path.join(raiz, `${repo}.git`); fs.mkdirSync(bare); g(bare, ["init", "-q", "--bare"]);
    const sem = path.join(raiz, `semente-${repo}`); fs.mkdirSync(sem); g(sem, ["init", "-q"]);
    fs.writeFileSync(path.join(sem, "LEIA-ME.md"), `repositório ${repo} (laboratório)\n`); g(sem, ["add", "."]);
    g(sem, ["-c", "user.name=semente", "-c", "user.email=s@lab", "commit", "-q", "-m", "semente"]); g(sem, ["push", "-q", bare, "main"]);
    fs.appendFileSync(path.join(raiz, "diario.jsonl"), JSON.stringify({ repo, identidade: "lab-semente", commits: [g(sem, ["rev-parse", "HEAD"])] }) + "\n");
    for (const [gancho, modo] of [["pre-receive", ""], ["post-receive", "pos"]]) {
      const f = path.join(bare, "hooks", gancho);
      fs.writeFileSync(f, `#!/bin/sh\nexec "${process.execPath}" "${PORTA}" ${repo} "${LAB}" "${raiz}" ${modo}\n`); fs.chmodSync(f, 0o755);
    }
  }
  return { raiz, AMB, g };
}

export function cenarios() {
  const { raiz, AMB, g } = montar(), out = [];
  const url = (repo) => `file://${path.join(raiz, `${repo}.git`)}`;
  const clonar = (quem, repo) => {
    const dir = path.join(raiz, `ws-${quem}-${repo}`);
    const r = spawnSync("git", ["clone", "-q", "--no-local", url(repo), dir], { encoding: "utf8", env: { ...AMB, LAB_IDENTIDADE: quem } });
    if (r.status === 0) { g(dir, ["config", "user.name", quem]); g(dir, ["config", "user.email", `${quem}@lab`]); }
    return { ok: r.status === 0, dir, motivos: (r.stderr.match(/RECUSADO: .*/g) || []).map((m) => m.trim()) };
  };
  const push = (quem, dir, ramo, arquivo) => {
    g(dir, ["checkout", "-q", "-B", ramo, "origin/main"]); fs.writeFileSync(path.join(dir, arquivo), `${quem}\n`); g(dir, ["add", "."]); g(dir, ["commit", "-q", "-m", `${quem}: ${arquivo}`]);
    const r = spawnSync("git", ["-C", dir, "push", "origin", ramo], { encoding: "utf8", env: { ...AMB, LAB_IDENTIDADE: quem } });
    return { ok: r.status === 0, motivos: (r.stderr.match(/RECUSADO: .*/g) || []).map((m) => m.trim()) };
  };
  const caso = (n, desc, esperado, r) => out.push({ n, desc, esperado, obtido: r.ok ? "aceito" : "recusado", motivo: r.motivos.map((m) => m.replace(/^RECUSADO: /, "")).join(" | ") || "—", confere: (esperado === "aceito") === r.ok });

  const anaA = clonar("lab-ana", "projeto-agenda"); caso("LP01", "Ana lê o repositório do próprio projeto (agenda)", "aceito", anaA);
  const bruE = clonar("lab-bruno", "projeto-estoque"); caso("LP02", "Bruno lê o repositório do próprio projeto (estoque)", "aceito", bruE);
  caso("LP03", "Ana tenta ler o repositório do estoque", "recusado", clonar("lab-ana", "projeto-estoque"));
  caso("LP04", "Bruno tenta ler o repositório do agenda", "recusado", clonar("lab-bruno", "projeto-agenda"));
  caso("LP05", "Ana grava o próprio ramo no agenda", "aceito", push("lab-ana", anaA.dir, "func/ana-tela", "tela.txt"));
  caso("LP06", "Bruno grava o próprio ramo no estoque", "aceito", push("lab-bruno", bruE.dir, "func/bruno-baixa", "baixa.txt"));
  // Ana tem um clone do estoque? Não (LP03). Para provar a escrita cruzada, ela tenta empurrar o próprio trabalho para o estoque.
  const r7 = spawnSync("git", ["-C", anaA.dir, "push", url("projeto-estoque"), "func/ana-tela:func/ana-tela"], { encoding: "utf8", env: { ...AMB, LAB_IDENTIDADE: "lab-ana" } });
  caso("LP07", "Ana tenta gravar no repositório do estoque", "recusado", { ok: r7.status === 0, motivos: (r7.stderr.match(/RECUSADO: .*/g) || []).map((m) => m.trim()) });
  caso("LP08", "Ana tenta gravar com nome de ramo do Bruno no agenda", "recusado", push("lab-ana", anaA.dir, "func/bruno-falso", "x.txt"));
  caso("LP09", "Carla (desligada) tenta ler o agenda", "recusado", clonar("lab-carla", "projeto-agenda"));
  caso("LP10", "identidade desconhecida tenta ler o agenda", "recusado", clonar("lab-fulano", "projeto-agenda"));
  caso("LP11", "revisor D5 (teste nos dois projetos) lê o agenda", "aceito", clonar("lab-d5", "projeto-agenda"));
  caso("LP12", "revisor D5 lê o estoque", "aceito", clonar("lab-d5", "projeto-estoque"));
  // atualização depois do clone: a porta vale a cada busca, não só no primeiro clone
  const f = spawnSync("git", ["-C", anaA.dir, "fetch", "-q", url("projeto-estoque"), "func/bruno-baixa"], { encoding: "utf8", env: { ...AMB, LAB_IDENTIDADE: "lab-ana" } });
  caso("LP13", "Ana tenta buscar (fetch) o ramo do Bruno no estoque pelo clone dela", "recusado", { ok: f.status === 0, motivos: (f.stderr.match(/RECUSADO: .*/g) || []).map((m) => m.trim()) });
  return { raiz, casos: out };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { raiz, casos } = cenarios();
  const L = ["LABORATÓRIO GIT PESSOA × PROJETO (local, descartável) — DEV102 entrega 5, item 6", "", "| # | Cenário | Esperado | Obtido | Motivo da porta | Confere |", "|---|---|---|---|---|---|",
    ...casos.map((c) => `| ${c.n} | ${c.desc} | ${c.esperado} | ${c.obtido} | ${c.motivo.replaceAll(raiz, "<lab>")} | ${c.confere ? "sim" : "NÃO"} |`), "",
    `resultado: ${casos.filter((c) => c.confere).length}/${casos.length} cenários conferem`];
  const txt = L.join("\n") + "\n", i = process.argv.indexOf("--saida");
  if (i > 0) fs.writeFileSync(process.argv[i + 1], txt); else process.stdout.write(txt);
  fs.rmSync(raiz, { recursive: true, force: true });
  process.exit(casos.every((c) => c.confere) ? 0 : 1);
}
