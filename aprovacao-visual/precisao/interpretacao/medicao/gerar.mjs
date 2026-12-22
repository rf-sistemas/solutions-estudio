// Desenha as telas fictícias no Chrome e tira o gabarito do próprio HTML. Devolve [{png(Buffer), W, H, tipo, semente, tabela, campos, botoes}]
import { createRequire } from "node:module"; import { abrirNavegador } from "../../teste/navegador.mjs"; const { sorteio } = createRequire(import.meta.url)("./sorteio.js");
const COLETA = `(()=>{const cx=(e)=>{const b=e.getBoundingClientRect();return {x0:b.left,y0:b.top,x1:b.right,y1:b.bottom}},t=(e)=>e.textContent.replace(/\\s+/g,' ').trim(),q=(s)=>[...document.querySelectorAll(s)];
 const tabs=q('table,[data-tabela]').map(T=>({caixa:cx(T),cab:[...T.querySelectorAll('[data-g=cab]')].map(e=>({t:t(e),c:cx(e)})),linhas:[...T.querySelectorAll('tr,[data-linha]')].filter(r=>r.querySelector('[data-g=cel]')).map(r=>({c:cx(r),cels:[...r.querySelectorAll('[data-g=cel]')].map(e=>({t:t(e),c:cx(e),tx:cx(e.querySelector('span')||e)}))}))}));
 return {tabelas:tabs,campos:q('[data-g=campo]').map(e=>({r:e.dataset.r,v:t(e),c:cx(e)})),botoes:q('[data-g=bot]').map(e=>({t:t(e),c:cx(e)}))}})()`;
export async function gerar(lista, { escala = 1 } = {}) { // lista: [{faz, tipo, semente}]
  const n = await abrirNavegador(), out = [];
  try { for (const { faz, tipo, semente } of lista) { const p = faz(sorteio(semente)); await n.cdp("Emulation.setDeviceMetricsOverride", { width: p.W, height: p.H, deviceScaleFactor: escala, mobile: false }); await n.cdp("Page.setDocumentContent", { frameId: (await n.cdp("Page.getFrameTree")).result.frameTree.frame.id, html: "<!DOCTYPE html><meta charset=utf-8>" + p.html }); await n.js("document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))");
    const g = await n.js(COLETA), f = await n.cdp("Page.captureScreenshot", { format: "png" }); out.push({ png: Buffer.from(f.result.data, "base64"), W: p.W, H: p.H, tipo, semente, ...g }); } } finally { await n.fechar(); }
  return out;
}
