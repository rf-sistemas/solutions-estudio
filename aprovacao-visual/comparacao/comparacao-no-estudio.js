/*
 * "Comparar versões" no Solutions Estúdio (D6, Demanda nº 20, etapa 5 APROVADA) — ponte de 1 linha, aplicada pelo D7.
 *
 *  - Tela cheia: a comparação abre numa camada própria por cima do Estúdio (fora dos painéis laterais do D7,
 *    que continuam como estão, abertos, fechados ou redimensionados). "Tela cheia" dentro dela usa a tela toda do aparelho.
 *  - Atalho próprio: Alt+C abre e fecha (Esc também fecha). Configurável: data-atalho="Alt+C".
 *    Entrada visível: aba "Comparar versões" no painel de prévia, quando a barra de abas (#abas) existe.
 *    Onde não existir (outra versão do Estúdio), o D7 chama ComparacaoNoEstudio.abrir() de onde quiser,
 *    ou liga um botão flutuante com data-botao="flutuante".
 *  - Modo real (com login): SEM dados fictícios. C-1 (parecer D5 4761702): só decide quem está em data-revisores
 *    (lista separada por vírgula, ex.: data-revisores="renato.couto"); os demais logados entram com data-papel
 *    ("desenvolvedor", padrão, ou "leitura"). Sem a lista, ninguém decide.
 *    Modo demonstração do Estúdio: telas e pessoas fictícias.
 *  - Passa ao quadro o projeto e a versão abertos e as telas reais disponíveis (capturas e revisões não fictícias
 *    da marcação). Recebe as decisões, já presas ao hash da versão analisada, e avisa no Estúdio. Nunca publica.
 *  - Não depende de nada interno do D7: tudo o que lê do Estúdio é opcional (E, demo, sessao, SolConta, #abas, aviso).
 *
 * Uso: <script src="aprovacao-visual/comparacao/comparacao-no-estudio.js" data-comparacao="aprovacao-visual/comparacao/index.html"></script>
 * Reversão: tirar a linha. Nada fica no banco; os dados ficam no navegador (IndexedDB "sol-comparacao" e localStorage "sol-comparacao-v1:*").
 */
(function () {
  "use strict";
  if (window.ComparacaoNoEstudio) return; // linha duplicada: não liga duas vezes
  const eu = document.currentScript;
  const SRC = (eu && eu.dataset.comparacao) || "aprovacao-visual/comparacao/index.html";
  const REVISORES = String((eu && eu.dataset.revisores) || "").split(",").map((t) => t.trim()).filter(Boolean);
  const PAPEL_OUTROS = ["desenvolvedor", "leitura"].includes(eu && eu.dataset.papel) ? eu.dataset.papel : "desenvolvedor";
  const papelDe = (u) => (u && REVISORES.includes(String(u)) ? "revisor" : PAPEL_OUTROS);
  const BOTAO = eu && eu.dataset.botao === "flutuante";
  const ATALHO = lerAtalho((eu && eu.dataset.atalho) || "Alt+C");
  const ALVO = location.protocol !== "file:" && location.origin && location.origin !== "null" ? location.origin : "*";
  const $ = (id) => document.getElementById(id);
  let camada = null, quadro = null, pronto = false, fila = [], aberto = false, modoQuadro = null, focoAntes = null;

  function lerAtalho(t) {
    const p = String(t).split("+").map((x) => x.trim().toLowerCase());
    const tecla = p.pop() || "c";
    return { alt: p.includes("alt"), ctrl: p.includes("ctrl"), shift: p.includes("shift"), code: /^[a-z]$/.test(tecla) ? "Key" + tecla.toUpperCase() : tecla, texto: t };
  }
  const bate = (e) => e.code === ATALHO.code && e.altKey === ATALHO.alt && e.ctrlKey === ATALHO.ctrl && e.shiftKey === ATALHO.shift && !e.metaKey;

  // ---- o que a ponte lê do Estúdio (tudo opcional; globais de script do index.html) ----
  const ler = (f, padrao = null) => { try { const v = f(); return v === undefined ? padrao : v; } catch (_) { return padrao; } };
  // eslint-disable-next-line no-undef
  const emDemo = () => !!ler(() => demo, false);
  // eslint-disable-next-line no-undef
  const estudio = () => ler(() => E, null);
  function usuario() {
    if (emDemo()) return null;
    // eslint-disable-next-line no-undef
    const u = ler(() => sessao && sessao.user, null); if (!u) return null;
    const nome = ler(() => window.SolConta && SolConta.usuarioDe(u.email, u.user_metadata), null);
    return nome || "operador";
  }
  const modo = () => (emDemo() ? "demo" : "real");
  const versaoSol = () => { const m = document.querySelector('meta[name="rf-versao"]'); return m ? m.content : ""; };

  // telas reais para comparar: revisões da marcação (D6) que não são da demonstração, com imagem e hash
  function fontes() {
    const w = ler(() => window.D6NoEstudio && window.D6NoEstudio.quadro && window.D6NoEstudio.quadro.contentWindow, null);
    const d6 = w && ler(() => w.SolD6, null); if (!d6 || !d6.T || !d6.T.revs) return [];
    const ficticias = new Set(modo() === "real" ? ler(() => w.DadosFicticios.revisoes.map((r) => r.id), []) : []);
    const lista = [];
    for (const id in d6.T.revs) {
      if (ficticias.has(id)) continue;
      const s = ler(() => d6.T.revs[id].estado, null); if (!s) continue;
      for (const v of s.versoes || []) if (v && typeof v.imagem === "string" && /^data:image\//.test(v.imagem))
        lista.push({ id: id + "/" + v.id, rotulo: (s.titulo || id) + " · " + (v.rotulo || v.id), imagem: v.imagem, hash: v.hash || null, projeto: s.projeto || "", versao: "" });
    }
    return lista.slice(-40);
  }
  function contexto() {
    const e = estudio(), p = e && e.projeto, u = usuario();
    return { tipo: "contexto", modo: modo(), usuario: u, nome: u, papel: papelDe(u), projeto: p ? p.codigo || "" : "", versao: p && p.versao != null ? p.versao : "",
      sol: versaoSol(), atalho: { alt: ATALHO.alt, ctrl: ATALHO.ctrl, shift: ATALHO.shift, code: ATALHO.code }, fontes: fontes() };
  }

  // ---- camada em tela cheia ----
  function estilo() {
    if ($("cmp-estilo")) return;
    const s = document.createElement("style"); s.id = "cmp-estilo";
    s.textContent = `.cmp-camada{position:fixed;inset:0;z-index:2147483000;background:#eef2f8;display:none}
      .cmp-camada.vis{display:block}.cmp-camada iframe{width:100%;height:100%;height:100dvh;border:0;display:block}
      body.cmp-aberto{overflow:hidden}#abas [data-a="cmp"]{white-space:nowrap}
      .cmp-flutuante{position:fixed;left:14px;bottom:14px;z-index:2147482000;min-height:46px;padding:0 16px;border-radius:14px;border:0;background:#2f6bff;color:#fff;font:600 14px "Segoe UI",Inter,Arial,sans-serif;box-shadow:0 8px 24px rgba(6,20,51,.25);cursor:pointer}`;
    document.head.appendChild(s);
  }
  function enviar(m) { if (!quadro) return; if (!pronto) { fila.push(m); return; } quadro.contentWindow.postMessage({ para: "sol-comparacao", ...m }, ALVO); }
  function montar() {
    estilo();
    const m = modo();
    if (camada && modoQuadro === m) return;
    if (!camada) {
      camada = document.createElement("div"); camada.className = "cmp-camada"; camada.id = "cmp-camada";
      camada.setAttribute("role", "dialog"); camada.setAttribute("aria-modal", "true"); camada.setAttribute("aria-label", "Comparar versões");
      quadro = document.createElement("iframe"); quadro.title = "Comparar versões (D6)"; quadro.allow = "fullscreen; clipboard-read; clipboard-write"; quadro.setAttribute("allowfullscreen", "");
      camada.appendChild(quadro); document.body.appendChild(camada);
    }
    // entrou ou saiu da demonstração: recarrega no modo certo (dados fictícios nunca no modo real)
    pronto = false; fila = []; modoQuadro = m; quadro.src = SRC + (SRC.includes("?") ? "&" : "?") + "embutido=1&modo=" + (m === "real" ? "real" : "demo");
  }
  function abrir(pedido) {
    montar(); aberto = true; focoAntes = document.activeElement;
    camada.classList.add("vis"); document.body.classList.add("cmp-aberto");
    enviar(contexto()); if (pedido) enviar(pedido);
    setTimeout(() => { try { quadro.focus(); } catch (_) {} }, 30);
    marcarAba(true); document.dispatchEvent(new CustomEvent("comparacao:aberta"));
  }
  function fechar() {
    if (!camada || !aberto) return; aberto = false;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    camada.classList.remove("vis"); document.body.classList.remove("cmp-aberto"); marcarAba(false);
    if (focoAntes && typeof focoAntes.focus === "function") try { focoAntes.focus(); } catch (_) {}
    document.dispatchEvent(new CustomEvent("comparacao:fechada"));
  }
  const alternar = () => (aberto ? fechar() : abrir());

  // ---- entradas: atalho, aba no painel de prévia, botão flutuante (opcional) ----
  document.addEventListener("keydown", (e) => {
    if (bate(e)) { e.preventDefault(); e.stopPropagation(); alternar(); return; }
    if (aberto && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fechar(); }
  }, true);
  function marcarAba(sim) { const b = document.querySelector('#abas [data-a="cmp"]'); if (b) b.setAttribute("aria-pressed", String(sim)); }
  function garantirEntrada() {
    const ab = $("abas");
    if (ab && !ab.querySelector('[data-a="cmp"]')) {
      const b = document.createElement("button"); b.type = "button"; b.dataset.a = "cmp"; b.textContent = "Comparar versões";
      b.title = `Comparar a tela atual com a proposta, em tela cheia (${ATALHO.texto})`;
      const ref = ab.querySelector('[data-a="cap"]') || ab.querySelector('[data-a="d6"]'); ab.insertBefore(b, ref ? ref.nextSibling : null);
      b.addEventListener("click", (e) => { e.stopPropagation(); abrir(); }); // não troca a aba ativa do painel do D7
    }
    if (BOTAO && !$("cmp-flutuante")) {
      const f = document.createElement("button"); f.id = "cmp-flutuante"; f.className = "cmp-flutuante"; f.type = "button";
      f.textContent = "Comparar versões"; f.title = ATALHO.texto; f.onclick = () => abrir(); estilo(); document.body.appendChild(f);
    }
  }
  window.addEventListener("message", (e) => {
    if (!quadro || e.source !== quadro.contentWindow || (ALVO !== "*" && e.origin !== ALVO)) return;
    const m = e.data || {}; if (m.fonte !== "sol-comparacao") return;
    if (m.tipo === "pronto") { pronto = true; const f = fila; fila = []; f.forEach(enviar); }
    if (m.tipo === "fechar") fechar();
    if (m.tipo === "tela_cheia" && camada && camada.requestFullscreen) camada.requestFullscreen().catch(() => {});
    if (m.tipo === "decisao" && typeof window.aviso === "function")
      window.aviso(`Comparação: ${m.id} ${m.decisao === "aprovar" ? "aprovada" : "com ajuste pedido"} (rodada ${m.rodada}). Não publica: publicar continua com o Renato.`);
    document.dispatchEvent(new CustomEvent("comparacao:" + m.tipo, { detail: m }));
  });
  function iniciar() { estilo(); garantirEntrada(); new MutationObserver(garantirEntrada).observe(document.body, { childList: true, subtree: true }); }

  // para o D7 (outra entrada, outra versão do Estúdio) e para a marcação/captura mandarem duas telas
  window.ComparacaoNoEstudio = {
    abrir: () => abrir(), fechar, alternar, atalho: ATALHO.texto,
    comparar: ({ titulo, projeto, versao, atual, proposta }) => abrir({ tipo: "comparar", titulo, projeto, versao, atual, proposta }),
    get aberto() { return aberto; }, get quadro() { return quadro; }, get modo() { return modoQuadro; }, papelDe,
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
