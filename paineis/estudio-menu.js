/* Menu da mensagem na conversa com a Joana (D4, 30/12/2026). Pedido do Renato, 30/12, 09h31: a função que ele circulou no app do Claude.
 *
 * Segurar a mensagem (tablet) ou o botão direito / "⋯" (notebook) abre: Responder · Copiar · Selecionar texto · Excluir mensagem.
 *  - Responder: a mensagem escolhida aparece acima da caixa; no envio, o texto leva na frente UMA linha com formato fixo:
 *        [Em resposta a Joana, 29/12 às 19:35, DEM-20261229-XXXXXXXX#20: “trecho”]
 *    A tela mostra essa linha como citação. SÓ APARECE com data-responder="1" na linha deste script: enquanto a função da Joana não separar
 *    a citação da fala, um "sim" ou uma ordem citada poderia ser lida como fala nova da pessoa.
 *  - Copiar: só o texto da mensagem (sem a citação).
 *  - Selecionar texto: abre o texto numa janela, onde o segurar volta a ser a seleção do próprio aparelho.
 *  - Excluir: tira a mensagem DESTA tela, neste aparelho, com confirmação e "Desfazer". Nada é apagado no servidor e nenhuma ordem é desfeita.
 *    Fica guardado só o número da mensagem ("sol_ocultas_v1:<pessoa>"), nunca o texto.
 * Não fala com o servidor. Desligar: tirar a linha deste script do index.html.
 */
(function () {
  "use strict";
  if (window.EstudioMenu) return;
  const VERSAO = "1.0.0", SEGURAR_MS = 450, FOLGA_PX = 10, TRECHO = 160, MAX_OCULTAS = 2000, PREF = "sol_ocultas_v1:";
  const RESPONDER = !!document.currentScript && document.currentScript.dataset.responder === "1";
  const CIT = /^\[Em resposta a ([^,\]\n]{1,60})(?:, (\d\d\/\d\d às \d\d:\d\d))?, (DEM-\d{8}-[0-9A-Z]{8}#\d+): “([^”\n]*)”\]\s*/;
  const $ = (id) => document.getElementById(id), g = (f, p) => { try { return f(); } catch (_) { return p; } };
  const pessoa = () => g(() => pessoaJoana(), null) || "sessao", projeto = () => g(() => E.projeto.id, null);
  const idDe = (m) => m.dataset.minhaId || m.dataset.joanaId || "";
  const bolhaDe = (id) => [...document.querySelectorAll("#fio > .m")].find((m) => idDe(m) === id);
  const semCitacao = (t) => String(t || "").replace(CIT, "");
  const canalJoana = () => g(() => joanaAqui() && SolCanalJoana.decidir({ ia: E.ia, projeto: projeto(), token: sessao.access_token })?.canal === "joana", false);
  function textoDe(m) {
    const c = m.querySelector(":scope > .corpo"); if (!c) return "";
    const t = c.dataset.alvo ?? c.textContent;
    return m.classList.contains("joana") && window.EstudioFormatacao ? EstudioFormatacao.limpo(t) : semCitacao(t);
  }
  const quando = (t) => {
    if (!Number.isFinite(Date.parse(t || ""))) return "";
    const p = Object.fromEntries(new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Bahia", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return `${p.day}/${p.month} às ${p.hour}:${p.minute}`;
  };
  const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; if (tag === "button") x.type = "button"; return x; };
  const icone = (d) => { const s = el("span", "mn-ic"); s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`; return s; };
  const ICONES = { responder: '<path d="M10 8V4L3 11l7 7v-4.5c5 0 8.5 1.6 11 5.5-1-6-4.5-10-11-11z"/>', copiar: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
    selecionar: '<path d="M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M8 9h8M8 12h8M8 15h5"/>', excluir: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
    mostrar: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>', mais: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>' };

  /* ---------- excluir da tela ---------- */
  let reserva = null;   // só se o aparelho recusar a gravação
  const ocultas = () => reserva || g(() => JSON.parse(localStorage.getItem(PREF + pessoa()) || "[]"), null) || [];
  function gravar(l) { l = l.slice(-MAX_OCULTAS); try { localStorage.setItem(PREF + pessoa(), JSON.stringify(l)); reserva = null; } catch (_) { reserva = l; } arrumar(); }
  const ocultar = (id) => gravar([...ocultas().filter((x) => x !== id), id]);
  const restaurar = (id) => gravar(id ? ocultas().filter((x) => x !== id) : []);
  /** as que estão fora desta conversa, nesta tela. A opção de trazer de volta só existe quando há alguma */
  const excluidasAqui = () => [...document.querySelectorAll("#fio > .mn-excluida")].map(idDe);
  function mostrarExcluidas() { const l = new Set(excluidasAqui()); $("mnDesfazer")?.remove(); gravar(ocultas().filter((x) => !l.has(x))); aviso(l.size === 1 ? "A mensagem voltou para a sua tela." : `${l.size} mensagens voltaram para a sua tela.`); }
  function confirmarExclusao(m) {
    const id = idDe(m);
    abrirCaixa("Excluir esta mensagem?", (cx, fechar) => {
      cx.append(el("p", "", "Ela sai da sua tela neste aparelho. O registro continua guardado, e a Joana ainda se lembra dela."),
        el("p", "", "Se a mensagem deu uma ordem, a ordem continua valendo. Para parar o trabalho, peça à Joana."));
      const a = el("div", "mn-acoes"), n = el("button", "bt l", "Cancelar"), s = el("button", "bt mn-perigo", "Excluir");
      n.onclick = fechar; s.onclick = () => { fechar(); ocultar(id); desfazer(id); };
      a.append(n, s); cx.append(a); return n;
    });
  }
  let relogioD = null;
  function desfazer(id) {
    $("mnDesfazer")?.remove(); clearTimeout(relogioD);
    const d = el("div"), b = el("button", "", "Desfazer"); d.id = "mnDesfazer"; d.setAttribute("role", "status"); d.append(el("span", "", "Mensagem excluída da sua tela."), b);
    const quem = pessoa(); b.onclick = () => { d.remove(); if (pessoa() === quem) restaurar(id); };
    document.body.append(d); relogioD = setTimeout(() => d.remove(), 10000);
  }

  /* ---------- responder ---------- */
  const respostas = new Map();   // pessoa|projeto → { id, autor, em, trecho }
  const chave = (p = projeto()) => pessoa() + "|" + p;
  const linhaDe = (r) => `[Em resposta a ${r.autor}${r.em ? ", " + r.em : ""}, ${r.id}: “${r.trecho}”]\n\n`;
  function responder(m) {
    if (!canalJoana()) return aviso("Responder funciona na conversa com a Joana. Escolha Joana ou Automático na caixa.", 6000);
    const id = idDe(m), t = textoDe(m).replace(/[“”]/g, '"').replace(/\s+/g, " ").trim() || "(anexo)", letras = [...t];
    const em = m.dataset.em || g(() => EstudioJoana.mensagens().find((x) => x.id === id).em, "");
    const autor = m.classList.contains("joana") ? "Joana" : (m.querySelector(".q")?.textContent || "").replace(/[,\]\n]/g, " ").trim().slice(0, 60) || "Você";
    respostas.set(chave(), { id, autor, em: quando(em), trecho: letras.length > TRECHO ? letras.slice(0, TRECHO).join("").trimEnd() + "…" : t });
    if (window.EstudioCaixa) EstudioCaixa.mostrar(); barra(); $("txt")?.focus();
  }
  function barra() {
    const cx = document.querySelector(".compor .caixa"); if (!cx) return;
    let r = respostas.get(chave()); if (r && g(() => fechadasJoana.has(r.id.split("#")[0]), false)) { respostas.delete(chave()); r = null; }   // "+ Nova": a conversa citada ficou para trás
    let b = cx.querySelector(":scope > .mn-barra"); if (!r) { b?.remove(); return; }
    if (b && b.dataset.id === r.id) return; b?.remove();
    b = el("div", "mn-barra"); b.dataset.id = r.id; const t = el("div", "mn-cit"), x = el("button", "mn-x", "×");
    t.append(el("b", "", "Respondendo a " + r.autor + (r.em ? " · " + r.em : "")), el("span", "", r.trecho));
    x.setAttribute("aria-label", "Não responder a esta mensagem"); x.onclick = () => { respostas.delete(chave()); barra(); }; b.append(t, x); cx.prepend(b);
  }
  /** a citação entra só no envio; a caixa, o rascunho e o "devolver" continuam com o texto que a pessoa escreveu */
  function ligarEnvio() {
    const mandar = window.mandarJoana, C = window.EstudioCaixa; if (typeof mandar !== "function" || !C) return;
    window.mandarJoana = function (a) { const r = !a.antiga && respostas.get(chave(a.proj)); return mandar.call(this, r ? { ...a, t: linhaDe(r) + a.t } : a); };
    const { enviado, contem, devolver } = C;
    C.enviado = (proj, texto, arqs) => {
      const m = CIT.exec(texto || ""); if (m && respostas.get(chave(proj))?.id === m[3]) { respostas.delete(chave(proj)); barra(); }
      return enviado(proj, m ? semCitacao(texto) : texto, arqs);
    };
    C.contem = (proj, texto, arqs) => contem(proj, semCitacao(texto), arqs);
    C.devolver = (texto, arqs) => { const m = CIT.exec(texto || ""); if (m) respostas.set(chave(), { autor: m[1], em: m[2] || "", id: m[3], trecho: m[4] }); devolver(semCitacao(texto), arqs); barra(); };
  }
  /** mostra a linha da citação como citação. O texto da bolha (textContent) não muda: é por ele que o histórico e o envio se reconhecem */
  function citar(m) {
    const c = m.querySelector(":scope > .corpo"), t = c && c.textContent, x = t && CIT.exec(t); if (!x || c.querySelector(".mn-linha")) return;
    const l = el("span", "mn-linha", x[0]); c.replaceChildren(l, t.slice(x[0].length));
    const b = el("button", "mn-cit"); b.append(el("b", "", x[1] + (x[2] ? " · " + x[2] : "")), el("span", "", x[4]));
    b.setAttribute("aria-label", `Ir para a mensagem citada, de ${x[1]}`);
    b.onclick = () => { const o = bolhaDe(x[3]); if (!o || !o.getClientRects().length) return aviso("A mensagem citada não está nesta tela."); o.scrollIntoView({ block: "center", behavior: "smooth" }); o.classList.add("mn-achada"); setTimeout(() => o.classList.remove("mn-achada"), 1800); };
    c.before(b); const cop = m.querySelector(":scope > .cop"); if (cop) cop.onclick = () => copiar(textoDe(m));
  }

  /* ---------- selecionar ---------- */
  function abrirCaixa(titulo, montar) {
    $("mnCaixa")?.remove(); const antes = document.activeElement, f = el("div"), cx = el("div", "mn-janela"); f.id = "mnCaixa";
    cx.setAttribute("role", "dialog"); cx.setAttribute("aria-modal", "true"); cx.setAttribute("aria-label", titulo);
    const fechar = () => { f.remove(); document.removeEventListener("keydown", tecla, true); g(() => antes.focus({ preventScroll: true })); };
    const tecla = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); fechar(); }
      if (e.key === "Tab") { const l = [...cx.querySelectorAll("button,[tabindex]")], i = l.indexOf(document.activeElement); e.preventDefault(); l[(i + (e.shiftKey ? -1 : 1) + l.length) % l.length].focus(); }
    };
    let fora = false; f.onpointerdown = (e) => { fora = e.target === f; }; f.onclick = (e) => { if (e.target === f && fora) fechar(); };   // arrastar a seleção do texto até fora não fecha
    document.addEventListener("keydown", tecla, true);
    cx.append(el("h3", "", titulo)); const foco = montar(cx, fechar); f.append(cx); document.body.append(f); foco?.focus();
  }
  function selecionar(m) {
    const texto = textoDe(m);
    abrirCaixa("Selecionar texto", (cx, fechar) => {
      const t = el("div", "mn-texto", texto), a = el("div", "mn-acoes"), tudo = el("button", "bt l", "Selecionar tudo"), cop = el("button", "bt l", "Copiar"), f = el("button", "bt c", "Fechar"); t.tabIndex = 0;
      let parte = "";   // no tablet, tocar no botão pode desfazer a seleção antes do clique
      const sel = () => { const s = getSelection(); return s && s.rangeCount && t.contains(s.anchorNode) && t.contains(s.focusNode) ? s.toString() : ""; };
      cop.onpointerdown = () => { parte = sel(); }; cop.onclick = () => { copiar(parte || sel() || texto); parte = ""; };
      tudo.onclick = () => getSelection().selectAllChildren(t); f.onclick = fechar;
      a.append(tudo, cop, f); cx.append(el("p", "mn-dica", "Segure uma palavra e arraste para escolher o trecho."), t, a); return t;
    });
  }

  /* ---------- o menu ---------- */
  let aberto = null;
  function fecharMenu(devolver) { if (!aberto) return; const a = aberto; aberto = null; a.fundo.remove(); a.m.classList.remove("mn-alvo"); if (devolver) g(() => a.antes.focus({ preventScroll: true })); }
  function abrirMenu(m, x, y) {
    if (aberto || !m.isConnected) return; const n = excluidasAqui().length, id = idDe(m), fundo = el("div"), menu = el("div", "mn-menu"); fundo.id = "mnFundo"; menu.setAttribute("role", "menu"); menu.setAttribute("aria-label", "Opções da mensagem");
    const itens = [RESPONDER && id && ["responder", "Responder", responder], ["copiar", "Copiar", (b) => copiar(textoDe(b))], ["selecionar", "Selecionar texto", selecionar], id && ["excluir", "Excluir mensagem", confirmarExclusao],
      n && ["mostrar", n === 1 ? "Mostrar a excluída" : `Mostrar as ${n} excluídas`, mostrarExcluidas]].filter(Boolean);
    for (const [k, nome, fazer] of itens) { const b = el("button", "mn-item mn-" + k); b.setAttribute("role", "menuitem"); b.append(icone(ICONES[k]), el("span", "", nome)); b.onclick = () => { fecharMenu(true); fazer(m); }; menu.append(b); }
    aberto = { m, fundo, antes: document.activeElement }; m.classList.add("mn-alvo"); fundo.append(menu); document.body.append(fundo);
    const r = menu.getBoundingClientRect(), limite = (v, tam, max) => Math.max(8, Math.min(v, max - tam - 8));
    menu.style.left = limite(x, r.width, innerWidth) + "px"; menu.style.top = limite(y + 8 + r.height > innerHeight ? y - r.height - 8 : y + 8, r.height, innerHeight) + "px";
    // fecha no clique, o último evento do toque: fechando no pointerdown, o clique do mesmo toque caía no que estava embaixo (D8, 30/12)
    fundo.onclick = (e) => { if (e.target === fundo) fecharMenu(true); };
    fundo.oncontextmenu = (e) => { e.preventDefault(); if (e.target === fundo && e.pointerType === "mouse") fecharMenu(true); };
    menu.onkeydown = (e) => {
      const l = [...menu.children], i = l.indexOf(document.activeElement), vai = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: -1 }[e.key];
      if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); fecharMenu(true); } else if (vai !== undefined) { e.preventDefault(); l.at(vai % l.length).focus(); }
    };
    menu.firstElementChild.focus({ preventScroll: true });
  }
  const alvo = (e) => { const m = e.target.closest && e.target.closest("#fio > .m"); return m && !m.matches(".pensa,.registro-joana,[data-envio]") && !e.target.closest(".ee-estado") && m.querySelector(":scope > .corpo")?.textContent ? m : null; };
  let toque = null, engolir = 0;
  const largar = () => { if (toque) clearTimeout(toque.t); toque = null; };
  function ligarToque() {
    document.addEventListener("pointerdown", (e) => {
      largar(); engolir = 0; if (e.pointerType === "mouse" || !e.isPrimary) return; const m = alvo(e); if (!m) return;
      toque = { x: e.clientX, y: e.clientY, t: setTimeout(() => { const { x, y } = toque; toque = null; engolir = Date.now(); abrirMenu(m, x, y); }, SEGURAR_MS) };
    }, true);
    document.addEventListener("pointermove", (e) => { if (toque && Math.hypot(e.clientX - toque.x, e.clientY - toque.y) > FOLGA_PX) largar(); }, true);
    for (const ev of ["pointerup", "pointercancel", "scroll"]) document.addEventListener(ev, largar, true);
    // o soltar do dedo que abriu o menu não pode valer como toque em nada, nem numa opção que tenha aberto embaixo dele (tela baixa). O toque de escolher começa com outro pointerdown; o teclado tem detail 0
    document.addEventListener("click", (e) => { if (engolir && e.detail && Date.now() - engolir < 5000) { e.preventDefault(); e.stopPropagation(); } engolir = 0; }, true);
    document.addEventListener("contextmenu", (e) => {
      const m = alvo(e); if (!m) return; const dedo = matchMedia("(pointer:coarse)").matches || e.pointerType === "touch";
      if (!dedo && (String(getSelection() || "").trim() || e.target.closest("a[href]"))) return;   // no notebook, com um trecho já selecionado ou sobre um link, vale o menu do navegador
      e.preventDefault(); if (dedo) { if (toque) { largar(); engolir = Date.now(); } } abrirMenu(m, e.clientX, e.clientY);
    });
  }

  /* ---------- acompanha a conversa ---------- */
  function arrumar() {
    const fora = new Set(ocultas());
    for (const m of document.querySelectorAll("#fio > .m")) {
      const id = idDe(m), some = !!id && fora.has(id); if (m.classList.contains("mn-excluida") !== some) m.classList.toggle("mn-excluida", some);
      if (m.classList.contains("c")) citar(m);
      if (!m.matches(".pensa,.registro-joana,[data-envio]") && !m.querySelector(":scope > .mn-mais")) {
        const b = el("button", "mn-mais"); b.title = "Mais opções"; b.setAttribute("aria-label", "Mais opções da mensagem"); b.append(icone(ICONES.mais));
        b.onclick = () => { const r = b.getBoundingClientRect(); abrirMenu(m, r.left, r.bottom - 4); }; m.append(b);
      }
    }
    barra();
  }
  function ligar() {
    const st = el("style");
    st.textContent = `#fio>.m.mn-excluida{display:none!important}.mn-linha{display:none}.mn-ic svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;display:block}
#mnFundo{position:fixed;inset:0;z-index:65;touch-action:none}.mn-menu{position:fixed;min-width:230px;background:#fff;border:1px solid var(--borda);border-radius:18px;padding:8px;box-shadow:0 14px 40px rgba(6,20,51,.24);display:flex;flex-direction:column}
.mn-item{display:flex;align-items:center;gap:14px;min-height:48px;padding:0 14px;border-radius:12px;font-size:16px;color:var(--texto);text-align:left}.mn-item:hover,.mn-item:focus-visible{background:var(--claro);outline:0}.mn-item.mn-excluir{color:#b3261e}
.m.mn-alvo{box-shadow:0 0 0 3px #7fb0ff}.m.mn-achada{box-shadow:0 0 0 3px #7fb0ff}
.mn-mais{position:absolute;top:6px;right:34px;opacity:0;padding:4px;border-radius:6px;color:var(--cinza)}.mn-mais svg{width:18px;height:18px;stroke-width:3}.m.c>.mn-mais{color:#cfe0ff}.m:hover>.mn-mais,.mn-mais:focus-visible{opacity:1}
.mn-cit{display:block;width:100%;text-align:left;border-left:3px solid #7fb0ff;border-radius:6px;padding:6px 10px;font-size:13.5px;line-height:1.4;background:rgba(127,176,255,.16);color:inherit;white-space:normal}.mn-cit b,.mn-cit span{display:block}.mn-cit span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.m>.mn-cit{margin:4px 0 8px;min-height:44px}.mn-barra{display:flex;align-items:center;gap:6px;margin-bottom:6px}.mn-barra .mn-cit{flex:1;min-width:0;background:var(--claro)}.mn-x{flex:none;width:44px;height:44px;border-radius:10px;font-size:22px;color:var(--cinza)}
#mnCaixa{position:fixed;inset:0;z-index:66;background:rgba(6,20,51,.5);display:grid;place-items:center;padding:14px}.mn-janela{background:#fff;border-radius:18px;padding:20px;width:min(560px,100%);max-height:88vh;display:flex;flex-direction:column;gap:12px;font-size:15px;line-height:1.5}
.mn-janela h3{color:var(--marinho);font-size:18px}.mn-dica{color:var(--cinza);font-size:13.5px}.mn-texto{overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;border:1px solid var(--borda);border-radius:12px;padding:14px;font-size:16px;-webkit-user-select:text;user-select:text}
.mn-acoes{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px}.mn-acoes .bt{min-height:44px}.bt.mn-perigo{background:#b3261e;color:#fff}
#mnDesfazer{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:71;display:flex;align-items:center;gap:8px;background:var(--marinho);color:#fff;border-radius:12px;padding:4px 6px 4px 18px;font-size:14px;max-width:92vw}#mnDesfazer button{color:#9cc8ff;font-weight:700;min-height:44px;padding:0 12px}
@media (pointer:coarse){#fio>.m{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}.mn-mais{display:none}}`;
    document.head.append(st); if (RESPONDER) ligarEnvio(); ligarToque(); arrumar();
    let marcado = false;
    new MutationObserver((ms) => {
      if (marcado || !ms.some((x) => x.target.id === "fio" || x.target.parentElement?.id === "fio" || x.target.id === "conteudo" || x.target.id === "solJoanaFechadas")) return;
      marcado = true; queueMicrotask(() => { arrumar(); marcado = false; });   // antes de pintar: a excluída não pisca
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-minha-id", "data-joana-id"] });
    window.addEventListener("storage", (e) => { if ((e.key || "").startsWith(PREF)) arrumar(); });
    window.addEventListener("resize", () => fecharMenu());
    document.addEventListener("change", (e) => { if (e.target.id === "tIa" && respostas.has(chave()) && !canalJoana()) { respostas.delete(chave()); barra(); aviso("A resposta citada foi retirada: ela só vale na conversa com a Joana.", 6000); } });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ligar); else ligar();
  window.EstudioMenu = { VERSAO, RESPONDER, CIT, ocultas, restaurar };
})();
