/* D6 · SOL20-BOTAO-01 — leitura precisa das marcações na tela de marcação (prototipo/index.html).
 * Só liga com ?precisao=1 ou =2 (no Estúdio: data-precisao na ponte d6-no-estudio.js) e se o aparelho não a desligou
 * (localStorage "sol-d6-precisao" = "0"). Desligada, nada das etapas 1 a 8 muda. Soma:
 *   destacador (D) · coordenadas e alvo de cada marcação · ajuste fino de 1 px · leitura das marcas já desenhadas no print
 *   · pergunta quando há conflito, ANTES de a imagem marcada ou o pedido de ajustes seguir.
 * Regras puras em leitura-core.js. Com precisao=2, interpretacao/ também endireita a foto e lê os textos, no próprio aparelho. Não chama IA nem rede; a leitura segue como texto, à vista, na própria mensagem.
 */
(function () {
  "use strict";
  const S = window.SolD6, L = window.LeituraD6, C = window.AprovacaoCore;
  if (!S || !L || !C || window.SolPrecisao) return;
  const $ = (id) => document.getElementById(id), T = S.T, r = () => S.r();
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const visor = () => S.visores()[T.visorAtivo] || S.visores()[0];
  let F = window.InterpretadorTela || null;                              // precisao=2; se falhar, a tela segue com a leitura de posições
  const st = { pedidas: new Map(), foco: null, extremo: "ponta", mostrar: true, assinatura: "", telas: new Map(), leituras: new Map() };

  const css = document.createElement("style");
  css.textContent = `
  .lst.leit{max-height:340px}.lst.leit li{display:flex;gap:9px;align-items:flex-start;border-left:0;padding:7px 6px;border-radius:10px;cursor:pointer}.lst.leit li:hover{background:#f3f7ff}.lst.leit li.foco{background:#e8f0ff;box-shadow:inset 0 0 0 2px var(--azul)}
  .lst.leit li.duvida{background:var(--ambarf)}.lst.leit .nb{flex:0 0 auto;min-width:26px;height:26px;padding:0 5px;border-radius:13px;color:#fff;font-weight:700;font-size:12px;display:grid;place-items:center;box-shadow:0 0 0 2px #fff,0 0 0 3px var(--marinho)}
  .leit .tx{flex:1;min-width:0}.leit .xy{display:block;font-size:12px;color:var(--cinza);font-variant-numeric:tabular-nums}.leit .al{display:block;font-weight:600}
  .leit .tirar{flex:none;min-height:var(--alvo);padding:0 10px;border-radius:10px;border:1px solid var(--borda);background:#fff;font-size:12.5px;font-weight:600}
  .leit-ac{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.leit-ac .bt{flex:1 1 auto;padding:0 10px}
  .duv{display:flex;gap:8px;align-items:center;background:var(--ambarf);border:1px solid #ffd99a;color:#6b4a00;border-radius:12px;padding:8px 10px;font-size:13px;line-height:1.4;margin-bottom:8px}.duv[hidden]{display:none}.duv.fora{background:#eef3fb;border-color:#c9d8f0;color:#1d355e}.duv span{flex:1}
  .fino{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;justify-content:space-between;border-top:1px solid var(--borda);margin-top:8px;padding-top:8px;font-size:12.5px;color:var(--cinza)}.fino[hidden]{display:none}
  .fino .cruz{display:flex;gap:4px}.fino .cruz .bt{padding:0;width:var(--alvo)}.fino .seg button{padding:0 9px;height:var(--alvo)}
  .ops{display:flex;flex-direction:column;gap:8px}.ops button{display:grid;grid-template-columns:auto 1fr;gap:10px;align-items:center;text-align:left;min-height:48px;border:1px solid var(--borda);border-radius:12px;padding:8px 12px;font-size:14px;line-height:1.35;background:#fff}
  .ops button:hover,.ops button:focus-visible{border-color:var(--azul);background:#f3f7ff}.ops .lt{width:26px;height:26px;border-radius:8px;display:grid;place-items:center;color:#fff;font-weight:800;font-size:13px;background:var(--cinza)}
  .modal canvas.zoomq{width:100%;height:auto;border:1px solid var(--borda);border-radius:10px;display:block;margin-bottom:12px}.outro{display:flex;gap:8px;margin-top:8px}.outro input{flex:1;min-width:0;min-height:var(--alvo);border:1px solid var(--borda);border-radius:12px;padding:0 12px;font:inherit}
  .ops-fixas{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;padding-top:10px;border-top:1px solid var(--borda)}.ops-fixas .bt{flex:1 1 200px;min-height:48px}
  .leit li.fora{opacity:.85}.leit li.sep{cursor:default;font-size:12.5px;color:var(--cinza)}
  .modal .conta{font-size:12px;color:var(--cinza);font-weight:700}`;
  document.head.appendChild(css);

  // ---------- destacador (ferramenta nova; as outras não mudam) ----------
  const bd = document.createElement("button"); bd.className = "f"; bd.dataset.ferr = "destacador"; bd.title = "Destacador (D): faixa transparente sobre o texto";
  bd.innerHTML = `<svg viewBox="0 0 24 24"><path d="M9 14l-3 3v2h4l2-2M9 14l8-9 4 4-9 8-3-3z"/><path d="M3 22h18"/></svg>`;
  document.querySelector('[data-ferr="circulo"]').after(bd);
  bd.addEventListener("click", () => S.escolherFerr("destacador"));
  if (T.ferr === "destacador") S.escolherFerr("destacador");

  // ---------- leitura (refeita só quando as marcas, as anotações ou as respostas mudam) ----------
  function tela(v) { // estrutura da imagem original, uma vez por imagem
    if (!v) return null; const cc = F && cantosDe(v.id), chave = v.hash + (cc ? "|" + cc.join(";") : ""), ja = st.telas.get(chave); if (ja) return ja;
    const im = S.imagem(v); if (!im) return null;
    const cv = document.createElement("canvas"); cv.width = im.naturalWidth; cv.height = im.naturalHeight;
    const g = cv.getContext("2d", { willReadFrequently: true }); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0);
    if (F) { const t = { largura: cv.width, altura: cv.height, print: [], estrutura: null, pronta: false, chave }; st.telas.set(chave, t); let px; try { px = g.getImageData(0, 0, cv.width, cv.height); } catch (_) { px = null; }
      if (px) { F.preparar(chave, px, cantosDe(v.id)).then((o) => { Object.assign(t, o, { pronta: true }); redesenhar(); }, falhou); return t; } }
    let t; try { t = L.daImagem(g.getImageData(0, 0, cv.width, cv.height)); }
    catch (e) { t = { largura: cv.width, altura: cv.height, print: [], estrutura: null, erro: e.message }; }   // imagem que o navegador não deixa ler: só coordenadas
    st.telas.set(chave, t); return t;
  }
  const cantosDe = (vid) => (r().estado.leitura_cantos || {})[vid] || null;
  function falhou(e) { if (!F) return; console.warn("interpretação de imagens indisponível, seguindo só com posições:", e && e.message); F = null; st.telas.clear(); st.leituras.clear(); st.pedidas.clear(); S.aviso("Não foi possível ler os textos da imagem neste aparelho. A leitura segue pelas posições.", true); redesenhar(); }
  const estadoPrint = (vid) => { const s = r().estado; s.leitura_print = s.leitura_print || {}; return s.leitura_print[vid] || { ligada: false, descartadas: [] }; };
  function leitura(vid) {
    const rv = r(), v = rv.versao(vid), t = tela(v); if (!t || (F && !t.pronta)) return null;
    const s = rv.estado, ep = estadoPrint(vid), formas = rv.marcas(vid), an = s.anotacoes.filter((a) => a.versao === vid), es = s.esclarecimentos.filter((e) => e.versao === vid);
    const ass = JSON.stringify([t.chave || v.hash, formas.map((f) => [f.id, f.pontos, f.texto, f.espessura]), an.map((a) => [a.marcacao, a.texto]), es.map((e) => [e.chave, e.resposta]), ep]);
    const k = s.id + "|" + vid, ja = st.leituras.get(k); if (ja && ja.ass === ass) { registrarLeitura(s, vid, ja.l); return ja.l; }
    if (F) registrarLeitura(s, vid, null);
    if (F) { // no trabalhador: volta quando estiver pronta; se as marcas mudaram no meio, a resposta velha é descartada
      if (st.pedidas.get(k) === ass) return null; st.pedidas.set(k, ass);
      F.interpretar(t.chave, { formas, anotacoes: an, respostas: es, usarPrint: ep.ligada, descartadas: ep.descartadas, aceitas: ep.aceitas || [], hash: v.hash }).then((l) => { if (st.pedidas.get(k) !== ass) return; l.no_print = t.print.length; l.avisos = L.avisosDoPrint(t, ep); st.leituras.set(k, { ass, l }); if (r().estado === s) registrarLeitura(s, vid, l); redesenhar(); }, (e) => (/não preparada/.test(e.message) ? (st.telas.delete(t.chave), st.pedidas.delete(k), redesenhar()) : falhou(e))); return null; }
    const l = L.ler({ imagem: { largura: t.largura, altura: t.altura, hash: v.hash }, estrutura: t.estrutura, formas, anotacoes: an, respostas: es,
      ignoradas: ep.descartadas, doPrint: L.marcasDoPrint(t, ep) });
    l.no_print = t.print.length; l.avisos = L.avisosDoPrint(t, ep); st.leituras.set(k, { ass, l });
    registrarLeitura(s, vid, l); return l;
  }
  /** o registro que a tela de demandas (etapa 8) consulta: leitura terminada, das marcas de agora, com as dúvidas em aberto. Enquanto lê (l = null), fica "lendo" e segura */
  function registrarLeitura(s, vid, l) {
    const antes = JSON.stringify((s.leituras || {})[vid] || null), modo = F ? "textos" : "posicoes";
    if (!l) C.leituraVencida(s, vid, "lendo", modo); else C.leituraFeita(s, vid, { modo, em_aberto: abertos(l), avisos: l.avisos });
    if (JSON.stringify(s.leituras[vid]) !== antes) S.salvar();
  }
  const vista = (vid) => leitura(vid) || (F && (st.leituras.get(r().estado.id + "|" + vid) || {}).l) || null;   // só para MOSTRAR enquanto a nova não chega; quem envia usa leitura()
  const esperar = async (vid) => { for (let i = 0; i < (F ? 500 : 100); i++) { const l = leitura(vid); if (l) return l; await new Promise((ok) => setTimeout(ok, 80)); } return null; };
  const doPrint = (id) => /^P\d+-/.test(id);                             // marca que já veio desenhada na imagem
  const abertos = (l) => l.conflitos.filter((c) => !c.resposta);

  // ---------- painel ----------
  const card = document.createElement("div"); card.className = "card"; card.dataset.card = "leitura"; card.id = "cardLeit";
  card.innerHTML = `<h3><button class="abre" data-abre="leitura" aria-expanded="true">Leitura das marcações</button> <span class="selo" id="nLeit">0</span></h3>
    <div class="duv" id="duv" hidden><span id="duvTxt"></span><button class="bt" id="btEsclarecer">Responder</button></div>
    <div class="duv fora" id="foraAv" role="status" hidden></div>
    <ol class="lst leit" id="listaLeit"></ol>
    <div class="fino" id="fino" hidden><div><b id="finoTit"></b><br><span class="seg" id="finoSeg" style="margin-top:6px"><button data-ext="ponta" class="on">Ponta</button><button data-ext="cauda">Início</button></span></div>
      <div class="cruz"><button class="bt" data-dx="-1" data-dy="0" aria-label="1 px para a esquerda">◀</button><button class="bt" data-dx="0" data-dy="-1" aria-label="1 px para cima">▲</button><button class="bt" data-dx="0" data-dy="1" aria-label="1 px para baixo">▼</button><button class="bt" data-dx="1" data-dy="0" aria-label="1 px para a direita">▶</button></div></div>
    <div class="leit-ac"><button class="bt" id="btLerPrint"></button><button class="bt" id="btMostrar" aria-pressed="true">Ocultar alvos</button><button class="bt" id="btTextoLeit">Ver texto que segue</button><button class="bt" id="btCantos" hidden>Marcar os 4 cantos da tela</button></div>`;
  const encaixar = () => { const d = document.querySelector('[data-card="decisao"]'); if (d.nextElementSibling !== card) d.after(card); };   // logo abaixo da decisão, acima das observações da etapa 7
  encaixar();
  card.querySelector(".abre").onclick = () => S.abrirCard("leitura", card.classList.contains("fechado"));
  const xy = (p) => `${Math.round(p.x)}, ${Math.round(p.y)}`;
  const ondeItem = (i) => (i.ponta ? `ponta (${xy(i.ponta)}) · ${i.direcao}` : i.tipo === "circulo" ? `centro (${xy(i.centro)}) · raios ${Math.round(i.raio_x)} × ${Math.round(i.raio_y)}` : `(${Math.round(i.caixa.x0)}, ${Math.round(i.caixa.y0)}) a (${Math.round(i.caixa.x1)}, ${Math.round(i.caixa.y1)})`);
  function alvoItem(i, l) {
    if (i.descartada) return "ignorada, como você respondeu";
    if (i.ligado_a) return "texto da marcação " + i.ligado_a.join(" e ");
    if (l.conflitos.some((c) => !c.resposta && c.numeros.includes(i.n))) return "em dúvida: responda acima";
    return i.alvos.length ? i.alvos.map((a) => a.descricao).join("; ") : i.solto ? "comentário geral" : "sem alvo identificado";
  }
  function painel() {
    const v = visor(), nova = v && v.vid ? leitura(v.vid) : null, l = nova || (v && v.vid ? vista(v.vid) : null), ep = v && v.vid ? estadoPrint(v.vid) : { ligada: false }, pode = r().pode(T.eu, "marcar");
    const ass = JSON.stringify([v && v.vid, !!nova, l && l.itens, l && l.conflitos, st.foco, st.fora, st.extremo, st.mostrar, ep, T.eu]); if (ass === st.assinatura) return; st.assinatura = ass;
    if (!l) { $("nLeit").textContent = "…"; $("listaLeit").innerHTML = `<li class="q" style="cursor:default">${F ? "Lendo a imagem e os textos dela, aqui no aparelho…" : "Lendo a imagem…"}</li>`; $("duv").hidden = $("fino").hidden = $("foraAv").hidden = true; return; }
    const ab = abertos(l); if (st.foco != null && !l.itens.some((i) => i.n === st.foco)) st.foco = null;
    $("nLeit").textContent = !nova ? "lendo…" : ab.length ? `${ab.length} dúvida(s)` : `${l.itens.length} lida(s)`; $("nLeit").className = "selo " + (ab.length ? "ag" : l.itens.length ? "ok" : "");
    $("foraAv").hidden = !(l.avisos || []).length; $("foraAv").textContent = (l.avisos || []).map((a) => a[0].toUpperCase() + a.slice(1)).join(" ") + (!ep.ligada ? " Toque em “Ler marcas do print”." : " Confira no fim da lista.");
    $("duv").hidden = !ab.length; if (ab.length) $("duvTxt").textContent = ab[0].pergunta; $("btEsclarecer").disabled = !r().pode(T.eu, "comentar");
    $("listaLeit").innerHTML = l.itens.length ? l.itens.map((i) => { const dv = ab.some((c) => c.numeros.includes(i.n));
      return `<li data-n="${esc(i.n)}" class="${i.n === st.foco ? "foco" : dv ? "duvida" : ""}"><span class="nb" style="background:${/^#[0-9a-f]{6}$/i.test(i.cor || "") ? i.cor : "#2f6bff"}">${esc(i.n)}</span><div class="tx"><b>${esc(i.rotulo)}</b>${i.texto ? ` “${esc(i.texto)}”` : ""}${i.origem === "print" ? " <small>· já no print</small>" : ""}
        <span class="al">${esc(alvoItem(i, l))}</span><span class="xy">${esc(ondeItem(i))}</span></div>${!pode ? "" : i.descartada && i.marcacoes.every((k) => ep.descartadas.includes(k)) ? `<button class="tirar" data-voltar="${esc(i.marcacoes.join(" "))}">É marca</button>` : i.origem === "print" ? `<button class="tirar" data-tirar="${esc(i.marcacoes.join(" "))}">Não é marca</button>` : ""}</li>`; }).join("")
      : `<li class="q" style="cursor:default">Marque a tela: aqui aparece o ponto exato e o que cada marcação pega.</li>`;
    const fo = foraDaLeitura(v.vid); if (st.fora && !fo.some((m) => m.id === st.fora)) st.fora = null;
    if (fo.length) $("listaLeit").insertAdjacentHTML("beforeend", `<li class="sep q">Fora da leitura (${fo.length}): parecem da própria imagem, ou você tirou. Toque para ver onde fica. Se for marca sua, toque em “É marca”.</li>` + fo.map((m) => `<li data-fora="${esc(m.id)}" class="fora ${m.id === st.fora ? "foco" : ""}"><span class="nb" style="background:${/^#[0-9a-f]{6}$/i.test(m.cor || "") ? m.cor : "#6b7280"}">·</span><div class="tx"><b>${esc(L.ROT[m.tipo] || "Traço")}</b> <small>· ${ep.descartadas.includes(m.id) ? "você tirou" : "possível marca"}</small></div>${pode ? `<button class="tirar" data-voltar="${esc(m.id)}">É marca</button>` : ""}</li>`).join(""));
    const f = l.itens.find((i) => i.n === st.foco), podeFino = !!f && f.origem === "marcacao" && f.marcacoes.length === 1 && pode;
    $("fino").hidden = !podeFino; if (podeFino) { $("finoTit").textContent = "Ajuste fino de 1 px"; $("finoSeg").style.display = f.ponta && !f.a_mao ? "" : "none"; document.querySelectorAll("[data-ext]").forEach((b) => b.classList.toggle("on", b.dataset.ext === st.extremo)); }
    const gm = l.geometria; $("btCantos").hidden = !F || !pode || !gm || (gm.tipo === "reta" && gm.confiavel); $("btCantos").textContent = gm && gm.tipo === "cantos" ? "Refazer os 4 cantos" : "Marcar os 4 cantos da tela";
    const bp = $("btLerPrint"), talvez = ((tela(r().versao(v.vid)) || {}).possiveis || []).length; bp.textContent = ep.ligada ? "Não usar as marcas do print" : l.no_print ? `Ler marcas do print (${l.no_print})` : talvez ? `Ver possíveis marcas (${talvez})` : "Sem marcas no print"; bp.disabled = !pode || (!ep.ligada && !l.no_print && !talvez);
    $("btMostrar").textContent = st.mostrar ? "Ocultar alvos" : "Mostrar alvos"; $("btMostrar").setAttribute("aria-pressed", String(st.mostrar)); $("btTextoLeit").disabled = !l.itens.length;
  }
  $("listaLeit").addEventListener("click", (e) => {
    const t = e.target.closest("[data-tirar]"); if (t) { tirar(visor().vid, t.dataset.tirar.split(" ")); return; }
    const vo = e.target.closest("[data-voltar]"); if (vo) { const vid = visor().vid, ep = estadoPrint(vid), ids = vo.dataset.voltar.split(" "), po = ((tela(r().versao(vid)) || {}).possiveis || []).map((m) => m.id); gravarPrint(vid, { ...ep, descartadas: ep.descartadas.filter((k) => !ids.includes(k)), aceitas: [...new Set([...(ep.aceitas || []), ...ids.filter((k) => po.includes(k))])] }); return; }
    const fr = e.target.closest("[data-fora]"); if (fr) { st.fora = st.fora === fr.dataset.fora ? null : fr.dataset.fora; redesenhar(); return; }
    const li = e.target.closest("[data-n]"); if (li) { const n = /^P/.test(li.dataset.n) ? li.dataset.n : +li.dataset.n; st.foco = st.foco === n ? null : n; st.extremo = "ponta"; redesenhar(); }
  });
  /** "Não é marca": sai da leitura e as dúvidas dela somem junto; volta com "É marca" */
  function tirar(vid, ids) { const ep = estadoPrint(vid); gravarPrint(vid, { ...ep, descartadas: [...new Set([...ep.descartadas, ...ids])] }); }
  /** o que a leitura do print deixou de lado: nunca gera pergunta, mas fica à vista */
  const foraDaLeitura = (vid) => { const t = tela(r().versao(vid)); return !t || (F && !t.pronta) ? [] : L.foraDoPrint(t, estadoPrint(vid)); };
  function gravarPrint(vid, o) { r().estado.leitura_print[vid] = o; S.depois(); }
  $("btLerPrint").onclick = () => { const vid = visor().vid, ep = estadoPrint(vid); gravarPrint(vid, { ligada: !ep.ligada, descartadas: ep.descartadas.filter((k) => !doPrint(k)), aceitas: [] }); if (!ep.ligada) { const k = foraDaLeitura(vid).length; S.aviso("Marcas do print lidas. " + (k ? `${k === 1 ? "1 traço ficou" : k + " traços ficaram"} fora: confira no fim da lista.` : "Confira a lista e tire o que não for marca.")); } };
  $("btMostrar").onclick = () => { st.mostrar = !st.mostrar; redesenhar(); };
  $("btTextoLeit").onclick = () => { const l = leitura(visor().vid); if (l) S.modal(`<h4>Texto que segue com a imagem marcada</h4><p>Entra no fim da sua mensagem, à vista, para quem recebe não precisar adivinhar.</p><pre>${esc(L.paraTexto(l))}</pre><div class="acoes"><button class="bt pri" data-fechar>Fechar</button></div>`); };
  $("btCantos").onclick = () => marcarCantos(visor().vid);
  $("btEsclarecer").onclick = () => esclarecer(visor().vid);

  // ---------- ajuste fino ----------
  function mover(dx, dy, juntar) {
    const v = visor(), l = leitura(v.vid), i = l && l.itens.find((k) => k.n === st.foco); if (!i || i.origem !== "marcacao" || i.marcacoes.length !== 1 || !r().pode(T.eu, "marcar")) return false;
    const f = r().marcas(v.vid).find((k) => k.id === i.marcacoes[0]), so = f.tipo === "seta" ? (st.extremo === "cauda" ? 0 : f.pontos.length - 1) : null;
    try { S.tic(); r().ajustar(T.eu, v.vid, f.id, f.pontos.map((p, k) => (so == null || k === so ? [+(p[0] + dx).toFixed(2), +(p[1] + dy).toFixed(2), ...p.slice(2)] : p)), { juntar }); S.depois(); return true; }
    catch (e) { S.aviso(e.motivo || e.message, true); return false; }
  }
  card.addEventListener("click", (e) => { const b = e.target.closest("[data-dx]"); if (b) mover(+b.dataset.dx, +b.dataset.dy, true); const x = e.target.closest("[data-ext]"); if (x) { st.extremo = x.dataset.ext; redesenhar(); } });
  document.addEventListener("keydown", (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || $("veu").classList.contains("vis") || e.ctrlKey || e.metaKey || e.altKey || document.activeElement?.id === "alcaDir") return;
    if (e.key.toLowerCase() === "d" && r().pode(T.eu, "marcar")) { if (!T.marcando) S.marcarAlteracoes(true); return S.escolherFerr("destacador"); }
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d || st.foco == null) return;
    const k = e.shiftKey ? 10 : 1; if (mover(d[0] * k, d[1] * k, true)) e.preventDefault();
  });

  const inclinado = (k) => Math.abs(k[0][1] - k[1][1]) > 1.5 || Math.abs(k[0][0] - k[3][0]) > 1.5;
  // ---------- alvo e ponta desenhados por cima (só na tela; nunca na imagem enviada) ----------
  const proto = Object.getPrototypeOf(S.visores()[0]), antes = proto.desenhar;
  proto.desenhar = function () {
    antes.call(this);
    try { if (st.mostrar && this.vid) sobrepor(this); } catch (_) { /* a leitura nunca atrapalha a marcação */ }
    if (this === visor()) try { painel(); } catch (e) { console.error("leitura das marcações:", e); }
  };
  const redesenhar = () => S.visores().forEach((v) => v.desenhar());
  function sobrepor(v) {
    const l = vista(v.vid); if (!l) return; const c = v.ctx, z = v.vista.z, X = (x) => v.vista.x + x * z, Y = (y) => v.vista.y + y * z; c.save(); c.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    const caixa = (o, cor, forte) => { const q = o.caixa, k = o.cantos && inclinado(o.cantos) ? o.cantos : null; if (k) { c.strokeStyle = cor; c.lineWidth = forte ? 2.5 : 1.5; c.setLineDash([6, 4]); c.beginPath(); k.forEach((p, i) => c[i ? "lineTo" : "moveTo"](X(p[0]), Y(p[1]))); c.closePath(); c.stroke(); if (forte) { c.globalAlpha = 0.1; c.fillStyle = cor; c.fill(); c.globalAlpha = 1; } c.setLineDash([]); return; } c.strokeStyle = cor; c.lineWidth = forte ? 2.5 : 1.5; c.setLineDash([6, 4]); c.strokeRect(X(q.x0), Y(q.y0), (q.x1 - q.x0) * z, (q.y1 - q.y0) * z); if (forte) { c.globalAlpha = 0.1; c.fillStyle = cor; c.fillRect(X(q.x0), Y(q.y0), (q.x1 - q.x0) * z, (q.y1 - q.y0) * z); c.globalAlpha = 1; } c.setLineDash([]); };
    for (const i of l.itens) {
      if (i.descartada || i.ligado_a) continue; const foco = v === visor() && i.n === st.foco, dv = l.conflitos.find((k) => !k.resposta && k.numeros.includes(i.n));
      if (dv) { for (const o of dv.opcoes.filter((o) => o.caixa && o.id !== "entre")) caixa(o, "#b26b00", foco); } else for (const a of i.alvos) if (a.tipo !== "regiao" || foco) caixa(a, "#0d4bd1", foco);
      if (i.ponta && (foco || dv)) { const x = X(i.ponta.x), y = Y(i.ponta.y); for (const [cor, w] of [["#fff", 4], ["#0a2a6b", 1.6]]) { c.strokeStyle = cor; c.lineWidth = w; c.beginPath(); c.arc(x, y, 9, 0, 7); c.moveTo(x - 15, y); c.lineTo(x - 4, y); c.moveTo(x + 4, y); c.lineTo(x + 15, y); c.moveTo(x, y - 15); c.lineTo(x, y - 4); c.moveTo(x, y + 4); c.lineTo(x, y + 15); c.stroke(); } }
      if (dv) { const p = i.ponta ? [X(i.ponta.x) + 20, Y(i.ponta.y) - 20] : [X(i.caixa.x1) + 6, Y(i.caixa.y0) - 6]; c.beginPath(); c.arc(p[0], p[1], 11, 0, 7); c.fillStyle = "#b26b00"; c.fill(); c.fillStyle = "#fff"; c.font = "800 14px Segoe UI, Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("?", p[0], p[1] + 0.5); }
    }
    const fo = v === visor() && st.fora && foraDaLeitura(v.vid).find((m) => m.id === st.fora); if (fo) caixa(fo, "#6b21a8", true);
    c.restore();
  }

  // ---------- pergunta: uma dúvida por vez, com o pedaço da tela ampliado ----------
  const CORES = ["#0d4bd1", "#b26b00", "#11894b", "#8a2be2", "#c62828"];
  function esclarecer(vid, depois) {
    const l = leitura(vid); if (!l) { if (F) { S.modal(`<div class="conta">Conferindo a resposta na imagem…</div><div class="acoes"><button class="bt" data-fechar>Fechar</button></div>`); const rev = T.ativa; esperar(vid).then((q) => { if (q && T.ativa === rev && $("veu").classList.contains("vis")) esclarecer(vid, depois); }); } return; } const ab = abertos(l);
    if (!ab.length) { S.fecharModal(); redesenhar(); if (depois) depois(); return; }
    if (!r().pode(T.eu, "comentar")) return S.aviso(`${S.pessoa(T.eu).nome} não pode responder.`, true);
    const c = ab[0]; let k = 0; const ops = c.opcoes.map((o) => ({ ...o, i: o.caixa && c.tipo !== "confirmar_texto" ? k++ : null })), texto = c.tipo === "confirmar_texto";
    // as duas saídas estão sempre na janela. Dúvida entre marcas (de qual delas é o texto, qual pedido vale) não some tirando uma marca: volta para a pessoa corrigir
    const naoMarca = c.marcacoes.length > 0 && !["texto_dividido", "pedidos_opostos", "texto_diverge"].includes(c.tipo), semOpcao = !c.opcoes.some((o) => /^Nenhuma das opções|^A nenhuma/.test(o.rotulo));
    S.modal(`<div class="conta">${ab.length > 1 ? `Dúvida 1 de ${ab.length}` : "Uma dúvida antes de seguir"}</div><h4>${esc(c.pergunta)}</h4><canvas class="zoomq" id="zoomq" width="1040" height="420"></canvas>
      <div class="ops">${ops.map((o, j) => `<button data-op="${j}"><span class="lt" ${o.i != null ? `style="background:${CORES[o.i % CORES.length]}"` : ""}>${"ABCDEFGH"[j]}</span><span>${esc(o.rotulo)}</span></button>`).join("")}</div>${texto ? `<form class="outro" id="outroTx"><input id="outroIn" maxlength="120" placeholder="Ou escreva como está na tela" aria-label="Escreva como está na tela"><button class="bt">Usar este</button></form>` : ""}
      ${naoMarca || semOpcao ? `<div class="ops-fixas">${semOpcao ? `<button class="bt" id="opNenhuma">Nenhuma das opções</button>` : ""}${naoMarca ? `<button class="bt" id="opNaoMarca">Não é marca</button>` : ""}</div>` : ""}
      <div class="acoes"><button class="bt" data-fechar>Voltar e corrigir a marcação</button></div>`);
    const responder = (id, rotulo) => { try { S.tic(); r().esclarecer(T.eu, vid, { chave: c.chave, tipo: c.tipo, pergunta: c.pergunta, resposta: id, rotulo }); S.depois(); esclarecer(vid, depois); } catch (e) { S.aviso(e.motivo || e.message, true); } };
    if (texto) $("outroTx").onsubmit = (e) => { e.preventDefault(); const t = $("outroIn").value.replace(/\s+/g, " ").trim(); if (t) responder("=" + t, `“${t}”`); };
    recorte($("zoomq"), vid, c, ops);
    if (naoMarca) $("opNaoMarca").onclick = () => { if (!r().pode(T.eu, "marcar")) return S.aviso(`${S.pessoa(T.eu).nome} não pode tirar marcações.`, true); S.tic(); tirar(vid, c.marcacoes); S.aviso("Tirada da leitura. Para voltar atrás, toque em “É marca” na lista."); esclarecer(vid, depois); };
    if (semOpcao) $("opNenhuma").onclick = () => {
      if (c.nenhuma) return responder("nenhuma", L.NENHUMA.rotulo); const o = c.opcoes.find((k) => ["area", "vazio"].includes(k.id)); if (o) return responder(o.id, o.rotulo); if (c.tipo === "geometria") return marcarCantos(vid, depois);
      S.fecharModal(); S.aviso("Nada foi escolhido e a dúvida continua aberta. Corrija a marcação ou o texto e siga.");
    };
    document.querySelectorAll(".ops [data-op]").forEach((b) => (b.onclick = () => {
      const o = ops[+b.dataset.op]; if (o.acao === "cantos") return marcarCantos(vid, depois); responder(o.id, o.rotulo);
    }));
  }
  function recorte(cv, vid, c, ops) {
    const im = S.imagem(r().versao(vid)), l = leitura(vid); if (!im) return; const itens = l.itens.filter((i) => c.numeros.includes(i.n)), W = im.naturalWidth, H = im.naturalHeight, e = Math.max(1, W / 1280);
    let x0, y0, x1, y1; const cs = ops.filter((o) => o.caixa).map((o) => o.caixa);
    if (c.tipo === "geometria") { x0 = y0 = 0; x1 = W; y1 = H; }
    else if (c.tipo === "confirmar_texto") { const q = cs[0]; const f = 0.6 * (q.y1 - q.y0); x0 = q.x0 - f; x1 = q.x1 + f; y0 = q.y0 - f; y1 = q.y1 + f; if (x1 - x0 > 12 * (y1 - y0)) x1 = x0 + 12 * (y1 - y0); }
    else if (c.ponto) { const p = c.ponto; x0 = p[0] - 200 * e; x1 = p[0] + 200 * e; y0 = Math.min(p[1] - 60 * e, ...cs.map((q) => q.y0 - 10)); y1 = Math.max(p[1] + 60 * e, ...cs.map((q) => q.y1 + 10)); }
    else { const q = [...itens.map((i) => i.caixa), ...cs]; x0 = Math.min(...q.map((k) => k.x0)) - 30; x1 = Math.max(...q.map((k) => k.x1)) + 30; y0 = Math.min(...q.map((k) => k.y0)) - 20; y1 = Math.max(...q.map((k) => k.y1)) + 20; }
    const raz = cv.width / cv.height; if ((x1 - x0) / (y1 - y0) < raz) { const m = (x0 + x1) / 2, w = (y1 - y0) * raz; x0 = m - w / 2; x1 = m + w / 2; } else { const m = (y0 + y1) / 2, h = (x1 - x0) / raz; y0 = m - h / 2; y1 = m + h / 2; }
    const z = cv.width / (x1 - x0), g = cv.getContext("2d"); g.fillStyle = "#e9eef7"; g.fillRect(0, 0, cv.width, cv.height); g.setTransform(z, 0, 0, z, -x0 * z, -y0 * z); g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.drawImage(im, 0, 0);
    r().marcas(vid).forEach((f) => C.desenharForma(g, f)); g.lineWidth = 3 / z;
    const contorno = (o) => { const k = o.cantos || [[o.caixa.x0, o.caixa.y0], [o.caixa.x1, o.caixa.y0], [o.caixa.x1, o.caixa.y1], [o.caixa.x0, o.caixa.y1]]; g.beginPath(); k.forEach((p, i) => g[i ? "lineTo" : "moveTo"](p[0], p[1])); g.closePath(); g.stroke(); };
    if (c.tipo === "geometria") { g.strokeStyle = "#0d4bd1"; for (const [a, b] of (tela(r().versao(vid)) || {}).guias || []) { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); } return; }
    if (c.tipo === "confirmar_texto") { g.strokeStyle = "#b26b00"; const o = ops.find((q) => q.caixa); if (o) contorno(o); return; }
    for (const o of ops) if (o.caixa) { const q = o.caixa, cor = CORES[o.i % CORES.length]; g.strokeStyle = cor; contorno(o); g.fillStyle = cor; const lx = Math.max(q.x0, x0) + 4 / z, b = 34 / z, ly = o.id === "entre" ? q.y0 - b / 2 : q.y0 + ((q.y1 - q.y0) - b) / 2; const dx = o.id === "entre" ? b * 1.3 : 0; g.fillRect(lx + dx, ly, b, b); g.fillStyle = "#fff"; g.font = `800 ${22 / z}px Segoe UI, Arial`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("ABCDEFGH"[ops.indexOf(o)], lx + dx + b / 2, ly + b / 2); }
  }

  // ---------- foto difícil de alinhar: a pessoa mostra os quatro cantos da tela, com o dedo, a caneta ou o mouse ----------
  function marcarCantos(vid, depois) {
    const v = r().versao(vid), im = S.imagem(v); if (!im || !F) return; const W = im.naturalWidth, H = im.naturalHeight, P = (cantosDe(vid) || [[0.12, 0.12], [0.88, 0.12], [0.88, 0.88], [0.12, 0.88]].map(([x, y]) => [x * W, y * H])).map((p) => [...p]), nomes = ["em cima à esquerda", "em cima à direita", "embaixo à direita", "embaixo à esquerda"];
    S.modal(`<div class="conta">Alinhar a foto</div><h4>Arraste cada ponto até um canto da tela fotografada</h4><canvas class="zoomq" id="cantosq" tabindex="0" aria-label="Quatro cantos da tela. Tab troca o canto; setas movem." style="touch-action:none;cursor:grab"></canvas><p id="cantosTx" style="margin:0 0 10px;font-size:13px"></p>
      <div class="acoes"><button class="bt pri" id="cantosOk">Usar estes cantos</button>${cantosDe(vid) ? `<button class="bt" id="cantosNao">Voltar ao alinhamento automático</button>` : ""}<button class="bt" data-fechar>Cancelar</button></div>`);
    const cv = $("cantosq"), raz = Math.min(1040 / W, 640 / H); cv.width = Math.round(W * raz); cv.height = Math.round(H * raz); const g = cv.getContext("2d"); let ativo = 0, preso = false;
    const convexo = () => P.every((p, i) => { const a = P[(i + 1) % 4], b = P[(i + 2) % 4]; return (a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0]) > 0.002 * W * H; });
    const pinta = () => { g.drawImage(im, 0, 0, cv.width, cv.height); const q = P.map((p) => [p[0] * raz, p[1] * raz]), ok = convexo(); g.lineWidth = 3; g.strokeStyle = ok ? "#0d4bd1" : "#c62828"; g.beginPath(); q.forEach((p, i) => g[i ? "lineTo" : "moveTo"](...p)); g.closePath(); g.stroke(); q.forEach((p, i) => { g.beginPath(); g.arc(p[0], p[1], i === ativo ? 17 : 13, 0, 7); g.fillStyle = "#ffffffaa"; g.fill(); g.lineWidth = i === ativo ? 5 : 3; g.stroke(); g.beginPath(); g.moveTo(p[0] - 7, p[1]); g.lineTo(p[0] + 7, p[1]); g.moveTo(p[0], p[1] - 7); g.lineTo(p[0], p[1] + 7); g.lineWidth = 1.5; g.stroke(); }); $("cantosOk").disabled = !ok; $("cantosTx").textContent = ok ? `Canto escolhido: ${nomes[ativo]}. No teclado, Tab troca de canto e as setas movem.` : "Os pontos se cruzaram: deixe cada um no seu canto."; };
    const onde = (e) => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * W, (e.clientY - b.top) / b.height * H]; }, por = (p) => { P[ativo] = [Math.max(0, Math.min(W, p[0])), Math.max(0, Math.min(H, p[1]))].map((k) => +k.toFixed(1)); pinta(); };
    cv.onpointerdown = (e) => { const p = onde(e); ativo = P.map((q, i) => [Math.hypot(q[0] - p[0], q[1] - p[1]), i]).sort((a, b) => a[0] - b[0])[0][1]; preso = true; cv.setPointerCapture(e.pointerId); por(p); }; cv.onpointermove = (e) => { if (preso) por(onde(e)); }; cv.onpointerup = cv.onpointercancel = () => { preso = false; };
    cv.onkeydown = (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], k = (e.shiftKey ? 10 : 1) / raz; if (d) { e.preventDefault(); por([P[ativo][0] + d[0] * k, P[ativo][1] + d[1] * k]); } else if (e.key === "Tab" && !(e.shiftKey ? ativo === 0 : ativo === 3)) { e.preventDefault(); ativo += e.shiftKey ? -1 : 1; pinta(); } };
    const guardar = (c) => { const s = r().estado; s.leitura_cantos = s.leitura_cantos || {}; if (c) s.leitura_cantos[vid] = c; else delete s.leitura_cantos[vid]; S.depois(); if (depois) esclarecer(vid, depois); else S.fecharModal(); };
    $("cantosOk").onclick = () => guardar(P); if ($("cantosNao")) $("cantosNao").onclick = () => guardar(null); pinta();
  }

  // ---------- imagem que já chega marcada: antes de seguir, diz quantas marcas viu e não leu. Só quando há marca clara (seta, volta em torno de um texto); o resto fica só no aviso ----------
  const marcasPorLer = (vid) => { const ep = estadoPrint(vid), t = tela(r().versao(vid)); return !ep.ligada && !ep.visto && t ? (F ? t.claras || 0 : t.print.filter((m) => m.tipo === "seta" && m.confianca !== "baixa").length) : 0; };
  function oferecerLeitura(vid, depois) {
    const t = tela(r().versao(vid)), n = t.print.length, ep = estadoPrint(vid); if (!r().pode(T.eu, "marcar")) { gravarPrint(vid, { ...ep, visto: true }); return depois(); }
    S.modal(`<div class="conta">Antes de seguir</div><h4>Esta imagem já veio com ${n === 1 ? "1 marca desenhada, ainda não lida" : n + " marcas desenhadas, ainda não lidas"}.</h4><canvas class="zoomq" id="zoomq"></canvas>
      <div class="ops-fixas"><button class="bt pri" id="opLer">Ler as marcas</button><button class="bt" id="opSemLer">Seguir sem ler</button></div><div class="acoes"><button class="bt" data-fechar>Voltar</button></div>`);
    const im = S.imagem(r().versao(vid)), cv = $("zoomq"), z = Math.min(1040 / im.naturalWidth, 640 / im.naturalHeight), g = cv.getContext("2d"); cv.width = im.naturalWidth * z; cv.height = im.naturalHeight * z; g.drawImage(im, 0, 0, cv.width, cv.height); g.strokeStyle = "#0d4bd1"; g.lineWidth = 3; g.setLineDash([8, 5]);
    for (const m of t.marcas || t.print) g.strokeRect(m.caixa.x0 * z - 5, m.caixa.y0 * z - 5, (m.caixa.x1 - m.caixa.x0) * z + 10, (m.caixa.y1 - m.caixa.y0) * z + 10);
    $("opLer").onclick = () => { S.fecharModal(); gravarPrint(vid, { ...ep, ligada: true }); depois(); }; $("opSemLer").onclick = () => { S.fecharModal(); gravarPrint(vid, { ...ep, visto: true }); depois(); };
  }

  // ---------- trava: com dúvida em aberto, a imagem marcada e o pedido de ajustes esperam a resposta ----------
  const ACOES = ["btEnviar", "btAnexar", "btMandar", "btAjustes"]; let livre = false;
  const assinar = (vid) => C.fnv(JSON.stringify(r().marcas(vid)));
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("button"); if (!b || !ACOES.includes(b.id) || livre || b.disabled) return;
    const im = T.pend.img, vids = b.id === "btMandar" ? (im ? [im.vid] : []) : b.id === "btAjustes" ? [r().estado.proposta, r().estado.atual].filter(Boolean) : [visor().vid];
    if (!vids.length) return;                                              // mensagem só de texto ou áudio: não depende das marcações
    e.preventDefault(); e.stopImmediatePropagation(); const rev = T.ativa;
    (async () => {
      for (const vid of vids) {
        const l = await esperar(vid); if (T.ativa !== rev) return;
        if (!l) return S.aviso("Ainda não deu para ler a imagem. Tente de novo em instantes.", true);
        if (abertos(l).length) return esclarecer(vid, () => b.click());
        if (marcasPorLer(vid)) return oferecerLeitura(vid, () => b.click());
      }
      if (b.id === "btMandar") {
        const vid = vids[0], l = leitura(vid);
        if (im.marcas !== assinar(vid)) { T.pend.img = null; $("anexoImg").hidden = true; return S.aviso("As marcações mudaram depois de anexar. Toque em “Imagem marcada” para anexar a imagem de agora.", true); }
        const cx = $("novoMsg"), meu = (st.ultima ? cx.value.replace(st.ultima, "") : cx.value).trim();   // envio repetido: troca a leitura anterior pela de agora
        if (l.itens.length || l.avisos.length) {
          const cabe = 4000 - meu.length - 2; if (cabe < 400) return S.aviso("Sua mensagem está longa demais para levar a leitura das marcações junto. Encurte um pouco: nada foi cortado.", true);
          st.ultima = L.paraTexto(l, { max: Math.min(3000, cabe) }); cx.value = (meu ? meu + "\n\n" : "") + st.ultima;
        }
        S.avisarHost("leitura", { revisao: r().estado.id, versao: vid, publicacao_autorizada: false, ...l });
      }
      livre = true; try { b.click(); } finally { livre = false; }
    })();
  }, true);

  redesenhar(); setTimeout(() => { encaixar(); redesenhar(); }, 400);
  window.SolPrecisao = { st, leitura, esclarecer, mover, texto: (vid) => L.paraTexto(leitura(vid || visor().vid)), focar: (n) => { st.foco = n; redesenhar(); }, pronto: true };
})();
