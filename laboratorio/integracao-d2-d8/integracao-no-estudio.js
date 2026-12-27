/* Laboratório D2–D8 dentro do Estúdio: acrescenta um item ao menu, no mesmo molde das outras pontes. NÃO está no index.html:
   só a rota de prévia do servir.mjs inclui esta linha. Sem rede, sem gravação; fora de localhost não faz nada. */
(function () {
  "use strict";
  if (window.IntegracaoD2D8 || !["localhost", "127.0.0.1"].includes(location.hostname)) return;
  const ROTULO = "Laboratório D2–D8";
  /* global MENU, VISTAS, I, E, desenharMenu */
  function ligar() {
    if (typeof MENU === "undefined" || typeof VISTAS === "undefined") return false;
    if (!MENU.some((m) => m[0] === "lab-d2-d8")) {
      const i = MENU.findIndex((m) => m[0] === "dev");
      MENU.splice(i < 0 ? MENU.length : i + 1, 0, ["lab-d2-d8", ROTULO]);
    }
    if (typeof I === "object" && I) I["lab-d2-d8"] = '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/>';
    VISTAS["lab-d2-d8"] = (v) => {
      v.innerHTML = `<iframe title="${ROTULO}" src="laboratorio/integracao-d2-d8/index.html" style="border:0;width:100%;height:calc(100dvh - 96px);min-height:520px;display:block;border-radius:14px"></iframe>`;
    };
    try { if (typeof E === "object" && E && E.projetos) desenharMenu(); } catch (_) { /* o menu se desenha ao entrar */ }
    return true;
  }
  if (!ligar()) document.addEventListener("DOMContentLoaded", ligar);
  window.IntegracaoD2D8 = { versao: "1" };
})();
