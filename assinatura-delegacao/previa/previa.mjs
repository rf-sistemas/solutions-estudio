// D7 · prévia: dados e digital simulados. Nenhuma chamada de rede e nenhuma passkey.
import { criarSimulada, CENAS } from "./simulada.mjs"; import { criarFluxo } from "../fluxo.mjs"; import { montarTela } from "../tela.mjs";
const s = document.getElementById("cena"), dg = document.getElementById("digital"); let tela = null, responder = null;
s.innerHTML = CENAS.map(([k, t]) => `<option value="${k}">${t}</option>`).join("");
const fechar = (ok) => { const r = responder; responder = null; dg.close(); r?.(ok); };
dg.addEventListener("click", (e) => { const b = e.target.closest("[data-r]"); if (b) fechar(b.dataset.r === "1"); }); dg.addEventListener("cancel", (e) => { e.preventDefault(); fechar(false); });
const assinar = () => new Promise((ok, no) => { responder = (v) => (v ? ok({ simulada: true }) : no(Object.assign(new Error("cancelada"), { name: "NotAllowedError" }))); dg.showModal(); });
function abrir() {
  const c = CENAS.some(([k]) => k === location.hash.slice(1)) ? location.hash.slice(1) : "vazia"; s.value = c; tela?.parar();
  const velho = document.getElementById("tela"), novo = velho.cloneNode(false); velho.replaceWith(novo); tela = montarTela(novo, { fluxo: criarFluxo({ porta: criarSimulada(c), assinar }) });
}
s.onchange = () => { history.replaceState(null, "", "#" + s.value); abrir(); }; addEventListener("hashchange", abrir); abrir();
