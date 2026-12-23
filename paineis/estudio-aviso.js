/* D7 · PIL-03 dentro da Central "Hoje" (23/12/2026, laboratório). O aviso é do D1 (aviso-imediato/aviso-imediato.js, cópia exata); aqui só o encaixe:
 *  - os cartões do D1 ficam num bloco da Central, depois de "Precisa de você" (EstudioDia.anexar + `destino` do contrato AVISO-IMEDIATO/1);
 *  - quando chega um aviso, ele aparece na barra de cima, no lugar da pesquisa, por 20 s à vista; depois fica o número no botão "Hoje".
 *    No sistema em tela cheia, aparece na faixa de cima. Nada flutua sobre a tela e nenhum botão muda de lugar;
 *  - login vencido na leitura dos avisos encerra a sessão, como o rest() do Estúdio.
 * DESLIGADO até a linha do index.html ter data-ligado="1". Só leitura. Não aprova, não publica e não fala com a Joana.
 * O que este encaixe usa do D1 (o teste T12 confere): iniciar({ pessoa, fonte, destino }), parar(), fonteSupabase(), .avim-c[data-atividade][data-fase],
 * .avim-t, .avim-l e o botão "Ver mais N". Trocar a versão do D1: testes/aviso-hoje/trocar-versao.sh <commit>.
 */
(function () {
  "use strict";
  if (window.EstudioAvisoHoje) return;
  const LIGADO = !!document.currentScript && document.currentScript.dataset.ligado === "1", A_VISTA_MS = 20000;
  let S = null;

  function iniciar({ pessoa, url, anon, token, aoVencer, fonte } = {}) {
    parar();
    const M = window.EstudioAvisoImediato, D = window.EstudioDia;
    if (!LIGADO || !pessoa || !M || !D || !D.anexar) return false;   // sem a Central não há onde mostrar sem cobrir a tela
    const s = S = { no: document.createElement("div"), dados: new Map(), chegados: new Set(), chip: null, ids: [], resta: 0, desde: 0, timer: null };
    s.secao = D.anexar({ id: "avisos", titulo: "Avisos dos desenvolvedores", vazio: "Nenhum aviso aberto nas últimas 24 h.", no: s.no,
      contar: () => abertos(s), sub: (n) => `${n} ${n === 1 ? "aviso" : "avisos"}`, aoDesligar: parar });
    s.obs = new MutationObserver(() => conferir(s)); s.obs.observe(s.no, { childList: true, subtree: true, characterData: true });
    s.obsModo = new MutationObserver(() => pintar(s)); s.obsModo.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    s.relogio = () => contarTempo(s); document.addEventListener("visibilitychange", s.relogio); document.addEventListener("focusout", s.aoSoltar = () => setTimeout(() => pintar(s), 0));
    const f = fonte || M.fonteSupabase({ url, anon, token });
    M.iniciar({ pessoa, destino: s.no, fonte: Object.assign(Object.create(f), { ler: async (...p) => {
      try {
        const r = await f.ler(...p);
        if (S === s && r && Array.isArray(r.avisos)) for (const a of r.avisos) if (a) { if (!s.dados.has(a.atividade)) s.chegados.add(a.atividade); s.dados.set(a.atividade, a); }
        return r;
      } catch (e) { if (S === s && aoVencer && (e.status === 401 || /jwt expired/i.test(e.message))) aoVencer(); throw e; }
    } }) });
    return true;
  }
  function parar() {
    const s = S; if (!s) return; S = null;
    s.obs.disconnect(); s.obsModo.disconnect(); clearTimeout(s.timer); document.removeEventListener("visibilitychange", s.relogio); document.removeEventListener("focusout", s.aoSoltar);
    window.EstudioAvisoImediato.parar(); s.secao.soltar(); s.chip?.remove(); s.fala?.remove(); const v = document.querySelector(".em-faixa .em-voltar[data-avisos]"); if (v) { delete v.dataset.avisos; v.removeAttribute("aria-label"); } document.body.classList.remove("ed-avisando");
  }

  const cartoes = (s) => [...s.no.querySelectorAll(".avim-c")];
  /** os que estão na lista e os que o D1 guarda atrás de "Ver mais N" */
  function abertos(s) {
    const mais = [...s.no.querySelectorAll(".avim-p button")].find((b) => !b.hidden && /^Ver mais \d+$/.test(b.textContent));
    return cartoes(s).length + (mais ? Number(mais.textContent.match(/\d+/)[0]) : 0);
  }
  function conferir(s) {
    if (S !== s) return;
    const lista = cartoes(s).map((c) => Number(c.dataset.atividade)), novos = lista.filter((id) => s.chegados.has(id)); s.chegados.clear();
    s.ids = s.ids.filter((id) => lista.includes(id));   // fechado ou sem acesso: deixa de ser anunciado
    if (novos.length) {
      s.ids = [...novos, ...(s.resta > 0 ? s.ids : [])]; s.resta = A_VISTA_MS; s.desde = 0; contarTempo(s);
      const t = texto(s); if (!s.fala) { s.fala = document.createElement("div"); s.fala.className = "avim-fala"; s.fala.setAttribute("role", "status"); s.fala.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)"; document.body.appendChild(s.fala); } s.fala.textContent = t;
    }
    s.secao.mudou(); pintar(s);
  }
  /** os 20 s só correm com a página à vista: quem estava em outra aba encontra o aviso ao voltar */
  function contarTempo(s) {
    if (S !== s) return;
    clearTimeout(s.timer); if (s.desde) s.resta -= performance.now() - s.desde; s.desde = 0;
    if (s.resta > 0 && document.visibilityState !== "hidden") { s.desde = performance.now(); s.timer = setTimeout(() => { s.resta = 0; s.desde = 0; pintar(s); }, s.resta); }
  }
  function texto(s) {
    if (s.ids.length !== 1) { const n = abertos(s); return `${n} ${n === 1 ? "aviso" : "avisos"} dos desenvolvedores`; }
    const c = cartoes(s).find((x) => Number(x.dataset.atividade) === s.ids[0]), a = s.dados.get(s.ids[0]), t = (q) => c?.querySelector(q)?.textContent || "";
    return [t(".avim-t"), t(".avim-l").split(" · ")[0], a?.projeto?.nome || a?.projeto?.id].filter(Boolean).join(" · ");
  }
  function pintar(s) {
    if (S !== s) return;
    const cheia = document.body.classList.contains("em-sistema"), novo = s.resta > 0 && s.ids.length > 0, casa = cheia ? document.querySelector(".em-faixa .em-esp") : document.querySelector(".top");
    const aberta = !!window.EstudioDia.estado().aberta, busca = document.getElementById("busca");
    if (aberta && s.resta > 0) { s.resta = 0; clearTimeout(s.timer); }   // já está vendo na Central
    // na tela cheia não há botão "Hoje": o número fica na faixa enquanto houver aviso aberto. Fora dela, não tira a pesquisa de quem está escrevendo.
    const mostrar = !!casa && !aberta && (cheia ? abertos(s) > 0 : novo && document.activeElement !== busca);
    if (mostrar && !s.chip) { s.chip = document.createElement("button"); s.chip.type = "button"; s.chip.id = "edAviso"; s.chip.className = "ed-chegou so-op"; s.chip.append(document.createElement("i"), document.createElement("span")); s.chip.onclick = () => { s.resta = 0; clearTimeout(s.timer); window.EstudioDia.abrir(); pintar(s); }; }
    if (s.chip) {
      if (mostrar) {
        if (s.chip.parentNode !== casa) cheia ? casa.appendChild(s.chip) : casa.querySelector(".busca").after(s.chip);
        const t = novo ? texto(s) : texto({ ...s, ids: [] }), fase = (novo ? s.ids : cartoes(s).map((c) => Number(c.dataset.atividade))).some((id) => s.dados.get(id)?.fase === "impedimento") ? "impedimento" : "conclusao";
        if (s.chip.lastChild.textContent !== t) { s.chip.lastChild.textContent = t; s.chip.title = t + ". Abrir a Central Hoje"; }
        s.chip.dataset.fase = fase;
      }
      s.chip.hidden = !mostrar;
    }
    // tablet em pé: na faixa não cabe o aviso, então o número vai no canto do "Voltar ao Estúdio"
    const voltar = document.querySelector(".em-faixa .em-voltar"), estreita = mostrar && cheia && casa.clientWidth < 120;
    if (estreita) s.chip.hidden = true;
    if (voltar) { if (estreita) { voltar.dataset.avisos = abertos(s); voltar.setAttribute("aria-label", `Voltar ao Estúdio. ${s.chip.lastChild.textContent}`); } else if (voltar.dataset.avisos) { delete voltar.dataset.avisos; voltar.removeAttribute("aria-label"); } }
    const usa = mostrar && !cheia; if (document.body.classList.contains("ed-avisando") !== usa) document.body.classList.toggle("ed-avisando", usa);
  }

  window.EstudioAvisoHoje = { LIGADO, iniciar, parar, estado: () => (S ? { abertos: abertos(S), anunciando: S.chip && !S.chip.hidden ? S.chip.textContent : null } : null) };
})();
