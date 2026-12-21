// ENSAIO da função estudio-joana NO DENO, contra um Supabase SIMULADO (127.0.0.1) e o banco v4 DESCARTÁVEL do laboratório. Nada real.
// Uso: bash estudio-integrado/canal-d4/implantacao/ensaio/ensaiar.sh [--wrapper]   (--wrapper: a definitiva vem do GitHub, pelo wrapper)
//  A. montagem de ensaio (chave fictícia de teste do D4): fumaca.sh inteiro (F1–F8) + pedido com anexo pelo Storage simulado;
//  B. montagem DEFINITIVA (index.ts local ou, com --wrapper, o wrapper que baixa tudo do GitHub no commit): chave REAL do Renato →
//     o cadastro fictício é recusado (403); não operador 403; sem login 401; CORS; Motor 404.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readdirSync } from "node:fs";
import { supabaseSimulado } from "./supabase-simulado.mjs";
const AQUI = dirname(fileURLToPath(import.meta.url)), PKG = join(AQUI, "../estudio-joana"), ALVO = join(AQUI, process.env.D8_PACOTE || "../estudio-joana");   // D8_PACOTE: outro pacote (ex.: ../estudio-joana-v51)
const { bancoPsql, Pessoas, aleatorio } = await import(join(AQUI, "../../teste/apoio.mjs"));
const DENO = process.env.DENO || "deno", WRAPPER = process.argv.includes("--wrapper");
const banco = bancoPsql(), U = (u) => Pessoas.PESSOAS[u];
const T_REN = "tok-renato-" + "0".repeat(24), T_F01 = "tok-func01-" + "0".repeat(24);
const sup = supabaseSimulado({ rpc: banco.rpc, operadores: ["renato.ficticio@laboratorio.invalid"],
  logins: { [T_REN]: { id: U("renato"), email: "renato.ficticio@laboratorio.invalid" }, [T_F01]: { id: U("func01"), email: "ana.ficticia@laboratorio.invalid" } } });
await new Promise((ok) => sup.srv.listen(0, "127.0.0.1", ok));
const SUP = `http://127.0.0.1:${sup.srv.address().port}`;
let falhas = 0; const ver = (n, ok, info = "") => { console.log((ok ? "PASS " : "FALHA ") + n + (info ? " · " + info : "")); if (!ok) falhas++; };
async function subir(arquivo, env, marca) {
  const p = spawn(DENO, ["run", "--no-lock", "--node-modules-dir=none", "--allow-net", "--allow-env", "--allow-read", arquivo], { env: { ...process.env, SUPABASE_URL: SUP, SUPABASE_SERVICE_ROLE_KEY: "chave-de-servico-simulada", ...env }, stdio: ["ignore", "pipe", "pipe"] });
  let saida = ""; await new Promise((ok, falha) => { const t = setTimeout(() => falha(new Error("deno não subiu: " + saida)), 240000);
    const ler = (d) => { saida += d; if (saida.includes(marca)) { clearTimeout(t); ok(); } }; p.stdout.on("data", ler); p.stderr.on("data", ler); p.on("exit", (c) => falha(new Error("deno saiu " + c + ": " + saida))); });
  return p;
}
const OR = "https://rf-sistemas.github.io";
const req = (base, cam, o = {}) => fetch(base + "/estudio-joana" + cam, { method: o.m || "GET", headers: { origin: o.origem || OR, ...(o.tok ? { authorization: "Bearer " + o.tok, apikey: "anon-simulada" } : {}), ...(o.corpo ? { "content-type": "application/json" } : {}), ...(o.h || {}) }, body: o.corpo });
const procs = [];
try {
  // A. montagem de ensaio
  const PA = 18000 + Math.floor(Math.random() * 900);
  procs.push(await subir(join(AQUI, "index-ensaio.ts"), { PORTA: String(PA), CHAVE_ENSAIO: JSON.stringify(Pessoas.CHAVE_LABORATORIO) }, "pronta"));
  const A = `http://127.0.0.1:${PA}`;
  const fum = await new Promise((ok) => { const p = spawn("bash", [join(PKG, "fumaca.sh")], { env: { ...process.env, FUNC_URL: A, ANON: "anon-simulada", TOKEN_RENATO: T_REN, TOKEN_OUTRO: T_F01 } });
    let o = ""; p.stdout.on("data", (d) => (o += d)); p.stderr.on("data", (d) => (o += d)); p.on("exit", (s) => ok({ s, o })); });   // assíncrono: o Supabase simulado roda neste processo
  console.log(fum.o.trim().split("\n").map((l) => "   fumaca.sh │ " + l).join("\n"));
  ver("A1 fumaca.sh do pacote contra a função no Deno (ensaio): F1–F8", fum.s === 0);
  const png = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108020000009077" + "53de0000000c4944415408d763f8cfc0000003010100c9fe92ef0000000049454e44ae426082", "hex");
  const an = await req(A, "/estudio/v1/anexos", { m: "POST", tok: T_REN, corpo: JSON.stringify({ projeto: "teste", nome: "print.png", tipo: "image/png", dados: png.toString("base64") }) });
  const ja = await an.json(); ver("A2 anexo vai ao Storage (simulado) por dono", an.status === 201 && sup.st.has(`teste/${U("renato")}/${ja.anexo?.sha256}`), an.status + " " + JSON.stringify(ja).slice(0, 120));
  const pe = await req(A, "/estudio/v1/pedidos", { m: "POST", tok: T_REN, corpo: JSON.stringify({ projeto: "teste", texto: "Ensaio no Deno: pedido do Renato (fictício) com print.", pedido_id: "ped-" + Buffer.from(aleatorio(12)).toString("hex"), anexos: [ja.anexo] }) });
  const jp = await pe.json(); ver("A3 pedido com o anexo vira DEM pela rota do D4 no banco v4", pe.status < 300 && /^DEM-\d{8}-[A-Z0-9]{8}$/.test(jp.protocolo || ""), pe.status + " " + (jp.protocolo || JSON.stringify(jp).slice(0, 120)));
  const de = await req(A, "/estudio/v1/pedidos/" + jp.protocolo, { tok: T_REN });
  ver("A4 o Renato acompanha o próprio pedido", de.status === 200 && (await de.text()).includes("Ensaio no Deno"));
  // B. montagem definitiva
  const alvo = WRAPPER ? join(ALVO, readdirSync(ALVO).find((f) => /^wrapper-.*\.ts$/.test(f))) : join(ALVO, "index.ts");
  sup.chamadas.length = 0;
  procs.push(await subir(alvo, {}, "Listening"));
  const B = "http://127.0.0.1:8000";
  ver("B0 montagem definitiva no ar (" + (WRAPPER ? "wrapper → GitHub" : "index.ts local") + ", supabase-js 2.49.4)", true);
  const r1 = await req(B, "/estudio/v1/pedidos", { tok: T_REN }); const j1 = await r1.json();
  ver("B1 chave REAL do Renato: cadastro fictício (assinado com a chave de teste) é recusado", r1.status === 403, r1.status + " " + JSON.stringify(j1).slice(0, 120));
  ver("B2 a conferência do cadastro foi chamada no banco", sup.chamadas.includes("POST /rest/v1/rpc/estudio_joana"));
  ver("B3 login que não é operador = 403", (await req(B, "/estudio/v1/pedidos", { tok: T_F01 })).status === 403);
  ver("B4 sem login = 401", (await req(B, "/estudio/v1/pedidos")).status === 401);
  const o1 = await req(B, "/estudio/v1/pedidos", { m: "OPTIONS" }), o2 = await req(B, "/estudio/v1/pedidos", { m: "OPTIONS", origem: "https://outra.invalid" });
  ver("B5 preflight: Estúdio 204, outra origem 403", o1.status === 204 && o2.status === 403 && o1.headers.get("access-control-allow-origin") === OR);
  ver("B6 caminho do Motor = 404", (await req(B, "/estudio-motor", { m: "POST", tok: T_REN, corpo: "{}" })).status === 404);
  ver("B7 nenhum caminho desconhecido pedido ao Supabase", !sup.chamadas.some((c) => !/^(GET \/auth\/v1\/user|GET \/rest\/v1\/operadores|POST \/rest\/v1\/rpc\/estudio_joana)$/.test(c)), [...new Set(sup.chamadas)].join(", "));
} catch (e) { ver("ensaio rodou até o fim", false, e.message.slice(0, 400)); }
finally { procs.forEach((p) => p.kill()); sup.srv.close(); }
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nensaio: tudo PASS"); process.exit(falhas ? 1 : 0);
