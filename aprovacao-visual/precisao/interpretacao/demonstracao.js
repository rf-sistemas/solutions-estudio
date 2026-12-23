/* D6 · interpretação de imagens — dados da DEMONSTRAÇÃO (tudo fictício). Entra só no arquivo montado por interpretacao/gerar-demonstracao.mjs,
 * que põe em window.IMAGENS_DEMO as imagens geradas pelo medidor (telas fictícias, fotos SIMULADAS). */
(function () {
  "use strict";
  const D = window.DadosFicticios, I = window.IMAGENS_DEMO, P = "Mercado Bom Preço (fictício)";
  const L = [["limpa", "1 · Print nítido, já marcado", "Print que chegou com marcas. Toque em “Ler marcas do print”."],
    ["inclinada", "2 · Tela inclinada", "Marque uma linha ou um campo: a leitura endireita a imagem antes de localizar."],
    ["foto", "3 · Foto de monitor (simulada)", "Foto com perspectiva, reflexo e trama da tela. O que não estiver nítido vira pergunta."],
    ["baixa", "4 · Baixa resolução", "Letra miúda: o texto lido só vale depois da sua confirmação."],
    ["mao", "5 · Marcas feitas à mão", "Setas, círculos e destaque tortos, já desenhados na imagem. Toque em “Ler marcas do print”."],
    ["duvida", "6 · Seta entre duas linhas", "A ponta cai na divisa: a leitura pergunta qual linha vale."],
    ["tablet", "7 · Print do tablet: seta no Permitir", "Só a seta é marca. Os ícones e as cores da própria tela ficam de fora."],
    ["calendario", "8 · Calendário do tablet", "Compromissos coloridos não são marcações. Toque em “Ler marcas do print”."],
    ["botoes", "9 · Seta entre dois botões", "Dúvida de verdade: a leitura pergunta qual botão vale. A janela também tem “Nenhuma das opções” e “Não é marca”."],
    ["acoes", "10 · Seta no fio entre duas ações", "O fio só separa: a leitura pergunta qual das duas ações vale."],
    ["escolha", "11 · Janela com escolhas empilhadas", "Cada faixa é uma escolha, não uma linha de tabela."],
    ["aviso", "12 · Aviso com uma ação", "A seta vale para a ação dentro da moldura, não para a moldura inteira."]];
  D.revisoes.unshift(...L.filter(([k]) => I[k]).map(([k, titulo, comentario], n) => ({ id: "REV-30" + (n + 1 + "").padStart(2, "0"), titulo, projeto: P, versoes: [{ papel: "proposta", rotulo: "Imagem recebida", imagem: I[k] }], comentario })));
  (function espera() { window.SolD6 && window.SolD6.pronto && window.SolPrecisao ? (window.DEMO_PRONTA = true) : setTimeout(espera, 50); })();
})();
/* Guia da demonstração: uma faixa embaixo com os exemplos, a leitura e o teste com uma imagem do próprio aparelho. Só usa os botões e funções que a tela já tem. */
(function () {
  "use strict";
  const LADO_MAX = 2000, $ = (i) => document.getElementById(i), css = document.createElement("style");
  css.textContent = `.app{height:calc(100dvh - var(--guia,0px))!important}.selo-prev{display:none}.aviso{bottom:calc(var(--guia,0px) + 12px)!important}
    body:has(#veu.vis) .aviso:not(.erro){display:none!important}
    #guia{position:fixed;left:0;right:0;bottom:0;z-index:40;background:#fff;border-top:1px solid #cfd9ea;box-shadow:0 -4px 14px rgba(6,20,51,.12);padding:8px 14px calc(8px + env(safe-area-inset-bottom));display:flex;flex-wrap:wrap;align-items:center;gap:8px}
    #guiaTx{flex:1 1 300px;font-size:14px;line-height:1.35;max-height:4.1em;overflow:auto}#guia button{min-height:46px}#guia .bts{display:flex;flex-wrap:wrap;gap:8px}`;
  function montar() {
    const S = window.SolD6, P = window.SolPrecisao, C = window.AprovacaoCore; document.head.appendChild(css);
    const g = document.createElement("div"); g.id = "guia"; g.innerHTML = `<div id="guiaTx" role="status" aria-live="polite"></div><div class="bts"><button class="bt" id="gAnt" aria-label="Exemplo anterior">‹ Anterior</button><button class="bt pri" id="gLer"></button><button class="bt" id="gVer">Ver leitura</button><button class="bt" id="gFoto">Usar minha foto</button><button class="bt" id="gProx" aria-label="Próximo exemplo">Próximo ›</button></div><input type="file" id="gArq" accept="image/*" hidden>`;
    document.body.appendChild(g); const medir = () => { document.documentElement.style.setProperty("--guia", g.offsetHeight + "px"); window.dispatchEvent(new Event("resize")); }; let alto = 0; new ResizeObserver(() => { if (g.offsetHeight !== alto) { alto = g.offsetHeight; medir(); } }).observe(g);
    const ids = () => Object.keys(S.T.revs).filter((k) => /^REV-30\d\d$/.test(k) || /^FOTO/.test(k)).sort((a, b) => (a[0] === "F") - (b[0] === "F") || a.localeCompare(b));
    const vid = () => (S.visores()[0] || {}).vid, abrir = (id) => { const b = document.querySelector(`[data-rev="${id}"]`); if (b) b.click(); };
    const passo = (d) => { const l = ids(), k = l.indexOf(S.T.ativa); abrir(l[(k + d + l.length) % l.length]); };
    let antes = "", quer = false;
    function pintar() {
      const v = vid(), l = v && P.leitura(v), ab = l ? l.conflitos.filter((c) => !c.resposta) : [], falta = !!l && l.no_print > 0 && !((S.r().estado.leitura_print || {})[v] || {}).ligada, modal = $("veu").classList.contains("vis");
      if (quer && l && !falta && !modal) { quer = false; if (ab.length) $("btEsclarecer").click(); }
      const tx = !l ? "Lendo a imagem aqui no aparelho…" : ab.length ? `Dúvida: ${ab[0].pergunta}` : l.itens.length ? l.itens.filter((i) => !i.descartada && !i.ligado_a).map((i) => `${i.rotulo} ${i.n}: ${i.alvos.map((a) => a.descricao).join("; ") || "sem alvo identificado"}`).join(" | ") : falta ? "A imagem já veio marcada. Toque em “Ler marcas”." : "Desenhe uma seta, um círculo ou um destaque na imagem.";
      const bt = !l ? "Lendo…" : ab.length ? "Responder" : "Ler marcas", pode = !!l && (ab.length > 0 || falta), ass = [S.T.ativa, tx, bt, pode, !!l && !!l.itens.length].join("|"); if (ass === antes) return; antes = ass;
      $("guiaTx").textContent = ""; const b = document.createElement("b"); b.textContent = S.r().estado.titulo + ". "; $("guiaTx").append(b, tx); $("gLer").textContent = bt; $("gLer").disabled = !pode; $("gVer").disabled = !l || !l.itens.length;
    }
    $("gAnt").onclick = () => passo(-1); $("gProx").onclick = () => passo(1); $("gVer").onclick = () => $("btTextoLeit").click(); $("gFoto").onclick = () => $("gArq").click();
    $("gLer").onclick = () => { if ($("gLer").textContent === "Responder") return $("btEsclarecer").click(); quer = true; $("btLerPrint").click(); };
    $("gArq").onchange = async (e) => { // foto de tablet tem 12 MP ou mais: aqui ela é reduzida, para a leitura não demorar
      const f = e.target.files[0]; e.target.value = ""; if (!f) return;
      try { const u = URL.createObjectURL(f), im = new Image(); im.src = u; await im.decode(); const k = Math.min(1, LADO_MAX / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas"); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
        const dados = c.toDataURL("image/jpeg", 0.93); let n = 1; while (S.T.revs["FOTO-" + n]) n++; const rev = C.criarRevisao({ id: "FOTO-" + n, titulo: "Minha foto " + n, projeto: "Teste no aparelho", criado_por: S.T.eu, participantes: S.r().estado.participantes });
        rev.importarVersao(S.T.eu, { papel: "proposta", imagem: dados, hash: await S.sha256(dados), largura: c.width, altura: c.height, rotulo: "Imagem recebida", origem: "aparelho" }); S.T.revs[rev.estado.id] = rev; S.depois(); abrir(rev.estado.id);
      } catch (x) { S.aviso("Não consegui abrir essa imagem. Use JPG, PNG ou WEBP.", true); } };
    medir(); pintar(); setInterval(pintar, 250); window.GUIA_PRONTA = true;
  }
  (function espera() { window.DEMO_PRONTA ? montar() : setTimeout(espera, 50); })();
})();
