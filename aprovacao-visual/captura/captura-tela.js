/*
 * Captura da tela no navegador (D6, etapa 4). Três caminhos, do melhor para o reserva:
 *   copiarTela(iframe)   tela do próprio Estúdio (leitura permitida): copia o que está à vista, sem pedir nada.
 *   capturarAba(el)      Chrome/Edge no computador: pede permissão, pega UM quadro da aba e recorta o sistema.
 *   (print)              tablet ou navegador sem captura: print da S Pen/botões, colar, arrastar ou escolher.
 * Nada aqui altera o sistema aberto: só lê pixels. A imagem original volta com SHA-256.
 */
(function (raiz) {
  "use strict";

  async function sha256(texto) {
    if (raiz.IntegridadeAnexosD6) return raiz.IntegridadeAnexosD6.hashD6(texto);   // etapa 6: SHA-256 dos BYTES do arquivo
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
    return "sha256:" + [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
  }
  const carregarImagem = (src) => new Promise((ok, erro) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => erro(new Error("imagem não carregou")); im.src = src; });

  // ---- 1. copiar a tela (só quando a leitura é permitida) ----
  function leitura(iframe) { try { const d = iframe.contentDocument; return d && d.documentElement ? d : null; } catch { return null; } }
  function clonarComEstilo(orig, docOrig) {
    const clone = orig.cloneNode(false);
    if (orig.nodeType === 1) {
      const cs = docOrig.defaultView.getComputedStyle(orig);
      let css = ""; for (let i = 0; i < cs.length; i++) { const p = cs[i]; css += `${p}:${cs.getPropertyValue(p)};`; }
      clone.setAttribute("style", css);
      const tag = orig.tagName;
      if (tag === "INPUT") { if (orig.type === "checkbox" || orig.type === "radio") { if (orig.checked) clone.setAttribute("checked", ""); else clone.removeAttribute("checked"); } else clone.setAttribute("value", orig.value); }
      if (tag === "TEXTAREA") clone.textContent = orig.value;
      if (tag === "SELECT") { /* opções copiadas abaixo */ }
      if (tag === "OPTION" && orig.selected) clone.setAttribute("selected", "");
      if (tag === "CANVAS") { try { const im = docOrig.createElement("img"); im.setAttribute("src", orig.toDataURL()); im.setAttribute("style", css); return im; } catch { /* canvas protegido */ } }
      if (tag === "SCRIPT" || tag === "IFRAME" || tag === "VIDEO" || tag === "AUDIO") { const v = docOrig.createElement("div"); v.setAttribute("style", css + "background:#e8edf7"); return v; }
    }
    if (orig.nodeType === 1 && orig.tagName === "TEXTAREA") return clone;
    for (const f of orig.childNodes) { if (f.nodeType === 1 || f.nodeType === 3) clone.appendChild(clonarComEstilo(f, docOrig)); }
    return clone;
  }
  async function imagensParaDados(no, docOrig) {
    for (const im of no.querySelectorAll("img")) {
      const src = im.getAttribute("src") || ""; if (/^data:/.test(src)) continue;
      try { const abs = new URL(src, docOrig.baseURI).href; const r = await fetch(abs); const b = await r.blob(); im.setAttribute("src", await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(b); })); }
      catch { im.removeAttribute("src"); }
    }
  }
  async function copiarTela(iframe, { escala = (raiz.devicePixelRatio || 1) } = {}) {
    const doc = leitura(iframe);
    if (!doc) { const e = new Error("leitura bloqueada"); e.name = "SecurityError"; throw e; }
    const w = doc.documentElement.clientWidth || iframe.clientWidth, h = doc.documentElement.clientHeight || iframe.clientHeight;
    const sx = doc.defaultView.scrollX, sy = doc.defaultView.scrollY;
    const corpo = clonarComEstilo(doc.body, doc);
    await imagensParaDados(corpo, doc);
    const fundoHtml = doc.defaultView.getComputedStyle(doc.documentElement).backgroundColor;
    const fundoBody = doc.defaultView.getComputedStyle(doc.body).backgroundColor;
    const fundo = fundoBody !== "rgba(0, 0, 0, 0)" ? fundoBody : fundoHtml !== "rgba(0, 0, 0, 0)" ? fundoHtml : "#ffffff";
    const caixa = document.createElementNS("http://www.w3.org/1999/xhtml", "div");
    caixa.setAttribute("style", `width:${w}px;height:${h}px;overflow:hidden;position:relative;background:${fundo}`);
    const dentro = document.createElementNS("http://www.w3.org/1999/xhtml", "div");
    dentro.setAttribute("style", `position:absolute;left:${-sx}px;top:${-sy}px;width:${doc.documentElement.scrollWidth}px`);
    // o body clonado vira um div (body dentro de foreignObject não renderiza)
    const b = document.createElementNS("http://www.w3.org/1999/xhtml", "div"); b.setAttribute("style", corpo.getAttribute("style") + ";margin:" + doc.defaultView.getComputedStyle(doc.body).margin);
    while (corpo.firstChild) b.appendChild(corpo.firstChild);
    dentro.appendChild(b); caixa.appendChild(dentro);
    const xml = new XMLSerializer().serializeToString(caixa);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject x="0" y="0" width="100%" height="100%">${xml}</foreignObject></svg>`;
    const im = await carregarImagem("data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg));
    const cv = document.createElement("canvas"); cv.width = Math.round(w * escala); cv.height = Math.round(h * escala);
    const g = cv.getContext("2d"); g.fillStyle = fundo; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height);
    const dados = cv.toDataURL("image/png");
    return { dados, hash: await sha256(dados), largura: cv.width, altura: cv.height, tela: { largura: w, altura: h }, metodo: "dom" };
  }

  // ---- 2. capturar a aba (Chrome/Edge no computador) ----
  const temCapturaTela = () => !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);
  const temRecorte = () => typeof raiz.CropTarget !== "undefined" && !!raiz.CropTarget.fromElement;
  // retângulo do elemento na janela de cima (soma os quadros do Estúdio, que são da mesma origem)
  function retanguloNoTopo(el) {
    const r = el.getBoundingClientRect(); let x = r.left, y = r.top, w = raiz;
    try { while (w !== w.top && w.frameElement) { const f = w.frameElement.getBoundingClientRect(); x += f.left + w.frameElement.clientLeft; y += f.top + w.frameElement.clientTop; w = w.parent; } } catch { /* acima é outro site: usa a janela atual */ }
    let topo = w; return { x, y, largura: r.width, altura: r.height, janela: { largura: topo.innerWidth, altura: topo.innerHeight } };
  }
  async function capturarAba(el) {
    if (!temCapturaTela()) { const e = new Error("sem captura"); e.name = "NotSupportedError"; throw e; }
    const fluxo = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: "browser" }, audio: false, preferCurrentTab: true, selfBrowserSurface: "include", surfaceSwitching: "exclude", monitorTypeSurfaces: "exclude" });
    const trilha = fluxo.getVideoTracks()[0];
    try {
      let recortado = false;
      if (temRecorte() && trilha.cropTo) { try { await trilha.cropTo(await raiz.CropTarget.fromElement(el)); recortado = true; } catch { /* segue sem recorte nativo */ } }
      const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.srcObject = fluxo; await v.play();
      for (let i = 0; i < 20 && !v.videoWidth; i++) await new Promise((r) => setTimeout(r, 50));
      await Promise.race([new Promise((r) => (v.requestVideoFrameCallback ? v.requestVideoFrameCallback(() => r()) : setTimeout(r, 120))), new Promise((r) => setTimeout(r, 700))]);
      if (!v.videoWidth) { const e = new Error("sem imagem da aba"); e.name = "NotReadableError"; throw e; }
      const W = v.videoWidth, H = v.videoHeight;
      const cv = document.createElement("canvas"), g = cv.getContext("2d");
      const pos = retanguloNoTopo(el);
      if (recortado) { cv.width = W; cv.height = H; g.drawImage(v, 0, 0); }
      else {
        const sx = W / pos.janela.largura, sy = H / pos.janela.altura;
        const rx = Math.max(0, Math.round(pos.x * sx)), ry = Math.max(0, Math.round(pos.y * sy));
        cv.width = Math.max(1, Math.min(W - rx, Math.round(pos.largura * sx))); cv.height = Math.max(1, Math.min(H - ry, Math.round(pos.altura * sy)));
        g.drawImage(v, rx, ry, cv.width, cv.height, 0, 0, cv.width, cv.height);
      }
      const dados = cv.toDataURL("image/png");
      return { dados, hash: await sha256(dados), largura: cv.width, altura: cv.height, tela: { largura: pos.largura, altura: pos.altura }, metodo: "tela", recorte_nativo: recortado };
    } finally { fluxo.getTracks().forEach((t) => t.stop()); }   // um quadro só: a captura para na hora
  }

  // ---- 3. recorte de uma região (a original fica guardada) ----
  async function recortar(dados, r) {
    const im = await carregarImagem(dados);
    const cv = document.createElement("canvas"); cv.width = r.largura; cv.height = r.altura;
    cv.getContext("2d").drawImage(im, r.x, r.y, r.largura, r.altura, 0, 0, r.largura, r.altura);
    const out = cv.toDataURL("image/png");
    return { dados: out, hash: await sha256(out), largura: r.largura, altura: r.altura };
  }
  async function lerArquivo(f) {
    if (!f || !/^image\//.test(f.type)) { const e = new Error("Isso não é uma imagem (use PNG, JPG ou WEBP)."); e.name = "TypeError"; throw e; }
    if (f.size > 25 * 1024 * 1024) throw new Error("Imagem acima de 25 MB.");
    const dados = await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(f); });
    const im = await carregarImagem(dados);
    return { dados, hash: await sha256(dados), largura: im.naturalWidth, altura: im.naturalHeight, metodo: "print", nome: f.name || "print" };
  }

  raiz.CapturaTela = { sha256, leitura, copiarTela, temCapturaTela, temRecorte, capturarAba, recortar, lerArquivo, retanguloNoTopo, carregarImagem };
})(window);
