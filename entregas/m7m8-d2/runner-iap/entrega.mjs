// RUNNER-IAP/1 — testes da ENTREGA do D2 no runner do GitHub Actions do repositório rf-sistemas/ia-propria-solutions.
// Proposta do D1 (spec IAP 3765669, A2.5). Este arquivo vai para o MAIN da IAP em runner/entrega.mjs; o workflow roda o do main,
// nunca o do ramo entregue (o ramo é DADO: só o código e os testes dele rodam, e sem nenhum segredo no job).
// Regras:
//  R1 ordem ORD-AAAAMMDD-XXXXXXXX e commit de 40 hex; o checkout da entrega tem de ser EXATAMENTE esse commit.
//  R2 o commit tem de estar no ramo entrega/<ordem em minúsculas> (M8): commit fora do ramo da ordem é recusado.
//  R3 comandos FIXOS aqui (não os scripts do package.json da entrega: "test": "exit 0" não engana o runner).
//  R4 suíte vazia é reprovação (falso sucesso); qualquer falha, erro de instalação ou de deno check reprova.
//  R6 (RN-3) prazos internos: instalar 4 min + testes 7 min + deno 1 min = 12 min < 15 min do job → o resultado-runner.json sempre sai.
//  R5 a saída e o JUnit têm SHA-256 no resultado-runner.json, com a árvore do commit — o D2 cita na entrega (M9) e o D3 confere.
// Uso: node runner/entrega.mjs <ORD-…> <commit> <pasta da entrega> <pasta de saída>
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import { spawnSync } from "node:child_process";
export const VERSAO = "RUNNER-IAP/1";
export const SUITES = ["testes/*.test.mjs", "testes/maestro/*.test.mjs", "estacao/testes/*.test.mjs"];
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const [ordem, commit, dirArg, saidaArg] = process.argv.slice(2);
const sair = (motivo, extra = {}) => { const r = { versao: VERSAO, ordem: ordem ?? null, commit: commit ?? null, aprovado: false, motivo, ...extra };
  if (saidaArg) { fs.mkdirSync(saidaArg, { recursive: true }); fs.writeFileSync(path.join(saidaArg, "resultado-runner.json"), JSON.stringify(r, null, 1) + "\n"); }
  console.log(JSON.stringify(r)); process.exit(1); };
if (!/^ORD-\d{8}-[0-9A-Z]{8}$/.test(ordem || "")) sair("R1: ordem fora do formato");
if (!/^[0-9a-f]{40}$/.test(commit || "")) sair("R1: commit fora do formato");
if (!dirArg || !saidaArg) sair("uso: entrega.mjs <ordem> <commit> <pasta da entrega> <pasta de saída>");
const dir = path.resolve(dirArg), saida = path.resolve(saidaArg); fs.mkdirSync(saida, { recursive: true });
const git = (...a) => spawnSync("git", ["-C", dir, ...a], { encoding: "utf8" });
if (git("rev-parse", "HEAD").stdout.trim() !== commit) sair("R1: o checkout não é o commit pedido");
const ramo = "entrega/" + ordem.toLowerCase();
if (git("merge-base", "--is-ancestor", commit, "refs/remotes/origin/" + ramo).status !== 0) sair("R2: o commit não está no ramo " + ramo);
const arvore = git("rev-parse", "HEAD^{tree}").stdout.trim();
const env = { PATH: process.env.PATH, HOME: fs.mkdtempSync(path.join(saida, "home-")), CI: "true", NO_COLOR: "1", npm_config_cache: path.join(saida, "npm-cache") };
const log = []; const passo = (nome, cmd, args, opt = {}) => {
  const r = spawnSync(cmd, args, { cwd: dir, env, encoding: "utf8", timeout: opt.timeout ?? 600_000, maxBuffer: 64 << 20 });
  log.push(`$ ${[cmd, ...args].join(" ")}`, (r.stdout || "") + (r.stderr || ""), `(saída ${r.status ?? "tempo esgotado"})`);
  return { nome, saida: r.status ?? -1 };
};
const passos = [];
const temLock = fs.existsSync(path.join(dir, "package-lock.json"));
if (!temLock) sair("R4: entrega sem package-lock.json (dependências não travadas)");
passos.push(passo("instalar", "npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], { timeout: 240_000 }));
const arquivos = SUITES.flatMap((g) => { const [pasta, padrao] = [path.dirname(g), path.basename(g).replace("*", "")];
  const p = path.join(dir, pasta); return fs.existsSync(p) ? fs.readdirSync(p).filter((f) => f.endsWith(padrao)).sort().map((f) => path.join(pasta, f)) : []; });
const junit = path.join(saida, "junit.xml");
if (passos[0].saida === 0) passos.push(passo("testes", process.execPath, ["--test", "--test-concurrency=1", "--test-reporter=spec", "--test-reporter-destination=stdout",
  "--test-reporter=junit", "--test-reporter-destination=" + junit, ...arquivos], { timeout: 420_000 }));
const deno = path.join(dir, "node_modules/.bin/deno"), funcoes = fs.existsSync(path.join(dir, "supabase/functions"))
  ? fs.readdirSync(path.join(dir, "supabase/functions")).filter((f) => !f.startsWith("_") && fs.existsSync(path.join(dir, "supabase/functions", f, "index.ts"))).map((f) => `supabase/functions/${f}/index.ts`) : [];
if (passos[0].saida === 0 && funcoes.length && fs.existsSync(deno)) passos.push(passo("deno check", deno, ["check", "--no-lock", ...funcoes], { timeout: 60_000 }));
const xml = fs.existsSync(junit) ? fs.readFileSync(junit, "utf8") : "";
const conta = (re) => (xml.match(re) || []).length;
const totais = { arquivos: arquivos.length, testes: conta(/<testcase\b/g), falhas: conta(/<failure\b/g), pulados: conta(/<skipped\b/g) };
const texto = log.join("\n").replace(/\x1b\[[0-9;]*m/g, "");
fs.writeFileSync(path.join(saida, "saida-runner.txt"), texto);
const motivos = [];
for (const p of passos) if (p.saida !== 0) motivos.push(`${p.nome} saiu ${p.saida}`);
if (!totais.testes) motivos.push("R4: suíte vazia");
if (totais.falhas) motivos.push(`R4: ${totais.falhas} falha(s)`);
const r = { versao: VERSAO, ordem, commit, ramo, arvore, aprovado: motivos.length === 0, motivos, passos, totais, suites: SUITES,
  junit_sha256: xml ? sha(xml) : null, saida_sha256: sha(texto), execucao: process.env.EXECUCAO_URL || null, em: new Date().toISOString() };
fs.writeFileSync(path.join(saida, "resultado-runner.json"), JSON.stringify(r, null, 1) + "\n");
console.log(JSON.stringify({ aprovado: r.aprovado, motivos, totais }));
process.exit(r.aprovado ? 0 : 1);
