// CHECKOUT=<clone de actions/checkout na SHA usada em produção> node --test ponte-rede-d4/rede.test.mjs
// Roda o actions/checkout REAL e o passo REAL "Devolver as respostas" contra um servidor git local que trava de propósito.
// WORKFLOW=<arquivo> troca o workflow testado (contraprova: o workflow antigo tem de falhar).
import test from "node:test"; import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import http from "node:http"; import { spawn, execFileSync } from "node:child_process";

// configuração do git vazia: o laboratório não herda nada da máquina
const VAZIO = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "cfg-")), "gitconfig"); fs.writeFileSync(VAZIO, ""); process.env.GIT_CONFIG_GLOBAL = VAZIO; process.env.GIT_CONFIG_NOSYSTEM = "1";
const AQUI = path.dirname(new URL(import.meta.url).pathname), CHECKOUT = process.env.CHECKOUT;
const YML = fs.readFileSync(process.env.WORKFLOW || path.join(AQUI, "../.github/workflows/ponte-agentes.yml"), "utf8");
const envDoJob = Object.fromEntries([...(YML.match(/^    env:\n((?:      .*\n)+)/m)?.[1] ?? "").matchAll(/^      ([A-Z_]+): (.+)$/gm)].map((m) => [m[1], m[2]]));
const passoDevolver = YML.split("name: Devolver as respostas")[1].split("run: |\n")[1].replace(/^          /gm, "").replaceAll("${{ github.run_id }}", "1");
const G = (d, ...a) => execFileSync("git", ["-C", d, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { encoding: "utf8" }).trim();
const BACKEND = path.join(execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim(), "git-http-backend");
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));

/** Servidor git com falha programada: falhas = [{ servico, modo }]; cada uma pega UM pedido e some. */
async function lab(falhas = [], sempre = false) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "rede-")), nu = path.join(raiz, "o/r"), semente = path.join(raiz, "semente");
  fs.mkdirSync(nu, { recursive: true }); execFileSync("git", ["init", "-q", "--bare", "-b", "main", nu]); G(nu, "config", "http.receivepack", "true");
  execFileSync("git", ["init", "-q", "-b", "main", semente]);
  fs.writeFileSync(path.join(semente, "grande.bin"), Buffer.from(Array.from({ length: 400000 }, () => Math.random() * 256)));
  G(semente, "add", "."); G(semente, "commit", "-qm", "main"); G(semente, "checkout", "-qb", "ponte-agentes");
  fs.mkdirSync(path.join(semente, "ponte/respostas"), { recursive: true }); fs.writeFileSync(path.join(semente, "ponte/processados.txt"), "a\n"); fs.writeFileSync(path.join(semente, "ponte/respostas/a.json"), "{}");
  G(semente, "add", "."); G(semente, "commit", "-qm", "ponte"); G(semente, "push", "-q", nu, "main", "ponte-agentes");
  const pendurados = [], pedidos = [];
  const srv = http.createServer((q, s) => {
    const u = new URL(q.url, "http://x"), partes = []; q.on("data", (d) => partes.push(d)); q.on("end", () => {
      const corpo = Buffer.concat(partes), servico = u.pathname.split("/").pop(); pedidos.push(servico);
      const i = q.method === "POST" && (servico !== "git-upload-pack" || corpo.includes("command=fetch")) ? falhas.findIndex((f) => f.servico === servico) : -1;
      const modo = i < 0 ? null : (sempre ? falhas[i] : falhas.splice(i, 1)[0]).modo;
      if (modo === "mudo") { pendurados.push(s); return; }
      if (modo === "goteja") { s.writeHead(200, { "content-type": `application/x-${servico}-result` }); s.write("000dpackfile\n"); const t = setInterval(() => s.write("0005\x01"), 2000); s.on("close", () => clearInterval(t)); return; }
      const p = spawn(BACKEND, { env: { PATH: process.env.PATH, GIT_PROJECT_ROOT: raiz, GIT_HTTP_EXPORT_ALL: "1", PATH_INFO: u.pathname, QUERY_STRING: u.search.slice(1), REQUEST_METHOD: q.method, CONTENT_TYPE: q.headers["content-type"] || "", CONTENT_LENGTH: String(corpo.length), HTTP_CONTENT_ENCODING: q.headers["content-encoding"] || "", GIT_PROTOCOL: q.headers["git-protocol"] || "", REMOTE_USER: "t" } });
      const saida = []; p.stdout.on("data", (d) => saida.push(d)); p.stdin.on("error", () => {}); p.stdin.end(corpo);
      p.on("close", () => {
        if (modo === "grava-e-cala") { pendurados.push(s); return; }
        const b = Buffer.concat(saida), f = b.indexOf("\r\n\r\n"), cab = Object.fromEntries(b.subarray(0, f).toString().split("\r\n").map((l) => l.split(/: (.*)/s).slice(0, 2)));
        const st = parseInt(cab.Status || "200"); delete cab.Status; s.writeHead(st, cab); const dados = b.subarray(f + 4);
        if (modo === "meio") { s.write(dados.subarray(0, dados.length >> 1)); pendurados.push(s); return; }
        s.end(dados);
      });
    });
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  return { raiz, nu, semente, pedidos, url: `http://127.0.0.1:${srv.address().port}`, fim: () => { srv.closeAllConnections(); srv.close(); fs.rmSync(raiz, { recursive: true, force: true }); } };
}
function roda(cmd, args, op, limite) {
  return new Promise((ok) => {
    const t0 = Date.now(), p = spawn(cmd, args, { ...op, detached: true }); let txt = "", estourou = false;
    p.stdout.on("data", (d) => txt += d); p.stderr.on("data", (d) => txt += d);
    const t = setTimeout(() => { estourou = true; process.kill(-p.pid, "SIGKILL"); }, limite * 1000);
    p.on("close", (c) => { clearTimeout(t); ok({ c, estourou, txt, seg: Math.round((Date.now() - t0) / 1000) }); });
  });
}
const limpo = () => { const e = { ...process.env, ...envDoJob, no_proxy: "*", NO_PROXY: "*" }; for (const k of Object.keys(e)) if (/^https?_proxy$|^all_proxy$/i.test(k)) delete e[k]; return e; };
/** o mesmo passo "Pedidos (ramo ponte-agentes)" do workflow */
function checkout(l, limite) {
  const w = path.join(l.raiz, "w"), tmp = path.join(l.raiz, "tmp"); fs.mkdirSync(w); fs.mkdirSync(tmp);
  const env = { ...limpo(), GITHUB_WORKSPACE: w, RUNNER_TEMP: tmp, GITHUB_REPOSITORY: "o/r", GITHUB_EVENT_NAME: "schedule", INPUT_REPOSITORY: "o/r", INPUT_REF: "ponte-agentes", INPUT_PATH: "dados", "INPUT_FETCH-DEPTH": "0", INPUT_TOKEN: "ficticio", "INPUT_PERSIST-CREDENTIALS": "true", INPUT_CLEAN: "true",
    INPUT_SUBMODULES: "false", INPUT_LFS: "false", "INPUT_FETCH-TAGS": "false", "INPUT_SHOW-PROGRESS": "true", "INPUT_SET-SAFE-DIRECTORY": "true", "INPUT_SSH-STRICT": "true", "INPUT_SPARSE-CHECKOUT-CONE-MODE": "true", "INPUT_ALLOW-UNSAFE-PR-CHECKOUT": "false", "INPUT_GITHUB-SERVER-URL": l.url };
  delete env.GITHUB_ACTIONS; delete env.GITHUB_STATE; delete env.GITHUB_OUTPUT;
  return roda(process.execPath, [path.join(CHECKOUT, "dist/index.js")], { env, cwd: w }, limite).then((r) => ({ ...r, dados: path.join(w, "dados") }));
}
const inteiro = (l, r) => { assert.equal(r.c, 0, r.txt.slice(-1500)); assert.equal(G(r.dados, "rev-parse", "HEAD"), G(l.nu, "rev-parse", "ponte-agentes")); assert.equal(G(r.dados, "rev-parse", "--abbrev-ref", "HEAD"), "ponte-agentes"); };

const opt = { concurrency: true };
test("RD", opt, async (t) => { await Promise.all([
  t.test("RD-1 rede normal: uma busca só, sem nova tentativa", async (t) => { const l = await lab(); t.after(l.fim); const r = await checkout(l, 40); inteiro(l, r); assert.doesNotMatch(r.txt, /Waiting \d+ seconds/); t.diagnostic(`${r.seg} s`); }),
  ...[["RD-2 busca sem resposta nenhuma (o caso real)", "mudo"], ["RD-3 busca que para no meio dos dados", "meio"], ["RD-4 servidor só manda sinal de vida", "goteja"]].map(([n, modo]) =>
    t.test(`${n}: desiste em ~10 s, tenta de novo e termina`, async (t) => { const l = await lab([{ servico: "git-upload-pack", modo }]); t.after(l.fim); const r = await checkout(l, 50); assert.ok(!r.estourou, "continua travada depois de 50 s"); inteiro(l, r); assert.match(r.txt, /Waiting \d+ seconds before trying again/); assert.ok(r.seg >= 20 && r.seg <= 40, `${r.seg} s`); t.diagnostic(`${r.seg} s`); })),
  t.test("RD-5 rede parada nas 3 tentativas: falha limpa em menos de 90 s, sem pasta pronta para processar", async (t) => { const l = await lab([{ servico: "git-upload-pack", modo: "mudo" }], true); t.after(l.fim); const r = await checkout(l, 90); assert.ok(!r.estourou); assert.notEqual(r.c, 0); assert.ok(!fs.existsSync(path.join(r.dados, "ponte"))); t.diagnostic(`${r.seg} s`); }),
  ...[["RD-6 envio das respostas travado antes de chegar", "git-receive-pack", "mudo"], ["RD-7 envio chegou e só a confirmação se perdeu", "git-receive-pack", "grava-e-cala"], ["RD-8 atualização antes do envio travada", "git-upload-pack", "mudo"]].map(([n, servico, modo]) =>
    t.test(`${n}: um commit de respostas, nenhum perdido`, async (t) => {
      const falhas = [], l = await lab(falhas); t.after(l.fim); const d = path.join(l.raiz, "dados"); execFileSync("git", ["clone", "-q", "-b", "ponte-agentes", l.nu, d]); G(d, "remote", "set-url", "origin", `${l.url}/o/r`);
      fs.writeFileSync(path.join(l.semente, "pedido.json"), "{}"); G(l.semente, "add", "."); G(l.semente, "commit", "-qm", "pedido novo no meio"); G(l.semente, "push", "-q", l.nu, "ponte-agentes");
      fs.writeFileSync(path.join(d, "ponte/respostas/b.json"), "{}"); fs.appendFileSync(path.join(d, "ponte/processados.txt"), "b\n"); falhas.push({ servico, modo });
      const r = await roda("bash", ["-e", "-c", passoDevolver], { cwd: d, env: { ...limpo(), HOME: l.raiz } }, 50); assert.ok(!r.estourou, "continua travado depois de 50 s"); assert.equal(r.c, 0, r.txt.slice(-1500)); assert.equal(falhas.length, 0);
      const h = G(l.nu, "log", "--format=%s", "ponte-agentes").split("\n"); assert.equal(h.filter((x) => x.startsWith("ponte v2: respostas")).length, 1); assert.ok(h.includes("pedido novo no meio")); assert.equal(G(l.nu, "show", "ponte-agentes:ponte/processados.txt"), "a\nb"); t.diagnostic(`${r.seg} s`);
    })),
]); });
