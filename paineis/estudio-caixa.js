/* Caixa de mensagem do Estúdio (D7, 22/12/2026): ocultar e mostrar, sem perder rascunho nem anexo.
 *
 *  - Ocultar só tira a caixa da frente (display); texto, anexos, destino e ditado continuam montados. Oculta, uma barra a traz de volta e
 *    diz se há rascunho ou anexo. A escolha fica neste aparelho (sol_…caixaOculta, pela mesma `guarda` do Estúdio).
 *  - Rascunho por pessoa e projeto: trocar de tela ou de projeto refazia a caixa e apagava o texto; os anexos seguiam para o projeto
 *    seguinte. Agora cada projeto guarda os seus.
 *  - Recarregar a página: o texto volta (sessionStorage, só nesta aba). Os bytes dos anexos não ficam gravados no aparelho, como no
 *    encaixe do D8: a página diz quais arquivos anexar de novo.
 *  - Enviou, o rascunho some. Sair apaga.
 */
(function () {
  "use strict";
  if (window.EstudioCaixa) return;
  const PREF = "sol_caixa_v1:", $ = (id) => document.getElementById(id);
  const g = (f, p) => { try { return f(); } catch (_) { return p; } };
  const pessoa = () => g(() => (demo ? "demonstracao" : pessoaJoana() || sessao.user.email), null) || "sessao";   // R-2: o mesmo id do envio
  const chaveDe = (proj) => PREF + pessoa() + ":" + proj;
  const anexos = new Map();               // chave → anexos pendentes do projeto (só memória)
  let campo = null, chave = null;         // a caixa na tela (o nó continua legível depois de sair da página) e de quem ela é

  function salvar() {
    if (!campo || !chave) return;
    const nomes = g(() => E.pendentes.map((p) => p.f.name), []), texto = campo.value;
    g(() => (texto.trim() || nomes.length ? sessionStorage.setItem(chave, JSON.stringify({ texto, anexos: nomes })) : sessionStorage.removeItem(chave)));
  }
  function guardarAtual() { if (!campo) return; salvar(); anexos.set(chave, E.pendentes); }
  function restaurar() {
    const t = $("txt"); if (!t || !E.projeto) { campo = null; return; }
    campo = t; chave = chaveDe(E.projeto.id);
    const minha = PREF + pessoa() + ":";   // rascunho de outra pessoa nesta aba (sessão expirada): entrou outra, apaga
    g(() => Object.keys(sessionStorage).filter((k) => k.startsWith(PREF) && !k.startsWith(minha)).forEach((k) => sessionStorage.removeItem(k)));
    const r = g(() => JSON.parse(sessionStorage.getItem(chave) || "null"), null);
    if (r && r.texto && !t.value) { t.value = r.texto; t.oninput && t.oninput(); }
    const faltam = ((r && r.anexos) || []).filter((n) => !E.pendentes.some((p) => p.f.name === n));
    if (faltam.length) aviso(`Seu rascunho voltou. Anexe de novo: ${faltam.join(", ")}.`, 9000);
    t.addEventListener("input", () => { salvar(); rotular(); });
  }
  /** o servidor aceitou: sai SÓ o que foi enviado, mesmo que a pessoa já esteja em outra tela, em outro projeto ou escrevendo a próxima */
  function enviado(proj, texto, arquivos = []) {
    const k = chaveDe(proj), resto = (l) => (l || []).filter((p) => !arquivos.includes(p.f));
    if (campo && k === chave) {
      if (campo.value.trim() === texto) { campo.value = ""; campo.style.height = "auto"; }
      E.pendentes = resto(E.pendentes); window.desenharPendentes(); salvar();
    } else {
      anexos.set(k, resto(anexos.get(k)));
      if (g(() => JSON.parse(sessionStorage.getItem(k)).texto.trim() === texto, false)) g(() => sessionStorage.removeItem(k));
    }
    rotular();
  }

  /** a caixa (ou o rascunho) deste projeto ainda tem este texto e estes anexos? */
  function contem(proj, texto, arquivos = []) {
    const k = chaveDe(proj), atual = campo && k === chave, lista = (atual ? E.pendentes : anexos.get(k)) || [];
    return (atual ? campo.value : g(() => JSON.parse(sessionStorage.getItem(k)).texto, "")).trim() === texto && arquivos.every((f) => lista.some((p) => p.f === f));
  }
  /** mensagem que não foi enviada volta para a caixa vazia do projeto aberto */
  function devolver(texto, arquivos = []) {
    if (!campo) return; campo.value = texto; E.pendentes.push(...arquivos.map((f) => ({ f, origem: "arquivo" }))); window.desenharPendentes(); mostrar(true); salvar();
  }

  /* ---------- ocultar e mostrar ---------- */
  const SETA = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  function rotular() {
    const b = $("btCaixa"), c = document.querySelector(".compor"); if (!b || !c) return;
    const oculta = c.classList.contains("cx-oculta"), n = g(() => E.pendentes.length, 0);
    const tem = [$("tMic") && $("tMic").classList.contains("grav") && "ditado ligado", $("txt") && $("txt").value.trim() && "rascunho guardado", n && (n === 1 ? "1 anexo" : n + " anexos")].filter(Boolean).join(" · ");
    const h = oculta ? SETA("M6 15l6-6 6 6") + `<span>Mostrar caixa de mensagem</span>${tem ? `<small>${tem}</small>` : ""}` : SETA("M6 9l6 6 6-6") + "<span>Ocultar</span>";
    if (b.cxHtml !== h) { b.cxHtml = h; b.innerHTML = h; }
    b.setAttribute("aria-expanded", String(!oculta)); b.setAttribute("aria-label", oculta ? "Mostrar caixa de mensagem" + (tem ? ": " + tem : "") : "Ocultar caixa de mensagem"); b.title = oculta ? "Mostrar a caixa de mensagem" : "Ocultar a caixa de mensagem (o rascunho e os anexos ficam)";
  }
  function aplicar(oculta) {
    const c = document.querySelector(".compor"), m = $("msgs"); if (!c) return;
    const fim = m && m.scrollHeight - m.scrollTop - m.clientHeight < 80;
    c.classList.toggle("cx-oculta", oculta); rotular();
    if (fim) m.scrollTop = m.scrollHeight;
    if (window.EstudioAvisos) EstudioAvisos.posicionar();
  }
  function ocultar() { guarda.pôr("caixaOculta", true); aplicar(true); }
  function mostrar(focar) { guarda.pôr("caixaOculta", false); aplicar(false); const t = $("txt"); if (t && t.oninput) t.oninput(); if (focar && t) t.focus(); }
  function montar() {
    const c = document.querySelector(".compor"); if (!c || $("btCaixa")) return;
    const b = document.createElement("button"); b.type = "button"; b.id = "btCaixa"; b.setAttribute("aria-controls", "caixaMsg");
    c.querySelector(".caixa").id = "caixaMsg"; c.prepend(b);
    b.onclick = () => (c.classList.contains("cx-oculta") ? mostrar(!matchMedia("(pointer:coarse)").matches) : ocultar());   // no tablet não abre o teclado sozinho
    if ($("tMic")) new MutationObserver(rotular).observe($("tMic"), { attributes: true, attributeFilter: ["class"] });   // oculta, a barra diz que o ditado continua ligado
    aplicar(guarda.ler("caixaOculta", false));
  }

  let ligada = false;   // iniciar() chama ligar(), antes de desenhar a conversa; o DOMContentLoaded é a garantia
  function embrulhar() {
    if (ligada || typeof window.telaConversa !== "function") return; ligada = true;
    const st = document.createElement("style");
    st.textContent = ".compor{position:relative}#btCaixa{position:absolute;right:20px;top:-15px;height:28px;display:inline-flex;align-items:center;gap:6px;padding:0 12px 0 8px;border-radius:14px;background:#fff;border:1px solid var(--borda);color:var(--marinho);font-family:inherit;font-weight:600;font-size:12.5px;line-height:1;cursor:pointer;z-index:6;box-shadow:0 2px 8px rgba(6,20,51,.10)}"
      + "#btCaixa svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round;flex:none}#btCaixa:hover{border-color:var(--azul)}#btCaixa:focus-visible{outline:3px solid #7fb0ff;outline-offset:2px}"
      + "#btCaixa small{font-weight:600;font-size:12.5px;color:var(--cinza)}.compor.cx-oculta{padding:8px 16px}.compor.cx-oculta>:not(#btCaixa){display:none!important}"
      + ".compor.cx-oculta #btCaixa{position:static;width:min(860px,100%);min-height:44px;height:auto;margin:0 auto;display:flex;justify-content:center;flex-wrap:wrap;font-size:14px;border-radius:12px;box-shadow:none;background:var(--claro)}"
      + "@media (pointer:coarse){#btCaixa{height:36px;top:-19px;border-radius:18px;padding:0 14px 0 10px}.compor:not(.cx-oculta) #btCaixa::after{content:\"\";position:absolute;inset:-4px}}";
    document.head.appendChild(st);
    const tela = window.telaConversa;
    window.telaConversa = function () {
      guardarAtual();
      if (E.projeto) { const k = chaveDe(E.projeto.id); if (k !== chave) E.pendentes = anexos.get(k) || []; }
      const r = tela.apply(this, arguments); restaurar(); montar(); return r;
    };
    const pend = window.desenharPendentes;
    window.desenharPendentes = function () { const r = $("pend") ? pend.apply(this, arguments) : undefined; if (campo && campo.isConnected) salvar(); rotular(); return r; };
    // rascunho que chega das ferramentas do D6: a pessoa precisa ver a caixa para conferir e enviar
    for (const ev of ["d6:rascunho", "captura:rascunho"]) document.addEventListener(ev, () => mostrar(false));
    addEventListener("pagehide", salvar);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", embrulhar); else embrulhar();
  /** Sair apaga tudo; sessão expirada guarda o texto nesta aba, preso à pessoa */
  function sair(expirou) { if (expirou) salvar(); campo = null; chave = null; anexos.clear(); if (!expirou) g(() => Object.keys(sessionStorage).filter((k) => k.startsWith(PREF)).forEach((k) => sessionStorage.removeItem(k))); }
  window.EstudioCaixa = { VERSAO: "1.1.0", ligar: embrulhar, ocultar, mostrar, enviado, contem, devolver, sair, rotular };
})();
