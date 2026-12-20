/*
 * "Navegar e capturar" dentro do Solutions Estúdio (D6, Demanda nº 20, etapa 4) — ponte SEM alterar
 * arquivos de outros desenvolvedores. Só para a PRÉVIA (gerar-previa-integrada.mjs --captura).
 * A integração no arquivo principal continua com o D7, depois da aprovação do Renato.
 *
 *  - Põe a aba "Navegar e capturar" no painel "Prévia e desenvolvimento" (#devp, já móvel pelo D7).
 *  - O link "Abrir o sistema publicado" passa a abrir o sistema ali dentro (a nova aba continua disponível).
 *  - Passa o projeto aberto e a versão publicada (fonte confiável) para a detecção automática.
 *  - A captura vai direto para a aba "Marcar alterações" (ponte d6-no-estudio.js) e o pedido
 *    (imagem, texto e áudio) entra na conversa do projeto, como as mensagens do D6.
 *  - Isolamento: o sistema aberto roda isolado (sem acesso ao Estúdio, à sessão nem ao armazenamento dele).
 *
 * Uso: <script src="…/captura-no-estudio.js" data-captura="caminho/captura/index.html"></script>
 * Reversão: tirar a linha do <script>. Não chama nada de publicar.
 */
(function () {
  "use strict";
  const eu = document.currentScript;
  const SRC = (eu && eu.dataset.captura) || "captura/index.html";
  let quadro = null, ativo = false, pronto = false, fila = [];
  const $ = (id) => document.getElementById(id);
  const ALVO = location.protocol !== "file:" && location.origin && location.origin !== "null" ? location.origin : "*";
  const enviar = (m) => { if (!quadro) return; if (!pronto) { fila.push(m); return; } quadro.contentWindow.postMessage({ destino: "sol-d6-captura", ...m }, ALVO); };
  // estado do Estúdio (const E do index.html; é global de script, não window.E)
  const estudio = () => { try { return typeof E !== "undefined" ? E : null; } catch (_) { return null; } };

  function contexto(url) {
    const e = estudio(), p = e && e.projeto;
    const cad = ((e && e.projetos) || []).filter((x) => x && x.site).map((x) => ({ codigo: x.codigo, nome: x.nome, site: x.site, versao: x.versao ?? null }));
    return { projeto: p ? p.codigo : null, versao: p ? p.versao ?? null : null, fonte: "Estúdio (versão publicada do projeto aberto)",
      cadastro: cad, url: url || (p && p.site) || null };
  }
  function estilo() {
    if ($("cap-estilo")) return;
    const s = document.createElement("style"); s.id = "cap-estilo";
    s.textContent = `.cap-quadro{flex:1;min-height:0;display:flex}.cap-quadro[hidden]{display:none}.cap-quadro iframe{flex:1;width:100%;border:0;background:var(--fundo,#eef2f8)}
      body.cap-ativo #devc{display:none}body.cap-ativo .d6-quadro{display:none}#abas [data-a="cap"]{white-space:nowrap}
      .m .cap-anexo{display:block;max-width:100%;max-height:220px;border-radius:10px;margin-top:8px;border:1px solid rgba(255,255,255,.35)}
      .m audio.cap-audio{display:block;width:100%;margin-top:8px}.m .cap-sel{font-size:11px;opacity:.75;margin-top:4px;word-break:break-all}`;
    document.head.appendChild(s);
  }
  function mostrar(sim, url) {
    ativo = sim; document.body.classList.toggle("cap-ativo", sim);
    const devp = $("devp"); if (!devp) return;
    if (!quadro) {
      const c = document.createElement("div"); c.className = "cap-quadro"; c.hidden = true;
      c.innerHTML = `<iframe title="Navegar e capturar (D6)" allow="microphone; display-capture; clipboard-read; clipboard-write; fullscreen" allowfullscreen></iframe>`;
      quadro = c.querySelector("iframe"); quadro.src = SRC + "?embutido=1";
    }
    const caixa = quadro.parentNode; if (caixa.parentNode !== devp) devp.appendChild(caixa);
    caixa.hidden = !sim;
    const ab = $("abas"); if (ab) ab.querySelectorAll("button").forEach((b) => b.classList.toggle("at", sim ? b.dataset.a === "cap" : b.classList.contains("at") && b.dataset.a !== "cap"));
    if (sim) { document.body.classList.remove("semdev"); document.body.classList.remove("d6-ativo"); enviar({ tipo: "contexto", dados: contexto(url) }); }
  }
  function garantirAba() {
    const ab = $("abas"); if (!ab || ab.querySelector('[data-a="cap"]')) return;
    const b = document.createElement("button"); b.dataset.a = "cap"; b.type = "button"; b.textContent = "Navegar e capturar";
    b.title = "Abrir o sistema aqui dentro, capturar a tela ou uma região e mandar para a marcação";
    const d6 = ab.querySelector('[data-a="d6"]'); ab.insertBefore(b, d6 ? d6.nextSibling : ab.firstChild);
    b.addEventListener("click", (e) => { e.stopPropagation(); mostrar(true); });
    ab.addEventListener("click", (e) => { const o = e.target.closest("button"); if (o && o.dataset.a !== "cap" && o.dataset.a !== "fechar") mostrar(false); });
    if (ativo) mostrar(true);
  }
  // "Abrir o sistema publicado" → abre aqui dentro (a outra aba continua no botão "Nova aba")
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("a[href]"); if (!a) return;
    const e2 = estudio(), site = e2 && e2.projeto && e2.projeto.site;
    const ehSistema = /abrir o sistema publicado/i.test(a.textContent || "") || (site && a.href === site && a.closest("#devc"));
    if (!ehSistema || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault(); mostrar(true, a.href);
  }, true);

  function naConversa(p) {
    const fonte = p.fonte_projeto ? ` · ${p.projeto}${p.versao ? " v" + p.versao : ""}` : "";
    const texto = (p.texto || "Pedido com anexos") + fonte + " (Navegar e capturar)";
    let el = null;
    if (typeof window.bolha === "function") el = window.bolha("cliente", texto);
    else { const fio = $("fio"); if (!fio) return; el = document.createElement("div"); el.className = "m c"; el.textContent = texto; fio.appendChild(el); }
    el.classList.add("cap-msg");
    for (const a of p.anexos || []) {
      if (a.tipo === "audio") { const au = document.createElement("audio"); au.className = "cap-audio"; au.controls = true; au.src = a.dados; el.appendChild(au); }
      else { const im = document.createElement("img"); im.className = "cap-anexo"; im.alt = a.nome; im.src = a.dados; el.appendChild(im); }
      const h = document.createElement("div"); h.className = "cap-sel"; h.textContent = `${a.nome} · ${a.hash}`; el.appendChild(h);
    }
    const msgs = $("msgs"); if (msgs) msgs.scrollTop = 1e9;
  }
  window.addEventListener("message", (e) => {
    if (!quadro || e.source !== quadro.contentWindow || (ALVO !== "*" && e.origin !== ALVO)) return;
    const m = e.data || {}; if (m.origem !== "sol-d6-captura") return;
    if (m.tipo === "pronto") { pronto = true; const f = fila; fila = []; f.forEach(enviar); }
    if (m.tipo === "captura") {
      if (window.D6NoEstudio) { window.D6NoEstudio.abrir(); window.D6NoEstudio.enviar({ tipo: "importar", dados: m.dados }); ativo = false; document.body.classList.remove("cap-ativo"); quadro.parentNode.hidden = true; }
      else if (typeof window.aviso === "function") window.aviso("A ferramenta de marcação (D6) não está nesta página.");
    }
    if (m.tipo === "pedido") { naConversa(m.dados || {}); if (typeof window.aviso === "function") window.aviso("Pedido enviado na conversa. Não publica: publicar continua com o Renato."); }
    document.dispatchEvent(new CustomEvent("captura:" + m.tipo, { detail: m.dados }));
  });
  function iniciar() { estilo(); garantirAba(); new MutationObserver(() => { garantirAba(); if (ativo && quadro && $("devp") && quadro.parentNode.parentNode !== $("devp")) mostrar(true); }).observe(document.body, { childList: true, subtree: true }); }
  window.CapturaNoEstudio = { abrir: (url) => mostrar(true, url), fechar: () => mostrar(false), enviar, get quadro() { return quadro; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
