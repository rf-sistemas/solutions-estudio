/* Sorteio com semente: a mesma semente gera sempre a mesma imagem. */
(function (raiz) {
  "use strict";
  function sorteio(semente) { let a = (semente * 2654435761) >>> 0 || 1; const f = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    return { n: f, entre: (x, y) => x + (y - x) * f(), int: (x, y) => Math.floor(x + (y - x + 1) * f()), um: (l) => l[Math.floor(f() * l.length)], varios: (l, q) => { const c = [...l], o = []; while (o.length < q && c.length) o.push(c.splice(Math.floor(f() * c.length), 1)[0]); return o; } }; }
  if (typeof module !== "undefined" && module.exports) module.exports = { sorteio }; else raiz.sorteio = sorteio;
})(typeof globalThis !== "undefined" ? globalThis : this);
