/* D6 · interpretação de imagens na tela de marcação. Liga com ?precisao=2 (no Estúdio: data-precisao="2").
 * Todo o trabalho pesado (endireitar, achar a tela, ler textos) roda num trabalhador do próprio navegador: a tela não trava e nada sai do aparelho.
 *   InterpretadorTela.preparar(chave, pixels, cantos) → { print, geometria, guias, … }     InterpretadorTela.interpretar(chave, dados) → leitura
 * Sem os arquivos do leitor de textos, segue só com posições; sem trabalhador, a tela volta sozinha para a leitura anterior (precisao=1).
 */
(function () {
  "use strict";
  if (window.InterpretadorTela) return;
  const B = "../precisao/", MODULOS = ["leitura-core.js", "interpretacao/geometria.js", "interpretacao/textos.js", "interpretacao/tela-ou-marca.js", "interpretacao/interpretar.js", "interpretacao/motor-texto.js"], T3 = "interpretacao/terceiros/", NUCLEO = T3 + "tesseract-core-simd-lstm.wasm.js", IDIOMA = T3 + "por.traineddata.gz";
  const junto = window.MODULOS_D6 || {}, bytes = (b64) => { const s = atob(b64), o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o; };
  async function arquivo(p, binario) { // na demonstração de um arquivo só, o conteúdo já vem junto
    if (junto[B + p] != null) return binario ? bytes(junto[B + p]) : junto[B + p]; const r = await fetch(B + p); if (!r.ok) throw new Error("arquivo não encontrado: " + p); return binario ? new Uint8Array(await r.arrayBuffer()) : r.text();
  }
  const gz = async (b) => (b[0] === 31 && b[1] === 139 ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()) : b);
  function trabalhador() {
    const telas = new Map(); let motor = null; const I = self.InterpretarD6;
    const guias = (T) => { const o = [], p = (x0, y0, x1, y1) => o.push([I.ponto(T, x0, y0), I.ponto(T, x1, y1)]); for (const t of T.estrutura.tabelas) { for (const l of t.linhas) p(t.caixa.x0, l.y0, t.caixa.x1, l.y0); p(t.caixa.x0, t.caixa.y1, t.caixa.x1, t.caixa.y1); p(t.caixa.x0, t.caixa.y0, t.caixa.x0, t.caixa.y1); p(t.caixa.x1, t.caixa.y0, t.caixa.x1, t.caixa.y1); } if (!o.length) for (const b of T.estrutura.blocos.slice(0, 40)) p(b.x0, b.y1, b.x1, b.y1); return o; };
    const naImagem = (T, ms) => ms.map((m) => { const c = I.cantos(T, m.caixa), x = c.map((p) => p[0]), y = c.map((p) => p[1]); return { id: m.id, tipo: m.tipo, cor: m.cor, ...(m.da_tela ? { da_tela: true } : {}), caixa: { x0: Math.min(...x), y0: Math.min(...y), x1: Math.max(...x), y1: Math.max(...y) } }; });
    self.onmessage = async (e) => {
      const { id, tipo, d } = e.data; try { let r = true;
        if (tipo === "abrir") motor = await self.MotorTexto.montar(self.TesseractCore, d);
        else if (tipo === "preparar") { const T = I.preparar({ data: d.data, width: d.width, height: d.height }, d.cantos ? { cantos: d.cantos } : {}); telas.delete(d.chave); telas.set(d.chave, { T, leitor: null }); while (telas.size > 4) telas.delete(telas.keys().next().value); r = { largura: d.width, altura: d.height, print: T.print, claras: T.claras, possiveis: naImagem(T, T.possiveis), marcas: naImagem(T, T.print), geometria: T.geometria, guias: guias(T), legivel: T.legivel, tabelas: T.estrutura.tabelas.length }; }
        else { const t = telas.get(d.chave); if (!t) throw new Error("tela não preparada"); if (motor && !t.leitor) t.leitor = self.TextosD6.criar(motor); r = await I.interpretar(t.T, d.dados, t.leitor); }
        self.postMessage({ id, r }); } catch (x) { self.postMessage({ id, erro: String((x && x.message) || x) }); } };
  }
  let vindo = null, comTextos = null; const esp = new Map(); let n = 0;
  function abrir() {
    return vindo || (vindo = (async () => {
      const fontes = await Promise.all(MODULOS.map((p) => arquivo(p))); let nucleo = "", idioma = null;
      try { [nucleo, idioma] = await Promise.all([arquivo(NUCLEO), arquivo(IDIOMA, true).then(gz)]); } catch (e) { console.warn("leitor de textos indisponível, só posições:", e.message); }
      const url = URL.createObjectURL(new Blob([fontes.join("\n;\n"), "\n;\n", nucleo, `\n;(${trabalhador.toString()})();`], { type: "text/javascript" })), w = new Worker(url);
      w.onmessage = (e) => { const p = esp.get(e.data.id); if (!p) return; esp.delete(e.data.id); e.data.erro ? p.erro(new Error(e.data.erro)) : p.ok(e.data.r); };
      w.onerror = (e) => { for (const p of esp.values()) p.erro(new Error(e.message || "o interpretador parou")); esp.clear(); };
      const pede = (tipo, d, t) => new Promise((ok, erro) => { esp.set(++n, { ok, erro }); w.postMessage({ id: n, tipo, d }, t || []); });
      comTextos = !!idioma && await pede("abrir", idioma).then(() => true, (e) => { console.warn("leitor de textos não abriu, só posições:", e.message); return false; }); URL.revokeObjectURL(url); return pede;
    })());
  }
  window.InterpretadorTela = {
    abrir, comTextos: () => comTextos,
    preparar: async (chave, px, cantos) => (await abrir())("preparar", { chave, data: px.data, width: px.width, height: px.height, cantos }),
    interpretar: async (chave, dados) => (await abrir())("interpretar", { chave, dados }),
  };
})();
