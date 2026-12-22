/*
 * D6 dentro do Solutions Estúdio (Demanda nº 20, etapa 2) — ponte SEM alterar arquivos de outros desenvolvedores.
 * Coloca a aba "Marcar alterações" no painel "Prévia e desenvolvimento" (o painel #devp, que os painéis do D7
 * já tornam móvel, redimensionável e ocultável) e abre ali a ferramenta do D6 (iframe, ?embutido=1).
 * A imagem marcada, o texto e o áudio enviados no D6 aparecem como mensagem na conversa do Estúdio.
 *
 * Uso (só na prévia integrada, gerada por gerar-previa-integrada.mjs):
 *   <script src="…/d6-no-estudio.js" data-d6="caminho/do/prototipo/index.html"></script>
 * Reversão: tirar a linha do <script>. Nada do Estúdio é recriado: a aba e o quadro ficam numa camada própria.
 * Aprovação visual continua separada da publicação: este arquivo não chama nada de publicar.
 */
(function () {
  "use strict";
  const eu = document.currentScript;
  const SRC = (eu && eu.dataset.d6) || "d6/index.html";
  const PROD = !!(eu && eu.dataset.produtividade === "1");   // etapa 7: liga a produtividade (lupa, numeração, atalhos…) na marcação
  const PREC = eu && /^[12]$/.test(eu.dataset.precisao || "") ? eu.dataset.precisao : "";         // SOL20-BOTAO-01: liga a leitura precisa e o pedido de esclarecimento
  // C-1 (parecer D5 4761702): só decide quem está em data-revisores (ex.: data-revisores="renato.couto"); os demais logados marcam e comentam
  const REVISORES = String((eu && eu.dataset.revisores) || "").split(",").map((t) => t.trim()).filter(Boolean);
  const papelDe = (u) => (u && REVISORES.includes(String(u)) ? "revisor" : "desenvolvedor");
  const ORIGEM = "sol-d6";
  let quadro = null, ativo = false, pronto = false, fila = [];

  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // origem fixa: o D6 é servido pelo mesmo site do Estúdio. "*" só no arquivo local (file://, origem "null").
  const ALVO = location.protocol !== "file:" && location.origin && location.origin !== "null" ? location.origin : "*";
  const enviar = (m) => { if (!quadro) return; if (!pronto) { fila.push(m); return; } quadro.contentWindow.postMessage({ destino: ORIGEM, ...m }, ALVO); };

  function criarQuadro() {
    const c = document.createElement("div");
    c.className = "d6-quadro"; c.hidden = true;
    c.innerHTML = `<iframe title="Prévia e aprovação visual (D6)" src="${esc(SRC)}?embutido=1${PROD ? "&produtividade=1" : ""}${PREC ? "&precisao=" + PREC : ""}" allow="microphone; fullscreen" allowfullscreen></iframe>`;
    return c;
  }
  function estilo() {
    if ($("d6-estilo")) return;
    const s = document.createElement("style"); s.id = "d6-estilo";
    s.textContent = `.d6-quadro{flex:1;min-height:0;display:flex}.d6-quadro[hidden]{display:none}.d6-quadro iframe{flex:1;width:100%;border:0;background:var(--fundo,#eef2f8)}
      body.d6-ativo #devc{display:none}#abas [data-a="d6"]{white-space:nowrap}body.ep-ativo #abas{padding-right:88px}
      .m .d6-anexo{display:block;max-width:100%;max-height:220px;border-radius:10px;margin-top:8px;border:1px solid rgba(255,255,255,.35);cursor:zoom-in}
      .m audio.d6-audio{display:block;width:100%;margin-top:8px}.m .d6-sel{font-size:11px;opacity:.75;margin-top:4px;word-break:break-all}`;
    document.head.appendChild(s);
  }
  function mostrar(sim) {
    ativo = sim; document.body.classList.toggle("d6-ativo", sim);
    const devp = $("devp"); if (!devp) return;
    if (!quadro) quadro = criarQuadro().querySelector("iframe");
    const caixa = quadro.parentNode; if (caixa.parentNode !== devp) devp.appendChild(caixa);
    caixa.hidden = !sim;
    const ab = $("abas"); if (ab) ab.querySelectorAll("button").forEach((b) => b.classList.toggle("at", sim ? b.dataset.a === "d6" : b.classList.contains("at") && b.dataset.a !== "d6"));
    if (sim) { document.body.classList.remove("semdev"); enviar({ tipo: "ferramentas", ligado: true }); }
  }
  function garantirAba() {
    const ab = $("abas"); if (!ab || ab.querySelector('[data-a="d6"]')) return;
    const b = document.createElement("button"); b.dataset.a = "d6"; b.type = "button"; b.textContent = "Marcar alterações";
    b.title = "Marcar a prévia, comparar versões e aprovar ou pedir ajustes (D6)";
    ab.insertBefore(b, ab.firstChild);   // primeira aba: fica à vista mesmo com o painel estreito
    b.addEventListener("click", (e) => { e.stopPropagation(); mostrar(true); });
    // as outras abas do Estúdio voltam ao conteúdo dele
    ab.addEventListener("click", (e) => { const o = e.target.closest("button"); if (o && o.dataset.a !== "d6" && o.dataset.a !== "fechar") mostrar(false); });
    if (ativo) mostrar(true);
  }
  // mensagem do D6 → conversa do Estúdio (usa a bolha do próprio Estúdio; sem ela, cria uma igual)
  function naConversa(d) {
    const texto = (d.texto ? d.texto : d.imagem ? "Imagem marcada" : "Áudio") + (d.rotulo ? ` · ${d.rotulo}` : "") + " (Prévia e aprovação visual)";
    let el = null;
    if (typeof window.bolha === "function") el = window.bolha("cliente", texto);
    else { const fio = $("fio"); if (!fio) return; el = document.createElement("div"); el.className = "m c"; el.textContent = texto; fio.appendChild(el); }
    el.classList.add("d6-msg"); el.dataset.d6 = d.mensagem || "";
    if (d.imagem) { const im = document.createElement("img"); im.className = "d6-anexo"; im.alt = "imagem marcada"; im.src = d.imagem; el.appendChild(im); }
    if (d.audio) { const au = document.createElement("audio"); au.className = "d6-audio"; au.controls = true; au.src = d.audio; el.appendChild(au); }
    if (d.hash_marcada) { const h = document.createElement("div"); h.className = "d6-sel"; h.textContent = d.hash_marcada; el.appendChild(h); }
    const msgs = $("msgs"); if (msgs) msgs.scrollTop = 1e9;
  }
  window.addEventListener("message", (e) => {
    if (!quadro || e.source !== quadro.contentWindow || (ALVO !== "*" && e.origin !== ALVO)) return;
    const m = e.data || {}; if (m.origem !== ORIGEM) return;
    if (m.tipo === "pronto") { pronto = true; const f = fila; fila = []; f.forEach(enviar); if (ativo) enviar({ tipo: "ferramentas", ligado: true }); }
    if (m.tipo === "mensagem") naConversa(m.dados || {});
    if (m.tipo === "decisao" && typeof window.aviso === "function") window.aviso(`Decisão visual registrada (${m.dados.decisao.replace("_", " ")}). Não publica: publicar continua com o Renato.`);
    document.dispatchEvent(new CustomEvent("d6:" + m.tipo, { detail: m.dados }));
  });
  function iniciar() { estilo(); garantirAba(); new MutationObserver(() => { garantirAba(); if (ativo && quadro && $("devp") && quadro.parentNode.parentNode !== $("devp")) mostrar(true); }).observe(document.body, { childList: true, subtree: true }); }
  window.D6NoEstudio = { abrir: () => mostrar(true), fechar: () => mostrar(false), enviar, papelDe, get quadro() { return quadro; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
