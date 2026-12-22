// D8 · SOL20-BOTAO-01 · renderização LOCAL (Chromium do Playwright) da árvore de um commit do app fictício, por file:// — sem rede.
// Mede o estilo computado e fotografa cada elemento visível; o auditor compara "antes" × "depois" e a prévia usa as fotos.
import { existsSync } from "node:fs";
import { join } from "node:path";
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs"].find(existsSync) || "playwright";
export const ELEMENTOS = ["h1", ".nota", "label", "#codigo", "#btConsultar", "#btLimpar", "table.resultado"];
const PROPS = ["background-color", "color", "height", "width", "font-size", "font-weight", "font-family", "border-top-width", "border-top-color", "border-radius", "padding-left", "padding-right", "line-height"];
export async function abrirNavegador() {
  const { chromium } = await import(PW);
  const b = await chromium.launch();
  return {
    async medir(pasta, { largura = 1280, altura = 720 } = {}) {
      const ctx = await b.newContext({ viewport: { width: largura, height: altura }, deviceScaleFactor: 1 }), p = await ctx.newPage();
      try {
        await p.goto("file://" + join(pasta, "index.html")); await p.evaluate(() => document.fonts && document.fonts.ready);
        const estilos = await p.evaluate(([els, props]) => Object.fromEntries(els.map((s) => { const e = document.querySelector(s); if (!e) return [s, null];
          const c = getComputedStyle(e), r = e.getBoundingClientRect(); return [s, { ...Object.fromEntries(props.map((k) => [k, c.getPropertyValue(k)])), caixa: { x: r.x, y: r.y, w: r.width, h: r.height }, texto: e.textContent.trim().slice(0, 80) }]; })), [ELEMENTOS, PROPS]);
        const recortes = {};
        for (const s of ELEMENTOS) recortes[s] = await p.locator(s).first().screenshot({ animations: "disabled" });
        const pagina = await p.screenshot({ fullPage: true, animations: "disabled" });
        return { estilos, recortes, pagina };
      } finally { await ctx.close(); }
    },
    fechar: () => b.close(),
  };
}
/** contraste WCAG entre duas cores rgb(...) */
export function contraste(c1, c2) {
  const lum = (c) => { const [r, g, b] = c.match(/\d+/g).slice(0, 3).map((v) => { v = v / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const [a, b] = [lum(c1), lum(c2)].sort((x, y) => y - x); return Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100;
}
