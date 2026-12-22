/* D6 · Demanda nº 20, etapa 7 (APROVADA) — produtividade na marcação (tablet + S Pen e notebook 2 em 1).
 * Entra por cima da marcação aprovada (prototipo/index.html), só com ?produtividade=1 (no Estúdio: data-produtividade="1" na ponte
 * d6-no-estudio.js) e se o aparelho não a desligou (localStorage "sol-d6-produtividade" = "0"). Não muda nada das etapas 1 a 6
 * quando não está ligada. No Estúdio (modo-estudio) usa a pessoa logada, sem dados fictícios e sem a faixa de prévia. Usa o que já existe (visores, pinça, desfazer/refazer, ferramentas, conversa, gravação) e soma:
 *   2 palma melhorada · 3 atalhos personalizáveis · 4 desfazer/refazer com 2 e 3 dedos · 5 lupa · 6 numeração automática
 *   7 comentário e áudio por marcação · 8 navegar entre observações · 9 relatório visual consolidado.
 * Regras puras em produtividade-core.js. Nada é enviado nem publicado.
 */
(function () {
  "use strict";
  const S = window.SolD6, P = window.ProdutividadeD6, C = window.AprovacaoCore;
  if (!S || !P || !C || window.SolProdutividade) return;
  const $ = (id) => document.getElementById(id);
  const r = () => S.r(), T = S.T;
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const agora = () => performance.now();
  // E7-1 (parecer D5 4761702): o áudio só entra na tela como data URL base64 limpo (sem aspas nem outros caracteres) e sempre escapado
  const AUDIO_OK = (d) => /^data:audio\/[a-z0-9.+-]+(;[a-z0-9.+-]+=[a-z0-9.+-]+)*;base64,[A-Za-z0-9+/]*={0,2}$/i.test(String(d || ""));
  const MAX_TXT = (C.ANOTACAO_MAX_TEXTO || 2000);
  // E7-2: espaço do navegador antes de gravar (o áudio vai para o IndexedDB; aqui só se avisa antes, nunca depois de perder)
  async function espacoLivreMb() { try { const e = await navigator.storage.estimate(); return Math.max(0, (e.quota - e.usage) / 1048576); } catch (_) { return null; } }
  const visorAtivo = () => S.visores()[T.visorAtivo] || S.visores()[0];
  const ESTUDIO = document.documentElement.classList.contains("modo-estudio");   // dentro do Estúdio com login real (SOL_VISUAL)
  const VIVO = () => (typeof S.vivo === "function" ? S.vivo() : true);             // depois de Sair não grava nada no aparelho
  const CHAVE_AT = () => (ESTUDIO ? "sol-d6-estudio-atalhos-v1:" : "sol-d6-atalhos-v1:") + T.eu;
  // E7-6: limites da palma calibráveis por aparelho no P-06 (só números dentro da faixa segura; o resto fica no padrão)
  const LIM = P.calibrar((() => { try { return JSON.parse(localStorage.getItem("sol-d6-palma") || "null"); } catch (_) { return null; } })());
  const st = { lupa: false, foco: 0, canetaEncostada: false, ultimoPairar: 0, ultimaCaneta: 0, penVista: false, gestos: P.criarGestos(LIM), limites: LIM,
    ignorados: new Set(), palmas: 0, gestosFeitos: [], atalhos: null, ponto: null, assinatura: "" };

  // ---------- estilo (mesma identidade da marcação) ----------
  const css = document.createElement("style");
  css.textContent = `
  .selo-prev{position:fixed;left:50%;transform:translateX(-50%);bottom:10px;z-index:30;background:var(--marinho);color:#fff;font-size:12px;font-weight:600;padding:5px 12px;border-radius:20px;box-shadow:0 4px 14px rgba(6,20,51,.25);pointer-events:none}
  .ferr .f[data-n]{position:relative}.ferr .f[data-n]:not([data-n="0"])::after{content:attr(data-n);position:absolute;top:1px;right:1px;min-width:15px;height:15px;border-radius:8px;background:var(--marinho);color:#fff;font-size:10px;font-weight:700;display:grid;place-items:center;padding:0 3px}
  .ferr #btLupa,.ferr #btAtalhos{flex:none}.ferr .f.on[data-lupa]{background:var(--azul);color:#fff}
  #lupaD6{position:fixed;z-index:40;width:160px;height:160px;border-radius:50%;border:3px solid var(--marinho);box-shadow:0 8px 26px rgba(6,20,51,.35);background:#fff;pointer-events:none;display:none}
  .obsnav{display:flex;align-items:center;gap:6px;margin-bottom:8px}.obsnav .bt{min-height:var(--alvo);min-width:var(--alvo)}.obsnav .pos{flex:1;text-align:center;font-size:13px;font-weight:600;color:var(--cinza)}
  .lst.obs li{display:flex;gap:9px;align-items:flex-start;border-left:0;padding:6px;border-radius:10px;cursor:pointer}.lst.obs li:hover{background:#f3f7ff}.lst.obs li.foco{background:#e8f0ff;box-shadow:inset 0 0 0 2px var(--azul)}
  .nb{flex:0 0 26px;height:26px;border-radius:50%;color:#fff;font-weight:700;font-size:13px;display:grid;place-items:center;box-shadow:0 0 0 2px #fff,0 0 0 3px var(--marinho)}
  .obs .tx{flex:1;min-width:0}.obs .tx small{color:var(--cinza2)}.obs .tx p{margin:3px 0 0}.obs audio{width:100%;height:32px;margin-top:4px}
  .obs .anotar{flex:none;min-height:var(--alvo);padding:0 10px;border-radius:10px;border:1px solid var(--borda);background:#fff;font-size:12.5px;font-weight:600}
  .tab-at{width:100%;border-collapse:collapse;font-size:13.5px}.tab-at td{padding:5px 4px;border-bottom:1px solid var(--claro)}.tab-at input{width:56px;height:38px;text-align:center;text-transform:uppercase;font-weight:700;border:1px solid var(--borda);border-radius:8px}
  .tab-at input.erro{border-color:var(--verm);background:var(--vermf)}.erros-at{color:var(--verm);font-size:12.5px;min-height:18px;margin:6px 0}
  .anot textarea{width:100%;min-height:90px;border:1px solid var(--borda);border-radius:10px;padding:8px}.anot .conta-at{font-size:12.5px;color:var(--cinza);text-align:right;margin-top:4px}.anot .conta-at.erro{color:var(--verm);font-weight:600}.anot .linha{display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap}`;
  document.head.appendChild(css);
  if (!ESTUDIO) { const selo = document.createElement("div"); selo.className = "selo-prev"; selo.textContent = "Demonstração · produtividade (etapa 7) · dados fictícios"; document.body.appendChild(selo); }

  // ---------- 3. atalhos personalizáveis (por pessoa, neste aparelho) ----------
  function carregarAtalhos() { try { const m = JSON.parse(localStorage.getItem(CHAVE_AT()) || "null"); const v = P.validarAtalhos(m || {}); return v.ok ? v.mapa : P.validarAtalhos({}).mapa; } catch (_) { return P.validarAtalhos({}).mapa; } }
  st.atalhos = carregarAtalhos();
  const ROT_TOOL = { mao: "Mover a imagem", caneta: "Caneta livre", seta: "Seta", retangulo: "Retângulo", circulo: "Círculo", texto: "Texto", borracha: "Borracha" };
  function titulos() {
    document.querySelectorAll("[data-ferr]").forEach((b) => { const k = st.atalhos[b.dataset.ferr]; b.title = ROT_TOOL[b.dataset.ferr] + (k ? ` (${k.toUpperCase()})` : ""); });
    if ($("btLupa")) $("btLupa").title = "Lupa de precisão" + (st.atalhos.lupa ? ` (${st.atalhos.lupa.toUpperCase()})` : "");
  }
  function abrirAtalhos() {
    const linhas = P.ACOES.map((a) => `<tr><td>${esc(a.rotulo)}</td><td><input data-ac="${a.id}" maxlength="1" value="${esc((st.atalhos[a.id] || "").toUpperCase())}" aria-label="Tecla para ${esc(a.rotulo)}"></td></tr>`).join("");
    S.modal(`<h4>Atalhos das ferramentas</h4><p style="font-size:13px;color:var(--cinza)">Toque no campo e aperte a tecla. Vale só para ${esc(S.pessoa(T.eu).nome)} neste aparelho. Ctrl+Z / Ctrl+Y, espaço, M, F, V, 0–3 e +/− continuam como estão.</p>
      <table class="tab-at">${linhas}</table><div class="erros-at" id="errosAt" aria-live="polite"></div>
      <div class="acoes"><button class="bt" id="atPadrao">Voltar ao padrão</button><button class="bt" data-fechar>Cancelar</button><button class="bt pri" id="atSalvar">Salvar</button></div>`);
    const ler = () => Object.fromEntries([...document.querySelectorAll("[data-ac]")].map((i) => [i.dataset.ac, i.value.trim().toLowerCase()]));
    const conferir = () => { const v = P.validarAtalhos(ler()); document.querySelectorAll("[data-ac]").forEach((i) => i.classList.toggle("erro", v.erros.some((e) => e.acao === i.dataset.ac))); $("errosAt").textContent = v.erros.map((e) => e.motivo).join(" · "); $("atSalvar").disabled = !v.ok; return v; };
    document.querySelectorAll("[data-ac]").forEach((i) => i.addEventListener("keydown", (e) => { if (e.key.length === 1) { e.preventDefault(); i.value = e.key.toUpperCase(); conferir(); } else if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); i.value = ""; conferir(); } e.stopPropagation(); }));
    document.querySelectorAll("[data-ac]").forEach((i) => i.addEventListener("input", () => { i.value = i.value.slice(-1).toUpperCase(); conferir(); }));
    $("atPadrao").onclick = () => { document.querySelectorAll("[data-ac]").forEach((i) => (i.value = (P.PADRAO[i.dataset.ac] || "").toUpperCase())); conferir(); };
    $("atSalvar").onclick = () => { const v = conferir(); if (!v.ok) return; st.atalhos = v.mapa; if (VIVO()) try { localStorage.setItem(CHAVE_AT(), JSON.stringify(v.mapa)); } catch (_) {} titulos(); S.fecharModal(); S.aviso("Atalhos salvos para " + S.pessoa(T.eu).nome + "."); };
    conferir();
  }
  const FABRICA = ["p", "a", "r", "c", "t", "e", "h"];   // as que a marcação já entende sozinha
  document.addEventListener("keydown", (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || $("veu").classList.contains("vis")) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
    const k = e.key.toLowerCase(), ac = P.acaoDaTecla(st.atalhos, k);
    if (ac) { e.preventDefault(); e.stopPropagation(); executar(ac); return; }
    if (FABRICA.includes(k)) e.stopPropagation();   // tecla de fábrica que a pessoa trocou: não faz mais nada
  }, true);
  function executar(ac) {
    if (ROT_TOOL[ac]) { if (ac !== "mao" && !r().pode(T.eu, "marcar")) return S.aviso(`${S.pessoa(T.eu).nome} só pode ver e mover a imagem.`, true); if (!T.marcando && ac !== "mao") S.marcarAlteracoes(true); return S.escolherFerr(ac); }
    if (ac === "lupa") return alternarLupa();
    if (ac === "proxima") return ir(P.passo(obsAtivas().length, st.foco, +1));
    if (ac === "anterior") return ir(P.passo(obsAtivas().length, st.foco, -1));
    if (ac === "anotar") { const o = obsAtivas()[st.foco - 1]; return o ? abrirAnotar(o) : S.aviso("Escolha uma observação (N ou toque na lista).", true); }
  }

  // ---------- 2 e 4. palma e toques de 2/3 dedos (antes da marcação ver o toque) ----------
  const vis = $("visores");
  const toqueDaPalma = (e) => P.classificarToque({ tipo: e.pointerType, em: agora(), largura: e.width, altura: e.height },
    { canetaEncostada: st.canetaEncostada, canetaPerto: agora() - st.ultimoPairar < 250, ultimaCaneta: st.ultimaCaneta, penVista: st.penVista || T.penVista }, LIM);
  vis.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "pen") {
      st.penVista = true; st.canetaEncostada = true; st.ultimaCaneta = agora(); st.gestos.cancelar();
      // d) a caneta sempre ganha: se a palma chegou antes e começou a mover/ampliar, isso é cancelado e a caneta desenha
      for (const v of S.visores()) {
        const a = v.acao, deToque = a && (a.tipo === "pinca" || (a.tipo === "mover" && v.dedos.get(a.id)?.tipo === "touch"));
        if (deToque) { if (a.v0) v.vista = { ...a.v0 }; v.acao = null; [...v.dedos].forEach(([k, d]) => d.tipo === "touch" && v.dedos.delete(k)); st.palmas++; }
      }
      return;
    }
    if (e.pointerType !== "touch") return;
    if (toqueDaPalma(e) === "palma") { st.ignorados.add(e.pointerId); st.palmas++; e.stopPropagation(); e.preventDefault(); return; }
    st.gestos.descer(e.pointerId, e.clientX, e.clientY, agora(), { largura: e.width, altura: e.height });
  }, true);
  vis.addEventListener("pointermove", (e) => {
    if (st.ignorados.has(e.pointerId)) { e.stopPropagation(); return; }
    if (e.pointerType === "pen") { if (!e.buttons) st.ultimoPairar = agora(); st.ultimaCaneta = agora(); }
    if (e.pointerType === "touch") st.gestos.mover(e.pointerId, e.clientX, e.clientY);
    st.ponto = { x: e.clientX, y: e.clientY, tipo: e.pointerType }; if (st.lupa) desenharLupa();
  }, true);
  const fim = (e) => {
    if (st.ignorados.delete(e.pointerId)) { e.stopPropagation(); return; }
    if (e.pointerType === "pen") { st.canetaEncostada = false; st.ultimaCaneta = agora(); return; }
    if (e.pointerType !== "touch") return;
    const g = e.type === "pointercancel" ? (st.gestos.cancelar(), null) : st.gestos.subir(e.pointerId, agora());
    if (g) setTimeout(() => { const b = $(g === "desfazer" ? "btDesf" : "btRef"); if (b && !b.disabled) { b.click(); st.gestosFeitos.push(g); S.aviso(g === "desfazer" ? "Desfeito (toque com 2 dedos)." : "Refeito (toque com 3 dedos)."); } }, 0);
  };
  vis.addEventListener("pointerup", fim, true); vis.addEventListener("pointercancel", fim, true);
  vis.addEventListener("pointerout", (e) => { if (e.pointerType === "pen") st.ultimoPairar = 0; if (!vis.contains(e.relatedTarget)) { st.ponto = null; esconderLupa(); } }, true);

  // ---------- 5. lupa ----------
  const lupa = document.createElement("canvas"); lupa.id = "lupaD6"; lupa.width = 320; lupa.height = 320; document.body.appendChild(lupa);
  const btLupa = document.createElement("button"); btLupa.className = "f"; btLupa.id = "btLupa"; btLupa.dataset.lupa = "1";
  btLupa.innerHTML = `<svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="6"/><path d="M14.5 14.5L20 20M10 7.5v5M7.5 10h5"/></svg>`;
  const btAt = document.createElement("button"); btAt.className = "f"; btAt.id = "btAtalhos"; btAt.title = "Atalhos das ferramentas";
  btAt.innerHTML = `<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/></svg>`;
  $("btRef").after(btLupa, btAt); btLupa.onclick = () => alternarLupa(); btAt.onclick = abrirAtalhos;
  function alternarLupa(v) { st.lupa = v == null ? !st.lupa : !!v; btLupa.classList.toggle("on", st.lupa); btLupa.setAttribute("aria-pressed", String(st.lupa)); if (!st.lupa) esconderLupa(); else S.aviso("Lupa ligada: ela acompanha a caneta, o dedo ou o mouse (3×)."); }
  function esconderLupa() { lupa.style.display = "none"; }
  function desenharLupa() {
    const p = st.ponto; if (!st.lupa || !p) return esconderLupa();
    const v = S.visores().find((x) => { const b = x.cv.getBoundingClientRect(); return p.x >= b.left && p.x <= b.right && p.y >= b.top && p.y <= b.bottom; });
    if (!v) return esconderLupa();
    const b = v.cv.getBoundingClientRect(), d = v.dpr || 1, pos = P.posicaoLupa(p.x, p.y, innerWidth, innerHeight), o = pos.origem, g = lupa.getContext("2d");
    Object.assign(lupa.style, { display: "block", left: pos.x + "px", top: pos.y + "px", width: pos.tam + "px", height: pos.tam + "px" });
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = "#fff"; g.fillRect(0, 0, lupa.width, lupa.height); g.imageSmoothingEnabled = false;
    g.drawImage(v.cv, (o.x - b.left) * d, (o.y - b.top) * d, o.w * d, o.h * d, 0, 0, lupa.width, lupa.height);
    g.strokeStyle = "rgba(10,42,107,.8)"; g.lineWidth = 2; g.beginPath(); g.moveTo(lupa.width / 2 - 14, lupa.height / 2); g.lineTo(lupa.width / 2 + 14, lupa.height / 2); g.moveTo(lupa.width / 2, lupa.height / 2 - 14); g.lineTo(lupa.width / 2, lupa.height / 2 + 14); g.stroke();
    lupa.dataset.origem = `${Math.round(o.x - b.left)},${Math.round(o.y - b.top)}`;
  }

  // ---------- 6. numeração automática na tela ----------
  const obsDe = (v) => (v && v.vid ? r().observacoes(v.vid) : []);
  const obsAtivas = () => obsDe(visorAtivo());
  const proto = Object.getPrototypeOf(S.visores()[0]), desenharOriginal = proto.desenhar;
  proto.desenhar = function () {
    desenharOriginal.call(this);
    try { numeros(this); } catch (_) { /* nunca atrapalha a marcação */ }
    if (this === visorAtivo()) { try { contadores(); painel(); if (st.lupa) desenharLupa(); } catch (_) {} }
  };
  function numeros(v) {
    const c = v.ctx, z = v.vista.z; c.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    for (const o of obsDe(v)) {
      const x = v.vista.x + o.caixa.x0 * z, y = v.vista.y + o.caixa.y0 * z, foco = v === visorAtivo() && o.n === st.foco, rr = foco ? 14 : 11;
      const cx = Math.max(rr + 2, x - 4), cy = Math.max(rr + 2, y - 4);
      c.beginPath(); c.arc(cx, cy, rr + 2, 0, Math.PI * 2); c.fillStyle = foco ? "#0a2a6b" : "#fff"; c.fill();
      c.beginPath(); c.arc(cx, cy, rr, 0, Math.PI * 2); c.fillStyle = o.cor || "#2f6bff"; c.fill();
      c.fillStyle = "#fff"; c.font = `700 ${foco ? 14 : 12}px Segoe UI, Arial`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(String(o.n), cx, cy + 0.5);
    }
  }
  // 4. quantos passos há para desfazer e refazer (número no botão)
  function contadores() {
    const v = visorAtivo(), p = v && v.vid ? (r().estado.pilhas[v.vid] || { desfazer: [], refazer: [] }) : { desfazer: [], refazer: [] };
    $("btDesf").dataset.n = p.desfazer.length; $("btRef").dataset.n = p.refazer.length;
    $("btDesf").title = `Desfazer (Ctrl+Z ou toque com 2 dedos) · ${p.desfazer.length} passo(s)`; $("btRef").title = `Refazer (Ctrl+Y ou toque com 3 dedos) · ${p.refazer.length} passo(s)`;
  }

  // ---------- 7 e 8. painel de observações: lista numerada, anotação (texto e áudio) e navegação ----------
  const card = document.createElement("div"); card.className = "card"; card.dataset.card = "observacoes"; card.id = "cardObs";
  card.innerHTML = `<h3><button class="abre" data-abre="observacoes" aria-expanded="true">Observações</button> <span class="selo" id="nObs">0</span></h3>
    <div class="obsnav"><button class="bt" id="obsAnt" title="Observação anterior">◀</button><span class="pos" id="obsPos">—</span><button class="bt" id="obsProx" title="Próxima observação">▶</button><button class="bt" id="obsRel" title="Relatório visual consolidado (HTML)">Relatório</button></div>
    <ol class="lst obs" id="listaObs"></ol>`;
  document.querySelector('[data-card="decisao"]').after(card);
  card.querySelector(".abre").onclick = () => S.abrirCard("observacoes", card.classList.contains("fechado"));
  $("obsAnt").onclick = () => executar("anterior"); $("obsProx").onclick = () => executar("proxima"); $("obsRel").onclick = () => relatorio();
  $("listaObs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-anotar]"); if (b) { const o = obsAtivas().find((x) => x.marcacao === b.dataset.anotar); if (o) { ir(o.n); abrirAnotar(o); } return; }
    if (e.target.closest("audio")) return;
    const li = e.target.closest("[data-n]"); if (li) ir(+li.dataset.n);
  });
  const ROT = { caneta: "Traço", seta: "Seta", retangulo: "Retângulo", circulo: "Círculo", texto: "Texto", destacador: "Destacador" };
  function painel() {
    const v = visorAtivo(), obs = obsDe(v), pode = r().pode(T.eu, "comentar");
    if (st.foco > obs.length) st.foco = obs.length;
    const ass = JSON.stringify([v && v.vid, obs.map((o) => [o.marcacao, o.anotacoes.length]), st.foco, pode, T.eu]);
    if (ass === st.assinatura) return; st.assinatura = ass;
    $("nObs").textContent = obs.length; $("obsPos").textContent = obs.length ? `${st.foco || "—"} de ${obs.length}` : "nenhuma";
    $("listaObs").innerHTML = obs.length ? obs.map((o) => `<li data-n="${o.n}" class="${o.n === st.foco ? "foco" : ""}"><span class="nb" style="background:${esc(o.cor)}">${o.n}</span>
      <div class="tx"><b>${ROT[o.tipo] || esc(o.tipo)}</b>${o.texto ? ` “${esc(o.texto)}”` : ""}${o.anotacoes.map((a) => `<p>${a.texto ? esc(a.texto) : ""}${a.audio && AUDIO_OK(a.audio.dados) ? `<audio controls preload="none" src="${esc(a.audio.dados)}"></audio>` : a.audio ? `<small>(áudio inválido, não exibido)</small>` : ""} <small>${esc(S.pessoa(a.autor).nome)}</small></p>`).join("") || ` <small>sem comentário</small>`}</div>
      ${pode ? `<button class="anotar" data-anotar="${esc(o.marcacao)}">Anotar</button>` : ""}</li>`).join("")
      : `<li class="q" style="cursor:default">Marque a tela: cada marcação ganha um número aqui.</li>`;
  }
  function ir(n) {
    const v = visorAtivo(), o = obsDe(v)[n - 1]; if (!o) return;
    st.foco = n; v.vista = P.enquadrar(o.caixa, v.w, v.h); v.mexido = true; v.ajustado = true;
    if (T.modo === "lado") S.visores().forEach((x) => { if (x !== v) { x.vista = { ...v.vista }; x.mexido = true; x.ajustado = true; } });
    $("btZoom").textContent = Math.round(v.vista.z * 100) + "%";
    S.visores().forEach((x) => x.desenhar());
    const li = document.querySelector(`#listaObs [data-n="${n}"]`); if (li) li.scrollIntoView({ block: "nearest" });
  }
  function abrirAnotar(o) {
    if (!r().pode(T.eu, "comentar")) return S.aviso(`${S.pessoa(T.eu).nome} não pode comentar.`, true);
    let audio = null, grav = null;
    S.modal(`<div class="anot"><h4>Observação ${o.n} · ${ROT[o.tipo] || esc(o.tipo)}</h4><p style="font-size:13px;color:var(--cinza)">O comentário e o áudio ficam presos a esta marcação (mesmo se outra sair e a numeração mudar).</p>
      <textarea id="anTxt" placeholder="O que precisa mudar aqui?"></textarea><div id="anConta" class="conta-at" aria-live="polite">0 / ${MAX_TXT}</div>
      <div class="linha"><button class="bt" id="anGravar">Gravar áudio</button><audio id="anAud" controls hidden></audio><span id="anInfo" style="font-size:12.5px;color:var(--cinza)"></span></div>
      <div class="acoes"><button class="bt" data-fechar>Cancelar</button><button class="bt pri" id="anSalvar">Salvar na observação ${o.n}</button></div></div>`);
    setTimeout(() => $("anTxt") && $("anTxt").focus(), 30);
    // E7-8: o limite aparece enquanto se escreve; acima dele, Salvar fica bloqueado com o motivo (nada é cortado)
    const contar = () => { const n = $("anTxt").value.trim().length, acima = n > MAX_TXT; $("anConta").textContent = acima ? `${n} / ${MAX_TXT}: tire ${n - MAX_TXT} caracteres para salvar (nada é cortado)` : `${n} / ${MAX_TXT}`;
      $("anConta").classList.toggle("erro", acima); $("anSalvar").disabled = acima; };
    $("anTxt").addEventListener("input", contar);
    $("anGravar").onclick = async () => {
      if (grav) { grav.rec.stop(); return; }
      if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) return S.aviso("Este navegador não grava áudio. Escreva o comentário.", true);
      const livre = await espacoLivreMb();
      if (livre != null && livre < 12) return S.aviso(`Pouco espaço neste navegador (${livre.toFixed(1)} MB livres): o áudio não seria guardado. Libere espaço ou escreva o comentário.`, true);
      let fluxo; try { fluxo = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (_) { return S.aviso("Microfone não liberado aqui.", true); }
      const partes = [], rec = new MediaRecorder(fluxo), t0 = Date.now(); grav = { rec };
      $("anGravar").textContent = "Parar"; rec.ondataavailable = (e) => e.data.size && partes.push(e.data);
      rec.onstop = () => { grav = null; fluxo.getTracks().forEach((t) => t.stop()); $("anGravar").textContent = "Gravar de novo";
        const dur = Math.max(1, Math.min(300, (Date.now() - t0) / 1000)), fr = new FileReader();
        // E7-3: hash dos BYTES (contrato da etapa 6); o núcleo confere de novo antes de gravar
        fr.onload = async () => { audio = { dados: fr.result, hash: await window.IntegridadeAnexosD6.hashD6(fr.result), duracao: dur }; $("anAud").src = fr.result; $("anAud").hidden = false; $("anInfo").textContent = Math.round(dur) + " s"; };
        fr.readAsDataURL(new Blob(partes, { type: rec.mimeType || "audio/webm" })); };
      rec.start(250); setTimeout(() => grav && grav.rec === rec && rec.stop(), 300000);
    };
    $("anSalvar").onclick = () => { if (anotar(o.n, { texto: $("anTxt").value, audio })) S.fecharModal(); };
  }
  function anotar(n, { texto, audio } = {}) {
    const v = visorAtivo(), o = obsDe(v)[n - 1]; if (!o) return false;
    try { S.tic(); r().anotarMarcacao(T.eu, v.vid, o.marcacao, { texto, audio }); S.depois(); st.foco = n; st.assinatura = ""; painel(); S.aviso(`Anotado na observação ${n}.`); return true; }
    catch (e) { S.aviso(e.motivo || e.message, true); return false; }
  }

  // ---------- 9. relatório visual consolidado ----------
  const carregar = (src) => new Promise((ok, erro) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => erro(new Error("imagem não carregou")); im.src = src; });
  async function dadosRelatorio() {
    const s = r().estado, versoes = [];
    const ordem = [...s.versoes].sort((a, b) => (a.papel === "atual" ? -1 : 0) - (b.papel === "atual" ? -1 : 0));
    for (const v of ordem) {
      const obs = r().observacoes(v.id); let im; try { im = await carregar(v.imagem); } catch (_) { im = null; }
      let marcada = null; const recortes = [];
      if (im) {
        const W = im.naturalWidth || 800, H = im.naturalHeight || 600, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
        const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.drawImage(im, 0, 0, W, H);
        r().marcas(v.id).forEach((f) => C.desenharForma(g, f));
        const rr = Math.max(10, Math.round(Math.min(W, H) / 55));
        for (const o of obs) { const x = Math.max(rr + 2, o.caixa.x0 - 4), y = Math.max(rr + 2, o.caixa.y0 - 4); g.beginPath(); g.arc(x, y, rr + 2, 0, 7); g.fillStyle = "#fff"; g.fill(); g.beginPath(); g.arc(x, y, rr, 0, 7); g.fillStyle = o.cor || "#2f6bff"; g.fill(); g.fillStyle = "#fff"; g.font = `700 ${Math.round(rr * 1.1)}px Segoe UI, Arial`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(o.n), x, y + 1); }
        marcada = cv.toDataURL("image/png");
        for (const o of obs) {
          const m = 28, x0 = Math.max(0, Math.floor(o.caixa.x0 - m)), y0 = Math.max(0, Math.floor(o.caixa.y0 - m)), x1 = Math.min(W, Math.ceil(o.caixa.x1 + m)), y1 = Math.min(H, Math.ceil(o.caixa.y1 + m));
          const k = document.createElement("canvas"); k.width = Math.max(1, x1 - x0); k.height = Math.max(1, y1 - y0); k.getContext("2d").drawImage(cv, x0, y0, k.width, k.height, 0, 0, k.width, k.height);
          recortes.push(k.toDataURL("image/png"));
        }
      }
      versoes.push({ id: v.id, rotulo: v.rotulo, papel: v.papel, hash: v.hash, imagem_marcada: marcada,
        observacoes: obs.map((o, i) => ({ n: o.n, tipo: o.tipo, cor: o.cor, texto: o.texto, recorte: recortes[i] || null, anotacoes: o.anotacoes })) });
    }
    const pessoas = {}; Object.keys(s.participantes || {}).forEach((u) => (pessoas[u] = S.pessoa(u).nome));
    return { revisao: { id: s.id, titulo: s.titulo, projeto: s.projeto, estado: s.estado, decisoes: s.decisoes, registro: s.registro },
      cadeia: r().conferirCadeia(), pessoas, gerado_em: new Date().toISOString(), demonstracao: !document.documentElement.classList.contains("modo-estudio"), versoes };
  }
  let salvarArq = null;
  if (window.claude && typeof window.claude.use === "function") window.claude.use("downloads").then((d) => (salvarArq = d)).catch(() => {});
  async function relatorio({ baixar = true } = {}) {
    try {
      const html = P.relatorioHtml(await dadosRelatorio()), nome = `relatorio-visual-${r().estado.id}.html`;
      st.ultimoRelatorio = html;
      if (!baixar) return html;
      if (salvarArq) { try { await salvarArq.save({ filename: nome, data: html }); S.aviso("Relatório salvo: " + nome); } catch (e) { S.aviso(e && e.code === "declined" ? "Download cancelado." : "Não deu para salvar aqui.", e && e.code !== "declined"); } return html; }
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([html], { type: "text/html" })); a.download = nome; document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); S.aviso("Relatório gerado: " + nome);
      return html;
    } catch (e) { S.aviso("Relatório não gerado: " + (e.message || e), true); return null; }
  }

  titulos(); S.visores().forEach((v) => v.desenhar());
  window.SolProdutividade = { st, ir, anotar, relatorio, dadosRelatorio, abrirAtalhos, alternarLupa, executar, obsAtivas, pronto: true };
})();
