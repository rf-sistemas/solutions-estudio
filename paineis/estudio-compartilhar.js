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
  // I-3 (SOL v13) + D-2 (SOL v14, parecer do D5 36fc512): o print é de quem estava no Estúdio quando ele chegou.
  // Se chegou sem ninguém conectado (tela de entrada, aba nova), NÃO tem dono e é descartado na hora: ninguém
  // o recebe depois do login, nem confirmando. Vale por 10 minutos e só para o dono.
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
  const AVISAR = "sol_print_descartado";
  function tirarCartao() { const c = document.querySelector(".ec-cartao"); if (c) c.remove(); }
  function avisarDescarte() {
    try { if (!sessionStorage.getItem(AVISAR) || typeof window.aviso !== "function") return; sessionStorage.removeItem(AVISAR); } catch (_) { return; }
    window.aviso("Um print chegou pelo “Compartilhar” sem ninguém conectado e foi descartado por segurança. Com o Estúdio aberto e conectado, compartilhe de novo.", 10000);
  }

  function tentar() {
    const p = pendente();
    if (!p) {   // nada pendente: só falta avisar do descarte (D-2), depois do login
      if (!(() => { try { return sessionStorage.getItem(AVISAR); } catch (_) { return null; } })()) return true;
      const l = document.getElementById("login"); if (l && getComputedStyle(l).display === "none" && document.getElementById("devp")) { avisarDescarte(); return true; } return false;
    }
    const login = document.getElementById("login");
    if (login && getComputedStyle(login).display !== "none") { tirarCartao(); return false; }   // ainda no login
    if (!document.getElementById("devp") || !window.CapturaNoEstudio) return false;        // conversa ainda não montada
    const atual = quem(); if (!atual) return false;
    if (Date.now() - (p.em || 0) > VALIDADE) { descartar(p); return true; }                // velho demais: não entrega a ninguém
    if (p.dono && p.dono !== atual) { descartar(p); return true; }                          // de outra pessoa: nunca
    if (p.dono === atual) { entregar(p); return true; }
    descartar(p); return true;                                                              // sem dono: nunca (D-2)
  }
  function vigiar() {
    const p = pendente();
    if (p && p.dono === undefined) { p.dono = quem(); guardarP(p); }   // quem estava no Estúdio quando o print chegou (ou ninguém)
    if (p && !p.dono) { descartar(p); try { sessionStorage.setItem(AVISAR, "1"); } catch (_) {} }   // D-2: sem dono identificado, descarta já
    if (tentar()) return;
    const mo = new MutationObserver(() => { if (tentar()) mo.disconnect(); });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class"] });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", vigiar); else vigiar();
  window.EstudioCompartilhar = { pendente, tentar, descartar: () => descartar(pendente()) };
})();
