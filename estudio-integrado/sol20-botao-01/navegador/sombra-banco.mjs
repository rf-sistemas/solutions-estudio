// D8 · confere a réplica em JavaScript (banco-js.mjs) contra o SQL REAL do D4, pela própria tela de assinatura.
// A página montada roda no Chromium (Playwright) e cada chamada que a Central do D4 faz ao banco é desviada para cá:
// aqui ela vai primeiro ao Postgres real (PGlite com o banco.sql do retrato), cuja resposta volta para a página, e depois à
// réplica, partindo do mesmo estado. As duas respostas são comparadas; só os horários são mascarados (a réplica recebe o
// mesmo identificador e o mesmo horário da apresentação, então o conteúdo assinado e o seu sha256 têm de sair iguais).
// Uso: node sombra-banco.mjs <retrato> <endereço da página servida> [roteiro]   roteiro padrão: aprovar,autorizar_publicacao,publicar
//      outro roteiro testado: pedir_ajuste.  Sai com 1 se houver diferença ou erro na página.
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { criarBancoJs } from "./banco-js.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const [RETRATO, URL_PAGINA, ROTEIRO = "aprovar,autorizar_publicacao,publicar"] = process.argv.slice(2);
if (!RETRATO || !URL_PAGINA) { console.error("uso: sombra-banco.mjs <retrato> <endereço da página> [roteiro]"); process.exit(2); }
const PG = process.env.NAV_PGLITE || resolve(AQUI, "../../canal-d4/node_modules/@electric-sql/pglite/dist");
const { PGlite } = await import(pathToFileURL(join(PG, "index.js")).href);
const { pgcrypto } = await import(pathToFileURL(join(PG, "contrib/pgcrypto.js")).href);
const { chromium } = await import(process.env.NAV_PLAYWRIGHT || "playwright");

const db = await PGlite.create({ extensions: { pgcrypto } });
await db.exec("create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;");
await db.exec(readFileSync(join(RETRATO, "banco.sql"), "utf8"));
const real = async (n, op, p) => {
  await db.exec("set role service_role");
  try { return (await db.query(`select public.${n.replace(/[^a-z0-9_]/g, "")}($1::text, $2::jsonb) as r`, [op, JSON.stringify(p ?? {})])).rows[0]?.r ?? null; }
  finally { await db.exec("reset role"); }
};
let dica = null;
const js = criarBancoJs(JSON.parse(readFileSync(join(RETRATO, "estado.json"), "utf8")), {
  relogio: () => (dica?.em ? new Date(dica.em) : new Date()),
  sorteio: (n) => dica?.id ?? [...crypto.getRandomValues(new Uint8Array(n))].map((x) => x.toString(16).padStart(2, "0")).join(""),
});
const serial = js.conferirSerializacao();
const HORA = /^(em|.*_em)$/;
const masc = (v, k = "") => (v === null || typeof v !== "object" ? (HORA.test(k) && typeof v === "string" ? "<hora>" : v) : Array.isArray(v) ? v.map((x) => masc(x)) : Object.fromEntries(Object.entries(v).map(([a, b]) => [a, masc(b, a)])));
const difs = [], ops = {};
let fila = Promise.resolve();
const banco = (n, op, p) => { const r = fila.then(async () => {
  let r1 = null, e1 = null, r2 = null, e2 = null;
  try { r1 = await real(n, op, p); } catch (x) { e1 = { message: x.message, code: x.code }; }
  dica = op === "apresentar" && r1?.apresentacao ? { id: r1.apresentacao.slice(4), em: r1.conteudo.emitida_em } : null;
  try { r2 = await js.rpc(n, op, p); } catch (x) { e2 = { message: x.message, code: x.code }; }
  dica = null;
  const a = op === "inicio" ? { ...r1, n: 0 } : e1 ?? r1, b = op === "inicio" ? { ...r2, n: 0 } : e2 ?? r2;   // inicio: o contador por minuto não é estado do fluxo
  ops[n + "/" + op] = (ops[n + "/" + op] ?? 0) + 1;
  if (JSON.stringify(masc(a)) !== JSON.stringify(masc(b))) difs.push({ n, op, p, real: e1 ?? r1, replica: e2 ?? r2 });
  return { r: r1, e: e1 };
}); fila = r.catch(() => {}); return r; };

const nav = await chromium.launch(), ctx = await nav.newContext({ viewport: { width: 1205, height: 753 }, hasTouch: true, locale: "pt-BR", timezoneId: "America/Bahia" });
const pag = await ctx.newPage(), erros = [];
await pag.exposeFunction("__bancoReal", banco);
await pag.addInitScript(() => { let v; Object.defineProperty(window, "D8_LAB", { configurable: true, get: () => v, set: (x) => { v = x;
  x.central.LAB.rpc = async (n, op, q) => { const { r, e } = await window.__bancoReal(n, op, q); if (e) throw Object.assign(new Error(e.message), { code: e.code }); return r; }; } }); });
pag.on("pageerror", (e) => erros.push(e.message)); pag.on("console", (m) => { if (m.type() === "error") erros.push("console: " + m.text()); });
await pag.goto(URL_PAGINA); await pag.waitForURL(/assinatura-maestro/, { timeout: 10000 }); await pag.waitForSelector("html[data-pronto]", { timeout: 60000 });
const quieta = () => pag.waitForFunction(() => document.body.dataset.ocupado !== "1", null, { timeout: 30000 });
await quieta();
for (const a of ROTEIRO.split(",")) {
  if (a === "publicar") { await pag.click('[data-d8="publicar"]', { timeout: 15000 }); await pag.waitForTimeout(12000); await quieta(); continue; }
  await pag.locator(`[data-acao="${a}"]`).first().click(); await pag.waitForSelector("#folha[open]");
  if (a.includes("ajuste")) await pag.fill("#fForm textarea", "Ajuste pedido no teste da réplica").catch(() => {});
  await pag.click("#fForm button.bt:not([data-fechar])"); await pag.click('#fForm [data-r="ok"]');
  await pag.waitForFunction(() => !document.getElementById("folha").open, null, { timeout: 30000 }); await quieta();
  console.log(a, "→", (await pag.innerText("#etapas")).replace(/\s+/g, " ").slice(0, 140));
}
// no fim, o estado inteiro nos dois bancos: cadeia de eventos, situação, eventos humanos e âncora
for (const [n, op] of [["pts_api", "cadeia"], ["pts_decisao_d4", "situacao"], ["pts_api", "eventos_humanos"], ["pts_api", "ancora_estado"]])
  await banco(n, op, { tarefa: JSON.parse(readFileSync(join(RETRATO, "config.json"), "utf8")).tarefa });
await nav.close(); await db.close();
const total = Object.values(ops).reduce((a, b) => a + b, 0);
console.log("chamadas comparadas:", total, JSON.stringify(ops));
console.log("serialização jsonb divergente:", serial.length, "· diferenças:", difs.length, "· erros na página:", erros.length);
if (difs.length) writeFileSync("sombra-diferencas.json", JSON.stringify(difs, null, 1));
for (const e of erros) console.log("  erro:", e);
process.exit(difs.length || erros.length || serial.length ? 1 : 0);
