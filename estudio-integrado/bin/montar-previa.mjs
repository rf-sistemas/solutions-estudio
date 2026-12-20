// Monta a prévia navegável (tela cheia, computador e tablet) num diretório à parte, SEM alterar o repositório.
// Junta: a versão integrada, o núcleo, a marca, os painéis do D7 como publicados na SOL v11 (main @418354e; conferido
// que são os mesmos bytes do 57d6a35) e as ferramentas do D6 (código definitivo @1922bd5 = a8471a0: marcação, navegar e capturar, print compartilhado no Android), sem nenhuma mudança (blob do git conferido).
// Uso: node estudio-integrado/bin/montar-previa.mjs <diretório de saída>
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, copyFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const SAIDA = resolve(process.argv[2] || "/tmp/previa-estudio-integrado");
const ALHEIOS = [   // componentes de outros desenvolvedores: copiados sem mudar um byte, de commits fixos
  { dono: "D7 (SOL v11)", commit: "418354e", igual_a: "57d6a35", arquivos: ["paineis/estudio-paineis.js", "paineis/estudio-paineis.css"] },
  { dono: "D6 (código definitivo)", commit: "1922bd5", igual_a: "a8471a0", arquivos: ["aprovacao-visual/prototipo/index.html", "aprovacao-visual/prototipo/aprovacao-core.js", "aprovacao-visual/prototipo/dados-ficticios.js",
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
// página de entrada da prévia (para a aprovação visual do Renato)
copyFileSync(join(RAIZ, "estudio-integrado/previa/entrada.html"), join(SAIDA, "index.html"));
writeFileSync(join(SAIDA, "PROCEDENCIA.json"), JSON.stringify(procedencia, null, 1) + "\n");
console.log(`prévia montada em ${SAIDA} (${procedencia.arquivos.length} arquivos; D7 418354e = 57d6a35 e D6 1922bd5 = a8471a0 conferidos)`);
