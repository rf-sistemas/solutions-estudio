// Solutions Estúdio · receber print pelo "Compartilhar" do Android (SOL v12, Demanda 20, D7).
// 1) Registra o service worker da raiz (sw.js), que SÓ trata o POST do share_target do manifest.webmanifest.
// 2) Quando o Estúdio abre com ?compartilhado=<id> (vindo do sw.js), guarda o pedido até o login terminar e,
//    com a conversa aberta, abre a aba "Navegar e capturar" (D6) já com o print, que segue para o recorte.
// Não chama servidor, não grava no banco, não publica. Reversão: tirar a linha do <script> e trocar o sw.js (LEIA-ME).
(function () {
  "use strict";
  const CHAVE = "sol_compartilhado_pendente";
  const eu = document.currentScript;
  const CAPTURA = (eu && eu.dataset.captura) || "aprovacao-visual/captura/index.html";
  const seguro = location.protocol === "https:" || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const SW = eu && eu.dataset.sw;   // só o index.html oficial registra (a prévia não leva data-sw)
  // só a janela principal registra: dentro de um quadro isolado (sandbox) o navegador proíbe até ler navigator.serviceWorker
  if (SW && seguro && window.top === window) { try { navigator.serviceWorker.register(SW).catch(() => {}); } catch (_) {} }

  // guarda o pedido e tira o parâmetro do endereço (recarregar não repete)
  const q = new URLSearchParams(location.search), id = q.get("compartilhado");
  if (id && /^[a-z0-9]{1,40}$/i.test(id)) {
    try { sessionStorage.setItem(CHAVE, JSON.stringify({ id, texto: (q.get("texto") || "").slice(0, 2000) })); } catch (_) {}
    q.delete("compartilhado"); q.delete("texto");
    history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash);
  }
  const pendente = () => { try { return JSON.parse(sessionStorage.getItem(CHAVE) || "null"); } catch (_) { return null; } };

  function tentar() {
    const p = pendente(); if (!p) return true;
    const login = document.getElementById("login");
    if (login && getComputedStyle(login).display !== "none") return false;          // ainda no login
    if (!document.getElementById("devp") || !window.CapturaNoEstudio) return false; // conversa ainda não montada
    try { sessionStorage.removeItem(CHAVE); } catch (_) {}
    if (window.EstudioPaineis && document.body.classList.contains("semdev")) window.EstudioPaineis.reabrir("dev");
    window.CapturaNoEstudio.abrir();
    const f = window.CapturaNoEstudio.quadro;
    if (f) f.src = CAPTURA + "?embutido=1&compartilhado=" + encodeURIComponent(p.id) + (p.texto ? "&texto=" + encodeURIComponent(p.texto) : "");
    return true;
  }
  function vigiar() {
    if (!pendente() || tentar()) return;
    const mo = new MutationObserver(() => { if (tentar()) mo.disconnect(); });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class"] });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", vigiar); else vigiar();
  window.EstudioCompartilhar = { pendente, tentar };
})();
