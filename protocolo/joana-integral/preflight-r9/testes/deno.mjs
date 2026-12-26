import http from "node:http"; import { spawn, execFileSync } from "node:child_process"; import { generateKeyPairSync } from "node:crypto";
const { sql, rpcDe, pedido, escrever, resposta, PEDIDO } = await import(process.env.AP), { DENO, AQP } = process.env;
const BASE = "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/", R9 = "a034ff040fd673a32aa4bc1223783a9bab3647b6", R2 = "f96bfe20c6a4642576a8884f79c1f6bb128a7658";
const E = { r9: `${BASE}${R9}/protocolo/joana-integral/v183/funcao/index.ts`, r2: `${BASE}${R2}/protocolo/joana-integral/v182/funcao/index.ts` }, SEG = "ab".repeat(32);
let ok = 0, ruim = 0; const v = (n, a, b) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x === y) { ok++; console.log("ok    " + n); } else { ruim++; console.log(`FALHA ${n}: esperado ${y}, veio ${x}`); } };
const espera = async (f, n = 100) => { for (let i = 0; i < n; i++) { const r = await f(); if (r) return r; await new Promise((s) => setTimeout(s, 150)); } return null; };
// a bancada proíbe fetch no Node; aqui só se fala com 127.0.0.1, por http direto
const pede = (p, { method = "GET", headers = {}, body } = {}) => new Promise((sim, nao) => { const q = http.request({ host: "127.0.0.1", port: p, method, headers }, (r) => { r.resume(); r.on("end", () => sim(r.statusCode)); }); q.on("error", nao); q.end(body); });
let porta = 0;
async function sobe(b, entrada, env = {}) {   // PostgREST mínimo: só /rpc, papel service_role; função que não existe responde como o PostgREST (404 PGRST202)
  const vistas = [], rpc = rpcDe(b), srv = http.createServer((q, s) => { let c = ""; q.on("data", (x) => (c += x)); q.on("end", async () => {
    const fn = /^\/rest\/v1\/rpc\/([a-z0-9_]+)$/.exec(q.url)?.[1], sai = (st, o) => { s.writeHead(st, { "content-type": "application/json" }); s.end(JSON.stringify(o)); }; if (!fn) return sai(404, { message: "fora do laboratório" });
    vistas.push(fn); try { sai(200, await rpc(fn, JSON.parse(c || "{}"))); } catch (e) { sai(/does not exist/.test(e.message) ? 404 : 400, { code: "LAB", message: e.message }); } }); });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r)); const p = 20000 + (process.pid % 20000) + ++porta; let log = "";
  const d = spawn(DENO, ["run", "--no-lock", "--node-modules-dir=none", "--no-prompt", "--allow-env", "--allow-net=127.0.0.1", AQP + "/entrada.ts"], { env: { PATH: process.env.PATH, HOME: process.env.HOME, DENO_DIR: process.env.DENO_DIR, DENO_CERT: process.env.DENO_CERT ?? "", HTTPS_PROXY: process.env.HTTPS_PROXY ?? "", NO_PROXY: "127.0.0.1",
    DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${p}`, LAB_ENTRADA: entrada, LAB_RESPOSTA: "Está tudo no ar.", SUPABASE_URL: `http://127.0.0.1:${srv.address().port}`, SUPABASE_SERVICE_ROLE_KEY: "laboratorio", OPENAI_API_KEY: "laboratorio", ...env } });
  d.stdout.on("data", (x) => (log += x)); d.stderr.on("data", (x) => (log += x));
  const no = await espera(() => pede(p).catch(() => 0)); if (!no) console.log("não subiu:\n" + log.slice(-1500));
  return { vistas, log: () => log, chama: (corpo, seg = SEG, m = "POST") => pede(p, { method: m, headers: { "x-joana-segredo": seg }, body: m === "GET" ? undefined : typeof corpo === "string" ? corpo : JSON.stringify(corpo) }), fim: () => { d.kill(); srv.close(); } };
}
const total = (b) => sql(b, "select (select count(*) from pts_hml.tarefas) || '/' || (select count(*) from pts_hml.ordens) || '/' || (select count(*) from pts_hml.acionamentos_central)");
async function conversa(nome, db, entrada, esperaPorta) {
  const b = { db, run: (q) => sql({ db }, q) }, f = await sobe(b, entrada), antes = total(b);
  for (const [t, texto] of [["pergunta", "Como está o painel?"], ["comando", PEDIDO]]) {
    const prot = pedido(b), seq = escrever(b, prot, texto); sql(b, `insert into joana_memoria.chamadas (protocolo, seq_origem) values ('${prot}', ${seq}) on conflict do nothing`);
    v(`${nome} · ${t}: aceita (202)`, await f.chama({ protocolo: prot, seq }), 202); const r = await espera(() => resposta(b, prot, seq)); if (!r) console.log(f.log().slice(-1500));
    v(`${nome} · ${t}: a resposta do modelo é gravada na conversa`, /Está tudo no ar\./.test(r || ""), true); console.log(`      resposta: ${JSON.stringify(r)}`);
  }
  await espera(() => (f.log().match(/"feito":true/g) || []).length === 2); v(`${nome}: as duas terminam com feito=true`, (f.log().match(/"feito":true/g) || []).length, 2);
  v(`${nome}: tarefas/ordens/disparos não mudam`, total(b), antes); v(`${nome}: a ferramenta de encaminhar não é oferecida`, /encaminhar_desenvolvimento/.test(f.log().split("\n").filter((l) => /modelo_simulado/.test(l)).join()), false);
  v(`${nome}: consulta a porta joana_encaminhar`, f.vistas.includes("joana_encaminhar"), esperaPorta); f.fim();
}
// 1) recusas de entrada
{ const f = await sobe({ db: "jn183" }, E.r9), M = { protocolo: "DEM-20261226-LAB00000", seq: 1 };
  v("DN-01 GET, sem segredo e segredo malformado: 403", [await f.chama(null, SEG, "GET"), await f.chama(M, ""), await f.chama(M, "x")], [403, 403, 403]);
  v("DN-02 corpo inválido, protocolo inválido e seq zero: 422", [await f.chama("{"), await f.chama({ ...M, protocolo: "x" }), await f.chama({ ...M, seq: 0 })], [422, 422, 422]);
  v("DN-03 segredo de forma certa e valor errado: 202, e o banco recusa sem chamar o modelo", await f.chama(M, "cd".repeat(32)), 202); await espera(() => /"feito":false/.test(f.log())); v("DN-03 feito=false", [/"feito":false/.test(f.log()), /modelo_simulado/.test(f.log())], [true, false]); f.fim(); }
{ const f = await sobe({ db: "jn183" }, E.r9, { OPENAI_API_KEY: "" }); v("DN-04 sem a chave do modelo: 503", await f.chama({ protocolo: "DEM-20261226-LAB00000", seq: 1 }), 503); f.fim(); }
// 2) as quatro combinações de função e banco que aparecem no roteiro
await Promise.all([conversa("DN-05 função r9 + SQL r9 desligado", "jn183", E.r9, true), conversa("DN-06 função r9 sem o SQL (ordem trocada)", "sem183", E.r9, true)]);
await Promise.all([conversa("DN-07 função r2 + SQL r9 (volta só da função)", "jn183", E.r2, false), conversa("DN-08 função r2 sem o SQL (hoje)", "sem183", E.r2, false)]);
// 3) assinatura Ed25519 do emissor no Deno, com chave descartável
{ const { privateKey, publicKey } = generateKeyPairSync("ed25519"), pem = privateKey.export({ type: "pkcs8", format: "pem" }), pub = publicKey.export({ type: "spki", format: "der" }).subarray(-32).toString("base64url");
  const cod = `import * as K from "${BASE}916b55facd3a19de0a9e8828d993780d8db20876/custodia/ordens-core.mjs"; const o = { versao: "ORD/1", ordem_id: "ORD-20261226-LAB00000", texto: "ação" }, k = await crypto.subtle.importKey("raw", K.b64u.dec(Deno.env.get("PUB")), "Ed25519", false, ["verify"]);
    const r = []; for (const p of [Deno.env.get("PEM"), btoa(Deno.env.get("PEM"))]) r.push(await crypto.subtle.verify("Ed25519", k, K.b64u.dec(await K.assinarEd25519(o, p)), new TextEncoder().encode(K.canonicoOrdem(o)))); console.log(r.join());`;
  v("DN-09 assina ORD/1 no Deno (chave em PEM e em base64 de PEM) e a assinatura confere", execFileSync(DENO, ["eval", "--no-lock", cod], { env: { ...process.env, PEM: pem, PUB: pub }, encoding: "utf8" }).trim(), "true,true"); }
console.log(`total: ${ok} ok, ${ruim} falhas`); process.exit(ruim ? 1 : 0);
