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
    try { sessionStorage.setItem(CHAVE, JSON.stringify({ id, texto: (q.get("texto") || "").slice(0, 2000), em: Date.now() })); } catch (_) {}
    q.delete("compartilhado"); q.delete("texto");
    history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash);
  }
  const pendente = () => { try { return JSON.parse(sessionStorage.getItem(CHAVE) || "null"); } catch (_) { return null; } };
  const guardarP = (p) => { try { sessionStorage.setItem(CHAVE, JSON.stringify(p)); } catch (_) {} };
  // I-3 (SOL v13, parecer do D5): o print é de quem estava no Estúdio quando ele chegou. Se chegou com a tela de
  // entrada aberta, ninguém é dono: depois do login a pessoa confirma que é dela (ou descarta). Vale por 10 minutos.
  const VALIDADE = 10 * 60 * 1000;
  const quem = () => { try { const v = window.SOL_VISUAL; return v.modo === "estudio" ? (v.pessoa && v.pessoa.id) || null : v.modo === "demonstracao" ? "demonstracao" : null; } catch (_) { return null; } };
  const chaveCache = (id) => new URL("compartilhado/" + id, new URL(CAPTURA, location.href)).href;
  function descartar(p) {
    try { sessionStorage.removeItem(CHAVE); } catch (_) {}
    tirarCartao();
    try { if (p && window.caches) caches.open("sol-compartilhado-v1").then((c) => c.delete(chaveCache(p.id))).catch(() => {}); } catch (_) {}
  }
  function entregar(p) {
    try { sessionStorage.removeItem(CHAVE); } catch (_) {}
    tirarCartao();
    if (window.EstudioPaineis && document.body.classList.contains("semdev")) window.EstudioPaineis.reabrir("dev");
    window.CapturaNoEstudio.abrir();
    const f = window.CapturaNoEstudio.quadro;
    if (f) f.src = CAPTURA + "?embutido=1&compartilhado=" + encodeURIComponent(p.id) + (p.texto ? "&texto=" + encodeURIComponent(p.texto) : "");
  }
  let cartao = null;
  function tirarCartao() { if (cartao) { cartao.remove(); cartao = null; } }
  function perguntar(p) {
    if (cartao) return;
    const min = Math.max(1, Math.round((Date.now() - (p.em || Date.now())) / 60000));
    cartao = document.createElement("div"); cartao.className = "ec-cartao"; cartao.setAttribute("role", "alertdialog"); cartao.setAttribute("aria-label", "Print compartilhado");
    cartao.innerHTML = `<b>Print compartilhado</b><p>Um print chegou pelo “Compartilhar” do Android há ${min} min, antes de você entrar. Ele é seu?</p>
      <div><button type="button" class="ec-sim">Sim, abrir na captura</button><button type="button" class="ec-nao">Não, descartar</button></div>`;
    document.body.appendChild(cartao);
    cartao.querySelector(".ec-sim").onclick = () => { const q = pendente(); if (q && q.id === p.id) { q.dono = quem(); entregar(q); } else tirarCartao(); };
    cartao.querySelector(".ec-nao").onclick = () => descartar(pendente() || p);
  }

  function tentar() {
    const p = pendente(); if (!p) { tirarCartao(); return true; }
    const login = document.getElementById("login");
    if (login && getComputedStyle(login).display !== "none") { tirarCartao(); return false; }   // ainda no login
    if (!document.getElementById("devp") || !window.CapturaNoEstudio) return false;        // conversa ainda não montada
    const atual = quem(); if (!atual) return false;
    if (Date.now() - (p.em || 0) > VALIDADE) { descartar(p); return true; }                // velho demais: não entrega a ninguém
    if (p.dono && p.dono !== atual) { descartar(p); return true; }                          // de outra pessoa: nunca
    if (p.dono === atual) { entregar(p); return true; }
    perguntar(p); return false;                                                             // chegou na tela de entrada: a pessoa confirma
  }
  function vigiar() {
    const p = pendente();
    if (p && p.dono === undefined) { p.dono = quem(); guardarP(p); }   // quem estava no Estúdio quando o print chegou (ou ninguém)
    if (!p || tentar()) return;
    const mo = new MutationObserver(() => { if (tentar()) mo.disconnect(); });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class"] });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", vigiar); else vigiar();
  window.EstudioCompartilhar = { pendente, tentar, descartar: () => descartar(pendente()) };
})();
