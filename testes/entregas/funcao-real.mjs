// D7 · a estudio-painel de verdade (Deno, só nesta máquina), com login e Central simulados e o GitHub REAL, só leitura. Não alcança o HML.
//   DENO=<deno> node testes/entregas/funcao-real.mjs [comando a rodar com FUNCAO=<url>]
import http from "node:http"; import assert from "node:assert/strict"; import path from "node:path"; import { spawn, execFileSync } from "node:child_process"; import { createHash } from "node:crypto";
import { cenario, dep, COMMIT, EST, linha, ordem, ORDEM, RAIZ, RAMO, REAIS, TST } from "./laboratorio.mjs";
const cena = cenario(), d = dep(cena), rpcs = [], escritas = [];
const sb = http.createServer(async (q, r) => { let b = ""; for await (const x of q) b += x; const u = new URL(q.url, "http://x"), ok = (j, s = 200) => { r.writeHead(s, { "content-type": "application/json" }); r.end(JSON.stringify(j)); };
  if (u.pathname === "/auth/v1/user") return q.headers.authorization === "Bearer teste" ? ok({ id: "1", email: "operador@lab.invalid" }) : ok({ msg: "sem login" }, 401);
  if (u.pathname === "/rest/v1/operadores") return ok({ email: "operador@lab.invalid" }); if (u.pathname === "/rest/v1/projetos") return ok({ repo: cenario().projetoCod[u.searchParams.get("id").slice(3)], arquivo: "index.html" });
  const m = /^\/rest\/v1\/rpc\/(\w+)$/.exec(u.pathname); if (m) { const a = JSON.parse(b); rpcs.push(m[1] + " " + (a.op || "")); return ok(m[1] === "ler_segredo" ? null : await d.rpc(m[1], a)); } if (q.method !== "GET") escritas.push(q.url); ok({}, 404); });
await new Promise((ok) => sb.listen(0, "127.0.0.1", ok)); const porta = 8123, url = `http://127.0.0.1:${porta}/estudio-painel`;
const deno = spawn(process.env.DENO, ["run", "-A", "--no-lock", path.join(RAIZ, "supabase/functions/estudio-painel/index.ts")], { env: { ...process.env, DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${porta}`, SUPABASE_URL: `http://127.0.0.1:${sb.address().port}`, SUPABASE_SERVICE_ROLE_KEY: "lab", NO_PROXY: "127.0.0.1", no_proxy: "127.0.0.1" }, stdio: ["ignore", "ignore", "inherit"] });
try {
  for (let i = 0; ; i++) { try { await fetch(url); break; } catch (e) { if (i > 80) throw e; await new Promise((o) => setTimeout(o, 250)); } }
  const pede = async (corpo, tk = "teste") => { const r = await fetch(url, { method: "POST", headers: { authorization: "Bearer " + tk }, body: JSON.stringify(corpo) }); return [r.status, await r.json()]; }, diz = (t) => console.log("ok - " + t);
  let [s, j] = await pede({ acao: "codigo", projeto: "teste" }); assert.equal(s, 502); assert.match(j.erro, new RegExp("GitHub 404.*" + TST)); diz("causa reproduzida no GitHub real: " + j.erro);
  [s, j] = await pede({ acao: "entrega", projeto: "teste", ordem: ORDEM }); assert.equal(s, 200, j.erro); assert.deepEqual([j.entrega.repo, j.entrega.ramo, j.entrega.commit, j.situacao_ramo, j.arquivos.length], [EST, RAMO, COMMIT, "no_ramo", 13]); diz(`entrega no GitHub real: ${EST} · ${RAMO} · ${COMMIT.slice(0, 7)} · 13 arquivos`);
  for (const f of ["previa-ordem/index.html", "previa-ordem/saidas/tablet-execucao.png"]) { [s, j] = await pede({ acao: "entrega_arquivo", projeto: "teste", ordem: ORDEM, caminho: f }); assert.equal(s, 200, j.erro);
    const h = (x) => createHash("sha256").update(x).digest("hex"), v = h(j.base64 ? Buffer.from(j.base64, "base64") : j.conteudo); assert.equal(v, h(execFileSync("git", ["-C", RAIZ, "show", `${COMMIT}:${f}`], { maxBuffer: 1e8 }))); diz(`${f}: sha256 ${v.slice(0, 12)}… igual ao do commit`); }
  for (const [o, n] of [["TT7KRC11", 14], ["62JH7Y5P", 44], ["A8VZH7ZB", 23], ["2FA4K3P5", 14], ["PWAXJT89", 13]]) { const [cod, criada_em, commit] = REAIS.find((x) => x[0].endsWith(o)); cena.ordens.push(ordem(cod, "TSK-20261226-VM2QF1", linha(EST, "entrega/" + cod.toLowerCase(), commit), { criada_em }));
    [s, j] = await pede({ acao: "entrega", projeto: "teste", ordem: cod }); assert.equal(s, 200, j.erro); assert.deepEqual([j.arquivos.length, j.cortada, j.previas.length], [n, false, 0], cod); diz(`R-1 no GitHub real: ${cod} com ${n} arquivos, só os da ordem`); }
  [s] = await pede({ acao: "entregas", projeto: "teste" }, "outro"); assert.equal(s, 401); diz("sem login de operador: 401");
  [s, j] = await pede({ acao: "entrega", projeto: "sol", ordem: ORDEM }); assert.equal(s, 404); diz("ordem de outro projeto: 404 (" + j.erro + ")");
  [s, j] = await pede({ acao: "entregas", projeto: "mr" }); assert.deepEqual(j.entregas, []); diz("projeto de cliente: nenhuma entrega");
  assert.deepEqual(escritas, []); diz("nenhuma escrita; operações usadas: " + [...new Set(rpcs)].join(", "));
  if (process.argv[2]) process.exitCode = await new Promise((ok) => spawn("bash", ["-c", process.argv[2]], { stdio: "inherit", env: { ...process.env, FUNCAO: url } }).on("exit", ok));
} finally { deno.kill(); sb.close(); }
