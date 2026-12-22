// D8 · monta a PÁGINA do laboratório da assinatura que roda inteira no navegador (para o Galaxy Tab S9, como página privada do Claude).
// Peças, todas de commits fixados e sem alteração de lógica:
//   - tela de assinatura do D7 @f1644d3 (assinatura-maestro/, alteracoes-maestro/, marca/simbolo.png), extraída do commit e conferida pelo blob;
//   - pts-hml do D4 @f977c0e montada como no base.sh do D4 (custodia + pts-hml + pts-hml-rota.patch + decisao-maestro.ts + decisao-tecnica.ts)
//     e empacotada com esbuild (o PGlite vem da jsDelivr, versão fixada 0.6.3); as bibliotecas npm viram os mesmos duplos do laboratório do D4 (ganchos.mjs);
//   - o retrato do piloto (gerar-retrato.mjs): banco da Central, GitHub fictício e configuração.
// Uso: node navegador/montar-pagina.mjs <retrato> <saída>     (precisa de esbuild e do PGlite: NAV_NODE_MODULES, padrão /tmp/navbuild/node_modules)
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, writeFileSync, readFileSync, copyFileSync, rmSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { extrairD7, DESTINO, D7_ASSINATURA } from "../adaptador-previa/alheios-d7.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url)), RAIZ = resolve(AQUI, "../../..");
const [RETRATO, SAIDA] = process.argv.slice(2).map((p) => p && resolve(p)); if (!RETRATO || !SAIDA) throw new Error("uso: montar-pagina.mjs <retrato> <saída>");
const NM = process.env.NAV_NODE_MODULES || "/tmp/navbuild/node_modules", D4C = process.env.D4C || "f977c0e";
const PGL = process.env.NAV_PGLITE || join(RAIZ, "estudio-integrado/canal-d4/node_modules/@electric-sql/pglite");
const git = (...a) => execFileSync("git", ["-C", RAIZ, ...a], { maxBuffer: 1 << 26 });

// 1. pts-hml do D4, como o base.sh do D4 monta (worktree destacado do commit dele; nada do D4 é alterado)
const edge = mkdtempSync(join(tmpdir(), "d8-edge-")), wt = mkdtempSync(join(tmpdir(), "d8-d4wt-"));
try { git("cat-file", "-e", D4C + "^{commit}"); } catch { git("fetch", "-q", "origin", "claude/d4-estados-publicacao"); }
git("worktree", "add", "-q", "--detach", wt, D4C);
try {
  mkdirSync(join(edge, "supabase/functions"), { recursive: true });
  cpSync(join(wt, "custodia"), join(edge, "custodia"), { recursive: true });
  cpSync(join(wt, "supabase/functions/pts-hml"), join(edge, "supabase/functions/pts-hml"), { recursive: true });
  execFileSync("patch", ["-s", "-p1", "-d", edge, "-i", join(wt, "decisao-segura-d4/edge/pts-hml-rota.patch")]);
  for (const f of ["decisao-maestro.ts", "decisao-tecnica.ts"]) copyFileSync(join(wt, "decisao-segura-d4/edge", f), join(edge, "supabase/functions/pts-hml", f));
} finally { git("worktree", "remove", "--force", wt); }

// 2. duplos (os mesmos do ganchos.mjs do D4) e o sha256/hmac síncrono que a pts-hml pede ao node:crypto
const duplos = join(edge, "duplos"); mkdirSync(duplos);
writeFileSync(join(duplos, "ajv.js"), "export default class { compile() { return () => true } }\n");
writeFileSync(join(duplos, "ajv-formats.js"), "export default () => {}\n");
writeFileSync(join(duplos, "supabase.js"), "export const createClient = () => globalThis.criarClienteLab()\n");
writeFileSync(join(duplos, "crypto.js"), `import { sha256 } from "@noble/hashes/sha256"; import { hmac } from "@noble/hashes/hmac";
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join(""), u8 = (x) => typeof x === "string" ? new TextEncoder().encode(x) : new Uint8Array(x);
const um = (alg) => { if (alg !== "sha256") throw new Error("só sha256 no laboratório: " + alg); };
const fim = (b, enc) => enc === "hex" ? hex(b) : b;
export function createHash(alg) { um(alg); const h = sha256.create(); const o = { update(x) { h.update(u8(x)); return o; }, digest: (e) => fim(h.digest(), e) }; return o; }
export function createHmac(alg, k) { um(alg); const h = hmac.create(sha256, u8(k)); const o = { update(x) { h.update(u8(x)); return o; }, digest: (e) => fim(h.digest(), e) }; return o; }
export default { createHash, createHmac };
`);

// 3. empacota (PGlite + ambiente + pts-hml) num módulo só
mkdirSync(join(SAIDA, "assinatura-maestro/d8"), { recursive: true });
const { build } = await import(join(NM, "esbuild/lib/main.js"));
await build({
  entryPoints: [join(AQUI, "central-navegador.mjs")], bundle: true, format: "esm", platform: "browser", target: "es2022",
  outfile: join(SAIDA, "assinatura-maestro/d8/central-d4.js"), logLevel: "warning", nodePaths: [NM],
  alias: { "pts-hml-d4": join(edge, "supabase/functions/pts-hml/index.ts"), "npm:ajv@8.17.1/dist/2020.js": join(duplos, "ajv.js"), "npm:ajv-formats@3.0.1": join(duplos, "ajv-formats.js"),
    "npm:@supabase/supabase-js@2.49.4": join(duplos, "supabase.js"), "node:crypto": join(duplos, "crypto.js") },
  // os módulos do Node que o PGlite só usa quando roda no Node viram um módulo vazio (no navegador esses caminhos não rodam)
  plugins: [{ name: "node-vazio", setup(b) { b.onResolve({ filter: /^(node:)?(fs|fs\/promises|path|url|module|crypto|ws|zlib|stream|stream\/promises|child_process|os|util|worker_threads)$/ }, (a) => a.path === "node:crypto" ? undefined : ({ path: a.path, namespace: "vazio" })); b.onLoad({ filter: /.*/, namespace: "vazio" }, () => ({ contents: "export default {};", loader: "js" })); } }],
  banner: { js: "// D8 · Central do D4 @" + D4C + " (pts-hml + patch, sem mudança de lógica), empacotada por navegador/montar-pagina.mjs. Laboratório: dados fictícios." },
});
rmSync(edge, { recursive: true, force: true });

// 4. tela do D7 (sem alteração) + ligação do D8 no lugar da simulação + retrato
const d7 = extrairD7(DESTINO, D7_ASSINATURA);
// só o que a tela de assinatura usa (assinatura-maestro/index.html e seus módulos)
const USADOS = ["assinatura-maestro/index.html", "assinatura-maestro/assinatura.css", "assinatura-maestro/assinatura-tela.mjs", "assinatura-maestro/fluxo.mjs",
  "assinatura-maestro/contrato-d4/decisao-cliente.mjs", "alteracoes-maestro/alteracoes.css", "alteracoes-maestro/alteracoes-core.js", "alteracoes-maestro/alteracoes-medida.js", "alteracoes-maestro/fonte-maestro.js", "marca/simbolo.png"];
for (const p of USADOS) { mkdirSync(dirname(join(SAIDA, p)), { recursive: true }); copyFileSync(join(d7, p), join(SAIDA, p)); }
copyFileSync(join(AQUI, "ligacao-navegador.mjs"), join(SAIDA, "assinatura-maestro/simulacao.mjs"));
// o banco vai como estado.json (lido do retrato pelo SQL do D4 em extrair-estado.mjs); nada de Postgres na página
execFileSync(process.execPath, [join(AQUI, "extrair-estado.mjs"), RETRATO, join(RETRATO, "estado.json")], { stdio: "inherit" });
for (const f of ["estado.json", "github.json", "config.json"]) copyFileSync(join(RETRATO, f), join(SAIDA, "assinatura-maestro/d8", f));

// 5. entrada: abre a tela de assinatura
const cfg = JSON.parse(readFileSync(join(RETRATO, "config.json"), "utf8"));
writeFileSync(join(SAIDA, "index.html"), `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Laboratório da assinatura do Maestro</title>
<meta name="claude:search" content="Laboratório de teste da assinatura do Maestro que roda inteiro no navegador. A pessoa aprova e autoriza uma alteração fictícia de botão com uma passkey de teste e acompanha os passos da publicação simulada.">
<style>body{margin:0;font:18px/1.5 system-ui,sans-serif;background:#0b1f4b;color:#fff;display:grid;place-items:center;min-height:100vh;text-align:center;padding:24px;box-sizing:border-box}a{display:inline-block;margin-top:18px;background:#fff;color:#0b1f4b;font-weight:700;padding:16px 28px;border-radius:12px;text-decoration:none}small{display:block;opacity:.75;margin-top:14px;font-size:15px}</style></head>
<body><main><h1 style="font-size:30px;margin:0 0 8px">Assinatura do Maestro · laboratório</h1>
<p>Tela do D7 @f1644d3 com a Central do D4 @${D4C}, rodando neste navegador. Piloto: botão Consultar #6B7280 → #1D4ED8, 40 → 48 px.</p>
<a href="assinatura-maestro/index.html">Abrir a assinatura</a>
<small>Dados e passkey fictícios. Nada é publicado de verdade. Recarregar a tela recomeça o piloto. Retrato de ${cfg.gerado_em.slice(0, 10)}.</small></main>
<script>setTimeout(()=>{location.href="assinatura-maestro/index.html"},1200)</script></body></html>
`);
console.log("página em", SAIDA);
