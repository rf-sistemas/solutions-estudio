/* Formatação das respostas da Joana (D7, 22/12/2026): **negrito**, *itálico*, `código`, listas e títulos aparecem formatados, sem os sinais.
 *
 * O texto registrado NÃO muda: os sinais continuam no documento, ocultos (.ef-sinal), e textContent continua igual ao da cadeia do D4.
 * É por ele que a conversa do D5, a medição do D7 e o painel do D6 comparam a resposta inteira.
 * Durante a resposta progressiva, um ** ainda sem par já vale como negrito: o sinal não pisca na tela.
 * Vale só para as bolhas da Joana. Tudo é criado como texto (nunca HTML). Desligar: tirar a linha deste script.
 */
(function () {
  "use strict";
  if (window.EstudioFormatacao) return;
  // código | negrito | itálico; "2 * 3 * 4" e "a*b" não são itálico
  const RE = /(`)([^`\n]+)`|(\*\*)(?=\S)([^\n]*?[^\s*]\*?)\*\*(?!\*)|(?<![\p{L}\p{N}*\\])(\*)(?=[^\s*])([^*\n]*[^\s*])\*(?![\p{L}\p{N}*])/gu;
  const RE_TAG = /\b[A-Z]{3} v\d+\b/g;    // o mesmo destaque de versão que o Estúdio já faz em bolha()
  const no = (tag, cls) => { const x = document.createElement(tag); if (cls) x.className = cls; return x; };
  const sinal = (t) => { const s = no("span", "ef-sinal"); s.textContent = t; return s; };

  function texto(pai, t) {
    let i = 0; for (const m of t.matchAll(RE_TAG)) { pai.append(t.slice(i, m.index)); const s = no("span", "tag"); s.textContent = m[0]; pai.append(s); i = m.index + m[0].length; }
    if (i < t.length) pai.append(t.slice(i));
  }
  function trecho(pai, t, aberto) {
    let i = 0;
    for (const m of t.matchAll(RE)) {
      texto(pai, t.slice(i, m.index)); i = m.index + m[0].length;
      const s = m[1] || m[3] || m[5], dentro = m[2] ?? m[4] ?? m[6], el = no(m[1] ? "code" : m[3] ? "strong" : "em");
      if (m[1]) el.textContent = dentro; else trecho(el, dentro, false);
      pai.append(sinal(s), el, sinal(s));
    }
    const resto = t.slice(i), k = aberto ? /^(.*?)(\*\*)(?=\S|$)(.*?)(\*?)$/s.exec(resto) : null;
    if (!k) { const meio = aberto && /[^*]?\*$/.test(resto); texto(pai, meio ? resto.slice(0, -1) : resto); if (meio) pai.append(sinal("*")); return; }   // metade de um ** chegando
    texto(pai, k[1]); const el = no("strong"); texto(el, k[3]); pai.append(sinal(k[2]), el); if (k[4]) pai.append(sinal(k[4]));
  }
  /** texto → fragmento com o MESMO textContent. aberto = a resposta ainda está chegando (só a última linha pode ter sinal sem par) */
  function montar(t, aberto) {
    const f = document.createDocumentFragment(), linhas = String(t).split("\n");
    linhas.forEach((l, n) => {
      const m = /^(\s*)([-*•] +|#{1,6} +)(?=\S)(.*)$/.exec(l), ult = aberto && n === linhas.length - 1;
      if (m) {
        const el = no("span", m[2][0] === "#" ? "ef-titulo" : "ef-item");
        el.append(m[1], sinal(m[2])); trecho(el, m[3], ult); f.append(el);
      } else trecho(f, l, ult);
      if (n < linhas.length - 1) f.append("\n");
    });
    return f;
  }
  /** texto para copiar: o que se lê na tela, com "- " nas listas */
  function limpo(t) {
    const d = no("div"); d.append(montar(t, false));
    d.querySelectorAll(".ef-sinal").forEach((s) => { if (s.parentNode.classList.contains("ef-item") && s === s.parentNode.querySelector(".ef-sinal")) s.textContent = "- "; else s.remove(); });
    return d.textContent;
  }
  function aplicar(corpo) {
    const t = corpo.textContent; if (corpo.efTexto === t && corpo.efNo === corpo.firstChild) return;   // já formatado
    corpo.replaceChildren(montar(t, corpo.dataset.alvo !== undefined && (corpo.dataset.alvo !== t || !!corpo.closest(".ec-escrevendo"))));
    corpo.efTexto = t; corpo.efNo = corpo.firstChild;
    const c = corpo.closest(".m").querySelector(".cop"); if (c) c.onclick = () => copiar(limpo(corpo.textContent));
  }
  const JOANA = "#fio .m.joana > .corpo";
  function ligar() {
    const st = no("style");
    st.textContent = ".ef-sinal{display:none}#fio .m.joana .ef-titulo{font-weight:700}#fio .m.joana .ef-item{display:inline-block;width:100%;box-sizing:border-box;padding-left:16px;position:relative}"
      + "#fio .m.joana .ef-item::before{content:\"•\";position:absolute;left:3px}#fio .m.joana code{font:.92em ui-monospace,Consolas,monospace;background:rgba(10,42,107,.08);border-radius:4px;padding:1px 4px;overflow-wrap:anywhere}";
    document.head.appendChild(st);
    new MutationObserver((muts) => {
      const alvos = new Set();
      for (const m of muts) {
        if (m.target.nodeType === 1 && m.target.matches(JOANA)) alvos.add(m.target);
        else for (const n of m.addedNodes) if (n.nodeType === 1 && n.matches(".m.joana")) { const c = n.querySelector(":scope > .corpo"); if (c) alvos.add(c); }
      }
      alvos.forEach(aplicar);
    }).observe(document.body, { childList: true, subtree: true });
    document.querySelectorAll(JOANA).forEach(aplicar);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ligar); else ligar();
  window.EstudioFormatacao = { VERSAO: "1.0.0", montar, limpo };
})();
