// Solutions Estúdio · D-5 (SOL v14, parecer do D5 36fc512): os avisos não cobrem os controles.
// O aviso (#aviso) ficava no rodapé, por cima da barra da caixa de texto (microfone, galeria, IA e metade do Enviar).
// Agora ele aparece logo ACIMA da caixa de texto; sem a caixa na tela (tela cheia do sistema, celular com o teclado),
// aparece no alto, abaixo da faixa de cima. Ele também deixa passar o toque (pointer-events: none): nunca bloqueia nada.
// Só posiciona o nó que já existe; não muda o texto nem o tempo. Reversão: tirar a linha do <script>.
(function () {
  "use strict";
  const MARGEM = 10;
  function visivel(el) { if (!el) return null; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight ? r : null; }
  function posicionar() {
    const a = document.getElementById("aviso"); if (!a || a.style.display === "none" || !a.style.display) return;
    const por = (o) => { for (const k in o) if (a.style[k] !== o[k]) a.style[k] = o[k]; };   // só muda o que mudou (sem laço com o observador)
    por({ pointerEvents: "none" });
    const caixa = visivel(document.querySelector(".caixa"));
    if (caixa && caixa.top > 120) {   // acima da caixa de texto, centrado nela
      por({ top: "auto", bottom: Math.round(innerHeight - caixa.top + MARGEM) + "px", left: Math.round(caixa.left + caixa.width / 2) + "px", maxWidth: Math.round(Math.max(260, caixa.width)) + "px" });
    } else {                           // sem caixa: no alto, abaixo da faixa da tela cheia ou do cabeçalho
      const topo = visivel(document.querySelector(".em-faixa")) || visivel(document.querySelector("header.top"));
      por({ bottom: "auto", top: Math.round((topo ? topo.bottom : 0) + MARGEM) + "px", left: "50%", maxWidth: "92vw" });
    }
  }
  function ligar() {
    const a = document.getElementById("aviso"); if (!a) return;
    new MutationObserver(posicionar).observe(a, { attributes: true, attributeFilter: ["style"], childList: true, characterData: true, subtree: true });
    addEventListener("resize", posicionar);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ligar); else ligar();
  window.EstudioAvisos = { posicionar };
})();
