// Gera a PRÉVIA navegável dos painéis a partir do index.html ATUAL do Estúdio, sem alterá-lo.
// A prévia abre direto no modo demonstração (dados de exemplo, nada é gravado) com o componente ligado.
// Uso: node paineis/gerar-previa.mjs                 → paineis/previa.html (servir a raiz do repositório e abrir /paineis/previa.html)
//      node paineis/gerar-previa.mjs --pacote <pasta> → pasta autônoma (index.html + marca/ + scripts) para publicar a prévia
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, cpSync } from "node:fs";
import { join, dirname } from "node:path";

const RAIZ = new URL("../", import.meta.url).pathname;
const i = process.argv.indexOf("--pacote"), pacote = i > 0 ? process.argv[i + 1] : null;
const pre = pacote ? "" : "../";
let html = readFileSync(join(RAIZ, "index.html"), "utf8");

const injetar = (antes, texto) => { if (!html.includes(antes)) throw new Error("âncora não encontrada: " + antes); html = html.replace(antes, texto + antes); };
const integrado = html.includes("paineis/estudio-paineis.js");   // depois da integração (SOL v10) o index.html já carrega o componente
// 1) estilo do componente (depois do estilo do Estúdio)
if (!integrado) injetar("</head>", `<link rel="stylesheet" href="${pre}paineis/estudio-paineis.css">\n`);
// 2) caminhos relativos dos recursos do Estúdio
if (pre) html = html.replace(/(src|href|data-d6|data-captura|data-comparacao|data-demandas|data-acompanhamento|data-comunicacao)="(marca\/|ia\/|conta\.js|homologacao\.html|oauth-consent\.html|paineis\/|aprovacao-visual\/|estudio-integrado\/|coordenacao-estudio\/)/g, `$1="${pre}$2`);
// a prévia não é instalável nem registra service worker (isso só vale no endereço oficial)
html = html.replace(/<link rel="manifest"[^>]*>\n?/, "").replace(' data-sw="sw.js"', "");
// 3) componente + entrada automática no modo demonstração (só na prévia)
injetar("</body>", `${integrado ? "" : `<script src="${pre}paineis/estudio-paineis.js"></script>\n`}<script>
/* PRÉVIA da Demanda 20 (D7): não é o Estúdio publicado. Modo demonstração, dados de exemplo, nada é gravado no banco. */
(function () {
  const u = (new URLSearchParams(location.search).get("usuario") || "renato.couto").replace(/[^a-z0-9._-]/gi, "").slice(0, 40) || "renato.couto";
  document.getElementById("lDemo").click();
  EstudioPaineis.iniciar({ usuario: u });
  // SOL v18, só na prévia: no modo demonstração o Estúdio não lê a Central; o quadro do Acompanhamento abre com o exemplo FICTÍCIO
  // dos testes do D6 (marcado "Dados fictícios" no próprio quadro). No Estúdio publicado a linha é a mesma e a leitura é ao vivo.
  new MutationObserver(() => document.querySelectorAll('iframe[src*="acompanhamento/index.html?modo=estudio"]').forEach((f) => { f.src = f.getAttribute("src").replace("?modo=estudio", "?modo=previa&fonte=ficticio"); }))
    .observe(document.body, { childList: true, subtree: true });
  setTimeout(() => window.aviso && aviso("Prévia da SOL v18 (candidata): monitoramento operacional no Acompanhamento D1–D8 (oito cartões, cinco situações, Resumo para a Joana; nesta prévia com os DADOS FICTÍCIOS dos testes do D6), Central Hoje 2.3 (Alt+H) e demandas visuais (Alt+J). Sessões manuais ficam pendentes até o D1 e o D4. Modo demonstração.", 10000), 400);
})();
</script>
`);
html = html.replace("<title>Solutions · Estúdio de Desenvolvimento</title>", "<title>Solutions · Estúdio · Prévia da SOL v18 (candidata): monitoramento operacional D1–D8</title>");

if (!pacote) { writeFileSync(join(RAIZ, "paineis/previa.html"), html); console.log("paineis/previa.html"); }
else {
  const cp = (rel) => { mkdirSync(dirname(join(pacote, rel)), { recursive: true }); copyFileSync(join(RAIZ, rel), join(pacote, rel)); };
  ["marca/simbolo.png", "marca/solutions.png", "conta.js", "ia/cliente-ia-solutions.js", "paineis/estudio-paineis.css", "paineis/estudio-paineis.js", "paineis/estudio-visual.js", "paineis/estudio-compartilhar.js", "paineis/estudio-modos.js", "paineis/estudio-modos.css", "paineis/estudio-rascunho.js", "paineis/estudio-avisos.js", "paineis/estudio-aprovacao.js"].forEach(cp);
  for (const d of ["prototipo", "captura", "integracao", "ditado", "comparacao", "anexos", "produtividade"]) cpSync(join(RAIZ, "aprovacao-visual", d), join(pacote, "aprovacao-visual", d), { recursive: true });   // ferramentas do D6 (SOL v12)
  writeFileSync(join(pacote, "index.html"), html); console.log(pacote + "/index.html");
}
