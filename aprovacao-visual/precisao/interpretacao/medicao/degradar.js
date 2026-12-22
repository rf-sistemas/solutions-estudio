/* Simula o que acontece com a imagem no caminho: foto de monitor, inclinação, baixa resolução. Devolve a imagem e H (da tela limpa para a imagem). */
(function (raiz) {
  "use strict";
  const G = typeof module !== "undefined" && module.exports ? require("../geometria.js") : raiz.GeometriaD6;
  const gauss = (s) => Math.sqrt(-2 * Math.log(1 - s.n())) * Math.cos(6.2832 * s.n());
  function desfocar(im, sg) { if (sg < 0.3) return im; const r = Math.ceil(sg * 2.5), k = []; let t = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / (2 * sg * sg)); k.push(v); t += v; } const W = im.width, H = im.height, A = new Float32Array(W * H * 3), D = im.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) { let q = 0; for (let i = -r; i <= r; i++) q += k[i + r] * D[(y * W + Math.max(0, Math.min(W - 1, x + i))) * 4 + c]; A[(y * W + x) * 3 + c] = q / t; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) { let q = 0; for (let i = -r; i <= r; i++) q += k[i + r] * A[(Math.max(0, Math.min(H - 1, y + i)) * W + x) * 3 + c]; D[(y * W + x) * 4 + c] = q / t; } return im; }
  function moldura(im, b, cor) { const W = im.width + 2 * b, H = im.height + 2 * b, o = { width: W, height: H, data: new Uint8ClampedArray(W * H * 4) }; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = (y * W + x) * 4, u = x - b, v = y - b, d = u >= 0 && v >= 0 && u < im.width && v < im.height; for (let c = 0; c < 3; c++) o.data[k + c] = d ? im.data[(v * im.width + u) * 4 + c] : cor; o.data[k + 3] = 255; } return o; }
  /** op: { rot (graus), persp (0–0.12), escala, borda (px, 0 = sem moldura), mesa, desfoque, moire, luz, brilho, ruido, corte } */
  function degradar(im0, s, op) {
    const b = op.borda || 0, im = b ? moldura(im0, b, op.corBorda ?? 22) : im0, W = im.width, H = im.height, z = op.escala || 1, a = (op.rot || 0) * Math.PI / 180, p = op.persp || 0;
    let q = [[0, 0], [W, 0], [W, H], [0, H]].map(([x, y]) => { const u = (x - W / 2) * z, v = (y - H / 2) * z; return [u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a)]; });
    if (p) { const px = op.px ?? gauss(s), py = op.py ?? gauss(s), n = Math.hypot(px, py) || 1, gx = px / n * p / (W * z / 2), gy = py / n * p / (H * z / 2); q = q.map(([x, y]) => { const w = 1 + gx * x + gy * y; return [x / w, y / w]; }); }
    const x0 = Math.min(...q.map((k) => k[0])), y0 = Math.min(...q.map((k) => k[1])), x1 = Math.max(...q.map((k) => k[0])), y1 = Math.max(...q.map((k) => k[1])), m = op.mesa || 0, W2 = Math.round(x1 - x0 + 2 * m), H2 = Math.round(y1 - y0 + 2 * m);
    q = q.map(([x, y]) => [x - x0 + m, y - y0 + m]); const F = G.deCantos(q, W, H), I = G.inversa(F), o = { width: W2, height: H2, data: new Uint8ClampedArray(W2 * H2 * 4) }, amostras = z < 0.95 ? 3 : 2;
    const mesa = [s.int(70, 170), s.int(60, 150), s.int(50, 140)], fx = s.entre(0.02, 0.09), fy = s.entre(0.02, 0.09), gA = s.entre(0, 6.28), bx = s.entre(0.2, 0.8) * W2, by = s.entre(0.2, 0.8) * H2, br = s.entre(0.12, 0.25) * W2;
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const c3 = [0, 0, 0]; for (let v = 0; v < amostras; v++) for (let u = 0; u < amostras; u++) { const [X, Y] = G.aplicar(I, x + (u + 0.5) / amostras, y + (v + 0.5) / amostras); if (X < 0 || Y < 0 || X >= W || Y >= H) { for (let c = 0; c < 3; c++) c3[c] += op.fundo ?? mesa[c]; continue; }
          const i = Math.max(0, Math.min(W - 2, Math.floor(X - 0.5))), j = Math.max(0, Math.min(H - 2, Math.floor(Y - 0.5))), fa = Math.max(0, Math.min(1, X - 0.5 - i)), fb = Math.max(0, Math.min(1, Y - 0.5 - j)), k = (j * W + i) * 4, r = k + W * 4; for (let c = 0; c < 3; c++) c3[c] += (im.data[k + c] * (1 - fa) + im.data[k + 4 + c] * fa) * (1 - fb) + (im.data[r + c] * (1 - fa) + im.data[r + 4 + c] * fa) * fb; }
      const k = (y * W2 + x) * 4; for (let c = 0; c < 3; c++) o.data[k + c] = c3[c] / (amostras * amostras); o.data[k + 3] = 255; }
    desfocar(o, op.desfoque || 0);
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const k = (y * W2 + x) * 4, l = 1 - (op.luz || 0) * (0.5 + 0.5 * ((x / W2 - 0.5) * Math.cos(gA) + (y / H2 - 0.5) * Math.sin(gA)) * 2), g = (op.brilho || 0) * Math.exp(-((x - bx) ** 2 + (y - by) ** 2) / (2 * br * br)), n = (op.ruido || 0) * gauss(s);
      for (let c = 0; c < 3; c++) o.data[k + c] = o.data[k + c] * l * (1 - g / 255) + g + (op.moire || 0) * Math.sin(6.2832 * (x * fx + y * fy) + c * 2.1) + n + (op.ruido || 0) * 0.4 * gauss(s); }
    return { imagem: o, H: b ? G.mul(F, [1, 0, b, 0, 1, b, 0, 0, 1]) : F };
  }
  const RECEITAS = {
    limpa: () => null,
    inclinada: (s) => ({ rot: s.entre(1.2, 11) * (s.n() < 0.5 ? -1 : 1), escala: s.entre(0.95, 1.1), fundo: 235, ruido: 1.5, desfoque: 0.4 }),
    foto: (s) => ({ rot: s.entre(-7, 7), persp: s.entre(0.03, 0.14), escala: s.entre(1, 1.5), borda: s.n() < 0.75 ? s.int(16, 40) : 0, mesa: s.n() < 0.7 ? s.int(10, 90) : -s.int(10, 30), desfoque: s.entre(0.7, 1.5), moire: s.entre(2, 9), luz: s.entre(0.1, 0.4), brilho: s.entre(0, 70), ruido: s.entre(2, 7) }),
    baixa: (s) => ({ escala: s.entre(0.5, 0.72), desfoque: 0.35, ruido: 1.5 }),
  };
  const api = { degradar, RECEITAS };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else raiz.DegradarD6 = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
