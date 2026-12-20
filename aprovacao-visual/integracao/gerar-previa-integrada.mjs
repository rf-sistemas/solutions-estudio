// Gera a PRÉVIA INTEGRADA da Demanda nº 20: Solutions Estúdio (SOL v11 do main, com os painéis móveis do D7)
// + a ferramenta de prévia e aprovação visual do D6 dentro do painel "Prévia e desenvolvimento".
// Não altera nenhum arquivo de outro desenvolvedor: lê o Estúdio e os painéis do ramo do D7 (git show) e escreve
// uma página nova só dentro de aprovacao-visual/. Modo demonstração, dados fictícios, nada é gravado no banco.
//
// Uso:  node aprovacao-visual/integracao/gerar-previa-integrada.mjs                 → aprovacao-visual/previa-integrada/index.html
//       node aprovacao-visual/integracao/gerar-previa-integrada.mjs --pacote <pasta> → pasta autônoma (para publicar a prévia)
//       --ref <ramo>   ramo base (padrão origin/main = SOL v11; antes: origin/claude/d7-paineis-estudio)
//       --sem-captura  sem a aba "Navegar e capturar" da etapa 4 (reproduz a prévia da etapa 3)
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
const CAPTURA = !process.argv.includes("--sem-captura");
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
const capPonte = pacote ? "captura/captura-no-estudio.js" : "../captura/captura-no-estudio.js";
const capAlvo = pacote ? "captura/index.html" : "../captura/index.html";
const capSite = pacote ? "captura/sistema-exemplo/index.html" : "../captura/sistema-exemplo/index.html";
const capTag = CAPTURA ? `\n<script src="${capPonte}" data-captura="${capAlvo}"></script>` : "";
// etapa 4: um projeto FICTÍCIO a mais na demonstração (Sistema Exemplo), sem prévia pronta, para mostrar
// o "Abrir o sistema publicado" abrindo dentro do Estúdio. O Sistema MR e os demais projetos não são tocados.
const capDemo = CAPTURA ? `
  if (q.get("captura") !== "0") {
    const exe = { id: "exe", sigla: "EX", nome: "Sistema Exemplo (fictício)", codigo: "EXE", versao: 12, sub: "sistema fictício da etapa 4", cor: "linear-gradient(135deg,#0f5132,#19b97a)",
      repo: "(fictício)", arquivo: "index.html", site: new URL("${capSite}", location.href).href, ordem: 2, ativo: true };
    DEMO.dados.projetos.push(exe);
    setTimeout(() => { E.projetos.push(exe); desenharMenu(); E.projeto = exe; E.aba = "previa"; ir("conversa"); }, 300);
  }` : "";
troca("</body>", `<script src="${ponte}" data-d6="${alvo}"></script>${capTag}
<script>
/* PRÉVIA INTEGRADA da Demanda nº 20 (D6 + painéis do D7). Não é o Estúdio publicado: modo demonstração, dados fictícios,
   nada é gravado no banco. Aprovação visual é separada da publicação. */
(function () {
  const q = new URLSearchParams(location.search);
  document.getElementById("lDemo").click();${capDemo}
  if (window.EstudioPaineis) EstudioPaineis.iniciar({ usuario: "demonstracao" });
  setTimeout(() => { if (q.get("d6") !== "0" && q.get("aba") !== "previa") D6NoEstudio.abrir(); window.aviso && aviso("Prévia integrada: a aba “Marcar alterações” abre a aprovação visual dentro do painel móvel. Arraste as divisórias para redimensionar.", 9000); }, 500);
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
  if (CAPTURA) {
    for (const f of ["captura-core.js", "captura-tela.js", "captura-no-estudio.js", "sistema-exemplo/index.html", "sistema-exemplo/clientes.html", "sistema-exemplo/agenda.html", "sistema-exemplo/estilo.css"]) pôr("captura/" + f, readFileSync(join(D6, "captura", f)));
    // no pacote o D6 fica em d6/: a captura aponta para lá
    pôr("captura/index.html", readFileSync(join(D6, "captura/index.html"), "utf8").replaceAll("../prototipo/", "../d6/").replaceAll("../../marca/", "../marca/"));
  }
  console.log(pacote + "/index.html");
}
