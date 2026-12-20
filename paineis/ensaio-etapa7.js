// Solutions Estúdio · ENSAIO da etapa 7 do D6 (produtividade no tablet e notebook) — D7, ramo claude/d7-etapa7-integracao.
// PROVISÓRIO: a prévia do D6 (8066033) liga a produtividade só com ?produtividade=1 e ainda não tem ponte para o Estúdio.
// Até chegar o pacote definitivo do D6 (ponte + patch curto, como nas etapas 5 e 6), este arquivo só acrescenta
// "&produtividade=1" ao endereço da aba "Marcar alterações". Não altera nenhum arquivo do D6.
// Quando o pacote definitivo chegar: tirar a linha do <script> deste arquivo e aplicar o patch do D6.
(function () {
  "use strict";
  const ALVO = /aprovacao-visual\/prototipo\/index\.html\?embutido=1/;
  function ajustar(f) {
    const s = f.getAttribute("src") || "";
    if (ALVO.test(s) && !/[?&]produtividade=1/.test(s)) f.setAttribute("src", s + "&produtividade=1");
  }
  function varrer() { document.querySelectorAll("iframe").forEach(ajustar); }
  const ligar = () => { varrer(); new MutationObserver(varrer).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] }); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ligar); else ligar();
  window.EnsaioEtapa7 = { ligado: true };
})();
