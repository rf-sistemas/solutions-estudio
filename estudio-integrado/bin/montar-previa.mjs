// Monta a prévia navegável (tela cheia, computador e tablet) num diretório à parte, SEM alterar o repositório.
// Junta: a versão integrada, o núcleo, a marca, os painéis do D7 como publicados na SOL v11 (main @418354e; conferido
// que são os mesmos bytes do 57d6a35), as ferramentas do D6 (etapa 6 @a5df514: marcação, navegar e capturar, print do Android e o
// pacote de anexos sol.anexos-d6/1; os arquivos que não mudaram desde 1922bd5 são conferidos) e, para o canal da Joana (?canal=d4),
// os módulos do D4 @9835cf8 (os .ts só sem as anotações de tipo), o PGlite 0.6.3 (npm, sem mudança) e o banco v4 do laboratório
// exportado por canal-d4/bin/banco-laboratorio.sh. Nada de outro desenvolvedor é alterado (blob do git conferido).
// Uso: node estudio-integrado/bin/montar-previa.mjs <diretório de saída>
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, copyFileSync, readdirSync, statSync, rmSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { extrair } from "../canal-d4/alheios.mjs";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const SAIDA = resolve(process.argv[2] || "/tmp/previa-estudio-integrado");
const ALHEIOS = [   // componentes de outros desenvolvedores: copiados sem mudar um byte, de commits fixos
  { dono: "D7 (SOL v11)", commit: "418354e", igual_a: "57d6a35", arquivos: ["paineis/estudio-paineis.js", "paineis/estudio-paineis.css"] },
  { dono: "D6 (etapa 6: integridade dos anexos)", commit: "a5df514", arquivos: ["aprovacao-visual/anexos/integridade-anexos.js","aprovacao-visual/prototipo/index.html", "aprovacao-visual/prototipo/aprovacao-core.js", "aprovacao-visual/prototipo/dados-ficticios.js",
    "aprovacao-visual/integracao/d6-no-estudio.js", "aprovacao-visual/integracao/adaptador-d8.js",
    "aprovacao-visual/captura/index.html", "aprovacao-visual/captura/captura-core.js", "aprovacao-visual/captura/captura-tela.js", "aprovacao-visual/captura/captura-no-estudio.js",
    "aprovacao-visual/captura/manifest.webmanifest", "aprovacao-visual/captura/sw-compartilhar.js", "aprovacao-visual/captura/icones/icone-192.png", "aprovacao-visual/captura/icones/icone-512.png",
    "aprovacao-visual/captura/sistema-exemplo/index.html", "aprovacao-visual/captura/sistema-exemplo/clientes.html", "aprovacao-visual/captura/sistema-exemplo/agenda.html", "aprovacao-visual/captura/sistema-exemplo/estilo.css"] },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const git = (...a) => execFileSync("git", ["-C", RAIZ, ...a]);
const procedencia = { gerado_em: new Date().toISOString(), base: git("rev-parse", "HEAD").toString().trim(), arquivos: [] };
function copiar(rel) {
  const de = join(RAIZ, rel), para = join(SAIDA, rel); mkdirSync(dirname(para), { recursive: true }); copyFileSync(de, para);
  procedencia.arquivos.push({ caminho: rel, origem: "ramo atual", sha256: sha(readFileSync(de)) });
}
for (const f of readdirSync(join(RAIZ, "estudio-integrado"))) { const p = join("estudio-integrado", f); if (statSync(join(RAIZ, p)).isFile()) copiar(p); }
for (const f of readdirSync(join(RAIZ, "estudio-integrado/canal-d4"))) { const p = join("estudio-integrado/canal-d4", f); if (statSync(join(RAIZ, p)).isFile() && /\.(m?js)$/.test(f) && f !== "alheios.mjs") copiar(p); }
copiar("estudio-integral/prototipo/fluxo-core.js");
copiar("marca/simbolo.png"); copiar("marca/solutions.png");
for (const C of ALHEIOS) for (const rel of C.arquivos) {
  const conteudo = git("show", `${C.commit}:${rel}`);
  const blob = git("rev-parse", `${C.commit}:${rel}`).toString().trim();
  const confere = execFileSync("git", ["-C", RAIZ, "hash-object", "--stdin"], { input: conteudo }).toString().trim();   // o conteúdo é exatamente o do commit do dono
  if (blob !== confere) throw new Error(`conteúdo diferente do commit ${C.commit}: ${rel}`);
  if (C.igual_a && git("rev-parse", `${C.igual_a}:${rel}`).toString().trim() !== blob) throw new Error(`${rel} mudou entre ${C.igual_a} e ${C.commit}`);
  const para = join(SAIDA, rel); mkdirSync(dirname(para), { recursive: true }); writeFileSync(para, conteudo);
  procedencia.arquivos.push({ caminho: rel, origem: `${C.dono} @ ${C.commit} (sem mudança; blob ${blob})`, sha256: sha(conteudo) });
}
// canal da Joana (?canal=d4): módulos do D4 (sem os tipos), PGlite (npm 0.6.3, sem mudança) e o banco v4 do laboratório
const C4 = join(RAIZ, "estudio-integrado/canal-d4");
for (const x of extrair(join(SAIDA, "estudio-integrado/canal-d4/d4"))) if (x.caminho.startsWith("joana-estudio-d4/")) procedencia.arquivos.push({ ...x, caminho: "estudio-integrado/canal-d4/d4/" + x.caminho });
rmSync(join(SAIDA, "estudio-integrado/canal-d4/d4/aprovacao-visual"), { recursive: true, force: true });   // o D6 já vem acima, no caminho dele
const PGL = join(C4, "node_modules/@electric-sql/pglite"), versao = JSON.parse(readFileSync(join(PGL, "package.json"))).version;
if (versao !== "0.6.3") throw new Error("PGlite " + versao + " (esperado 0.6.3): rode npm ci em canal-d4");
const pgl = ["index.js", ...readdirSync(join(PGL, "dist")).filter((f) => /^chunk-.*\.js$/.test(f)), "pglite.wasm", "pglite.data", "initdb.wasm", "pgcrypto.tar.gz", "contrib/pgcrypto.js"];
for (const f of pgl) { const de = join(PGL, "dist", f), para = join(SAIDA, "estudio-integrado/canal-d4/vendor/pglite", f); mkdirSync(dirname(para), { recursive: true }); copyFileSync(de, para);
  procedencia.arquivos.push({ caminho: "estudio-integrado/canal-d4/vendor/pglite/" + f, origem: "npm @electric-sql/pglite@0.6.3 (sem mudança)", sha256: sha(readFileSync(de)) }); }
const sqlb = join(C4, ".banco/banco-v4-previa.sql");
if (!existsSync(sqlb)) throw new Error("falta .banco/banco-v4-previa.sql: rode canal-d4/bin/rodar-testes.sh (ou banco-laboratorio.sh)");
mkdirSync(join(SAIDA, "estudio-integrado/canal-d4/banco"), { recursive: true }); copyFileSync(sqlb, join(SAIDA, "estudio-integrado/canal-d4/banco/banco-v4-previa.sql"));
procedencia.arquivos.push({ caminho: "estudio-integrado/canal-d4/banco/banco-v4-previa.sql", origem: "exportado do Postgres 16 descartável (cadeia ORDEM.txt + d4_joana_estudio.sql @9835cf8 + semente fictícia + limpeza-previa.sql)", sha256: sha(readFileSync(sqlb)) });
// página de entrada da prévia (para a aprovação visual do Renato)
copyFileSync(join(RAIZ, "estudio-integrado/previa/entrada.html"), join(SAIDA, "index.html"));
writeFileSync(join(SAIDA, "PROCEDENCIA.json"), JSON.stringify(procedencia, null, 1) + "\n");
console.log(`prévia montada em ${SAIDA} (${procedencia.arquivos.length} arquivos; D7 418354e = 57d6a35, D6 a5df514 e D4 9835cf8 conferidos)`);
