// Monta a prévia navegável (tela cheia, computador e tablet) num diretório à parte, SEM alterar o repositório.
// Junta: a versão integrada, o núcleo, a marca e — só para a aprovação visual do Renato — os painéis do D7
// tirados do commit FIXO 57d6a35, sem nenhuma mudança (SHA-256 conferido contra o objeto do git).
// Uso: node estudio-integrado/bin/montar-previa.mjs <diretório de saída>
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, copyFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const SAIDA = resolve(process.argv[2] || "/tmp/previa-estudio-integrado");
const D7 = { commit: "57d6a35", arquivos: ["paineis/estudio-paineis.js", "paineis/estudio-paineis.css"] };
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
for (const rel of D7.arquivos) {
  const conteudo = git("show", `${D7.commit}:${rel}`);
  const blob = git("rev-parse", `${D7.commit}:${rel}`).toString().trim();
  const confere = execFileSync("git", ["-C", RAIZ, "hash-object", "--stdin"], { input: conteudo }).toString().trim();   // o conteúdo é exatamente o do commit do D7
  if (blob !== confere) throw new Error("conteúdo do D7 diferente do commit " + D7.commit + ": " + rel);
  const para = join(SAIDA, rel); mkdirSync(dirname(para), { recursive: true }); writeFileSync(para, conteudo);
  procedencia.arquivos.push({ caminho: rel, origem: `D7 @ ${D7.commit} (sem mudança; blob ${blob})`, sha256: sha(conteudo) });
}
// página de entrada da prévia: leva direto à versão integrada
writeFileSync(join(SAIDA, "index.html"), `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Solutions · Estúdio — prévia da versão integrada</title><meta http-equiv="refresh" content="0; url=estudio-integrado/index.html"></head>
<body style="font-family:Segoe UI,Arial;padding:24px"><a href="estudio-integrado/index.html">Abrir a versão integrada</a> · <a href="estudio-integrado/index.html?paineis=d7">com os painéis móveis do D7 (prévia)</a></body></html>\n`);
writeFileSync(join(SAIDA, "PROCEDENCIA.json"), JSON.stringify(procedencia, null, 1) + "\n");
console.log(`prévia montada em ${SAIDA} (${procedencia.arquivos.length} arquivos; D7 ${D7.commit} conferido)`);
