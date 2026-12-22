/* D6 · interpretação de imagens — motor de texto no aparelho: Tesseract (WebAssembly) + português, lidos de arquivos do próprio Estúdio.
 *   Trabalhador/Node:  MotorTexto.montar(TesseractCore, dadosDoIdioma) → { reconhecer(pgm) }
 *   Página:            MotorTexto.abrir({ nucleo, idioma }) → { reconhecer(pgm), fechar() }   (endereços ou conteúdo já em memória)
 * Nenhum endereço externo: sem os arquivos locais, o leitor não abre e a leitura segue só com posições.
 */
(function (raiz) {
  "use strict";
  async function montar(Core, dados) {
    const M = await Core({}); M.FS.writeFile("./por.traineddata", dados); const api = new M.TessBaseAPI(); if (api.Init(null, "por", 1) !== 0) throw new Error("o leitor de texto não abriu"); api.SetVariable("tessedit_pageseg_mode", "7"); api.SetVariable("user_defined_dpi", "150");
    return { reconhecer(pgm, so = "") { api.SetVariable("tessedit_char_whitelist", so); M.FS.writeFile("/input", pgm); if (api.SetImageFile(1, 0) === 1) return { texto: "", confianca: 0 }; api.Recognize(null); const r = { texto: api.GetUTF8Text().trim(), confianca: api.MeanTextConf() }; api.Clear(); return r; } };
  }
  const abrirGzip = async (b) => (b[0] === 31 && b[1] === 139 ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()) : b);
  async function abrir({ nucleo, idioma }) {
    const pega = async (o) => { if (typeof o !== "string") return o; const r = await fetch(o); if (!r.ok) throw new Error("arquivo do leitor não encontrado: " + o); return new Uint8Array(await r.arrayBuffer()); }, [n, i] = await Promise.all([pega(nucleo), pega(idioma)]), dados = await abrirGzip(i);
    const fonte = [n, `\n;(${trabalhador.toString()})(${montar.toString()});`], url = URL.createObjectURL(new Blob(fonte, { type: "text/javascript" })), w = new Worker(url), esp = new Map(); let id = 0;
    const pede = (tipo, d, t) => new Promise((ok, erro) => { esp.set(++id, { ok, erro }); w.postMessage({ id, tipo, d }, t || []); }); w.onmessage = (e) => { const p = esp.get(e.data.id); if (!p) return; esp.delete(e.data.id); e.data.erro ? p.erro(new Error(e.data.erro)) : p.ok(e.data.r); }; w.onerror = (e) => { for (const p of esp.values()) p.erro(new Error(e.message || "o leitor de texto parou")); esp.clear(); };
    try { await pede("abrir", dados); } catch (e) { w.terminate(); throw e; } finally { URL.revokeObjectURL(url); } return { reconhecer: (pgm, so = "") => pede("ler", { pgm, so }), fechar: () => w.terminate() };
  }
  function trabalhador(montar) { let m = null; self.onmessage = async (e) => { const { id, tipo, d } = e.data; try { if (tipo === "abrir") { m = await montar(self.TesseractCore, d); self.postMessage({ id, r: true }); } else self.postMessage({ id, r: m.reconhecer(d.pgm, d.so) }); } catch (x) { self.postMessage({ id, erro: String((x && x.message) || x) }); } }; }
  const api = { montar, abrir };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else raiz.MotorTexto = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
