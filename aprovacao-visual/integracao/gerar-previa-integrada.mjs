// Gera a PRÉVIA INTEGRADA da Demanda nº 20: Solutions Estúdio (SOL v11 do main, com os painéis móveis do D7)
// + a ferramenta de prévia e aprovação visual do D6 dentro do painel "Prévia e desenvolvimento".
// Não altera nenhum arquivo de outro desenvolvedor: lê o Estúdio e os painéis do ramo do D7 (git show) e escreve
// uma página nova só dentro de aprovacao-visual/. Modo demonstração, dados fictícios, nada é gravado no banco.
//
// Uso:  node aprovacao-visual/integracao/gerar-previa-integrada.mjs                 → aprovacao-visual/previa-integrada/index.html
//       node aprovacao-visual/integracao/gerar-previa-integrada.mjs --pacote <pasta> → pasta autônoma (para publicar a prévia)
//       --ref <ramo>   ramo base (padrão origin/main = SOL v11; antes: origin/claude/d7-paineis-estudio)
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdirSync, copyFileSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const D6 = join(AQUI, "..");
const RAIZ = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: AQUI }).toString().trim();
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const REF = arg("--ref", "origin/main");   // SOL v11 (painéis do D7 já no main)
const pacote = arg("--pacote", null);
const git = (...a) => execFileSync("git", a, { cwd: RAIZ, maxBuffer: 64 << 20 });
const doRamo = (f) => git("show", `${REF}:${f}`);
const commitD7 = git("rev-parse", "--short", REF).toString().trim();

let html = doRamo("index.html").toString("utf8");
if (!html.includes("paineis/estudio-paineis.js")) throw new Error(`o index.html de ${REF} não tem os painéis do D7 integrados`);
const css = doRamo("paineis/estudio-paineis.css").toString("utf8"), js = doRamo("paineis/estudio-paineis.js").toString("utf8");
const troca = (de, para) => { if (!html.includes(de)) throw new Error("âncora não encontrada: " + de); html = html.replace(de, para); };

// 1) painéis do D7 embutidos (cópia gerada, idêntica ao ramo do D7; a fonte continua sendo o ramo dele)
troca('<link rel="stylesheet" href="paineis/estudio-paineis.css">', `<style>/* paineis/estudio-paineis.css — ${REF} @${commitD7} (gerado, não editar aqui) */\n${css}</style>`);
troca('<script src="paineis/estudio-paineis.js"></script>', `<script>/* paineis/estudio-paineis.js — ${REF} @${commitD7} (gerado, não editar aqui) */\n${js.replace(/<\/script/gi, "<\\/script")}</script>`);
// 2) caminhos dos recursos do Estúdio
const pre = pacote ? "" : "../../";
if (pre) html = html.replace(/(src|href)="(marca\/|ia\/|conta\.js|homologacao\.html|oauth-consent\.html)/g, `$1="${pre}$2`);
// 3) ponte do D6 + entrada automática no modo demonstração
const ponte = pacote ? "d6-no-estudio.js" : "../integracao/d6-no-estudio.js";
const alvo = pacote ? "d6/index.html" : "../prototipo/index.html";
troca("</body>", `<script src="${ponte}" data-d6="${alvo}"></script>
<script>
/* PRÉVIA INTEGRADA da Demanda nº 20 (D6 + painéis do D7). Não é o Estúdio publicado: modo demonstração, dados fictícios,
   nada é gravado no banco. Aprovação visual é separada da publicação. */
(function () {
  const q = new URLSearchParams(location.search);
  document.getElementById("lDemo").click();
  if (window.EstudioPaineis) EstudioPaineis.iniciar({ usuario: "demonstracao" });
  setTimeout(() => { if (q.get("d6") !== "0") D6NoEstudio.abrir(); window.aviso && aviso("Prévia integrada: a aba “Marcar alterações” abre a aprovação visual dentro do painel móvel. Arraste as divisórias para redimensionar.", 9000); }, 500);
})();
</script>
</body>`);
troca("<title>Solutions · Estúdio de Desenvolvimento</title>", "<title>Solutions · Estúdio · Prévia integrada da aprovação visual (Demanda 20)</title>");
const aviso = `<!-- GERADO por aprovacao-visual/integracao/gerar-previa-integrada.mjs a partir de ${REF} @${commitD7}. Não editar à mão. -->\n`;
html = html.replace("<!DOCTYPE html>", "<!DOCTYPE html>\n" + aviso);

if (!pacote) {
  const saida = join(D6, "previa-integrada/index.html"); mkdirSync(dirname(saida), { recursive: true }); writeFileSync(saida, html);
  console.log("aprovacao-visual/previa-integrada/index.html  (Estúdio de " + REF + " @" + commitD7 + ")");
} else {
  const pôr = (rel, buf) => { mkdirSync(dirname(join(pacote, rel)), { recursive: true }); writeFileSync(join(pacote, rel), buf); };
  for (const f of ["marca/simbolo.png", "marca/solutions.png", "conta.js", "ia/cliente-ia-solutions.js"]) pôr(f, doRamo(f));
  pôr("index.html", html);
  pôr("d6-no-estudio.js", readFileSync(join(AQUI, "d6-no-estudio.js")));
  for (const f of ["aprovacao-core.js", "dados-ficticios.js"]) pôr("d6/" + f, readFileSync(join(D6, "prototipo", f)));
  pôr("d6/index.html", readFileSync(join(D6, "prototipo/index.html"), "utf8").replaceAll("../../marca/", "../marca/"));
  console.log(pacote + "/index.html");
}
