/* D6 · interpretação de imagens — junta tudo: endireita, acha tabela, campos e botões, lê as marcas e diz O QUE cada uma aponta.
 *   preparar(img, op)                 uma vez por imagem: geometria, estrutura, marcas já desenhadas
 *   interpretar(tela, { formas, respostas, … }, leitor)   a leitura, com linha, coluna, valor, campo e as dúvidas
 * REGRA: na dúvida, pergunta com a imagem na frente. Nada é afirmado por palpite. As coordenadas saem sempre na imagem ORIGINAL.
 */
(function (raiz) {
  "use strict";
  const no = typeof module !== "undefined" && module.exports, G = no ? require("./geometria.js") : raiz.GeometriaD6, X = no ? require("./textos.js") : raiz.TextosD6, L = no ? require("../leitura-core.js") : raiz.LeituraD6;
  const med = G.med, cx4 = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 }), meio = (b) => (b.y0 + b.y1) / 2;
  // ---------- luz e cor: a foto escura ou desigual volta a ter cor de marca reconhecível
  function equilibrar(img) {
    const W = img.width, H = img.height, N = 6, d = img.data, Q = []; for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) { const h = new Uint32Array(256); let t = 0; for (let y = Math.floor(v * H / N); y < (v + 1) * H / N; y += 3) for (let x = Math.floor(u * W / N); x < (u + 1) * W / N; x += 3) { const k = (y * W + x) * 4; h[Math.max(d[k], d[k + 1], d[k + 2])]++; t++; } let a = 0, i = 255; for (; i > 0 && a < t * 0.04; i--) a += h[i]; Q.push(i); }
    const topo = Math.max(...Q), ganho = Q.map((q) => Math.max(1, Math.min(2.2, 246 / Math.max(q, topo * 0.55)))), o = { width: W, height: H, data: new Uint8ClampedArray(d.length) };
    for (let y = 0; y < H; y++) { const v = Math.max(0, Math.min(N - 1.001, y / H * N - 0.5)), j = Math.floor(v), b = v - j; for (let x = 0; x < W; x++) { const u = Math.max(0, Math.min(N - 1.001, x / W * N - 0.5)), i = Math.floor(u), a = u - i, g = (ganho[j * N + i] * (1 - a) + ganho[j * N + i + 1] * a) * (1 - b) + (ganho[(j + 1) * N + i] * (1 - a) + ganho[(j + 1) * N + i + 1] * a) * b, k = (y * W + x) * 4; for (let c = 0; c < 3; c++) o.data[k + c] = d[k + c] * g; o.data[k + 3] = 255; } }
    return o;
  }
  function alisar(img) { const W = img.width, H = img.height, d = img.data, o = new Uint8ClampedArray(d.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = (y * W + x) * 4; for (let c = 0; c < 3; c++) { let s = 0, q = 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const a = y + v, b = x + u; if (a < 0 || b < 0 || a >= H || b >= W) continue; const w = (2 - Math.abs(u)) * (2 - Math.abs(v)); s += w * d[(a * W + b) * 4 + c]; q += w; } o[k + c] = s / q; } o[k + 3] = 255; } return { data: o, width: W, height: H }; }
  /** tira da imagem o que é marca, para o texto e as linhas de baixo aparecerem */
  function semMarcas(img, ig) { const W = img.width, H = img.height, o = { width: W, height: H, data: new Uint8ClampedArray(img.data) }; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (ig[y * W + x] !== 1) continue; let a = y, b = y; while (a > 0 && ig[a * W + x] === 1 && y - a < 40) a--; while (b < H - 1 && ig[b * W + x] === 1 && b - y < 40) b++; let e = x, f = x; while (e > 0 && ig[y * W + e] === 1 && x - e < 40) e--; while (f < W - 1 && ig[y * W + f] === 1 && f - x < 40) f++; const h = b - a <= f - e, p = h ? a * W + x : y * W + e, q = h ? b * W + x : y * W + f, w = h ? (y - a) / Math.max(1, b - a) : (x - e) / Math.max(1, f - e); for (let c = 0; c < 3; c++) o.data[(y * W + x) * 4 + c] = img.data[p * 4 + c] * (1 - w) + img.data[q * 4 + c] * w; } return o; }

  // ---------- tabela pelas filas de texto (vale para foto, tela sem linhas e tema escuro)
  function linhasRetas(Lz, W, H) { // riscos e bordas horizontais da imagem endireitada
    const S = G.suave(Lz, W, H), out = [], corte = 3; for (let y = 2; y < H - 2; y++) { let a = -1, u = -1, s = 0, n = 0; const fecha = () => { if (a >= 0 && u - a >= 60 && n > 0.7 * (u - a)) out.push({ y, x0: a, x1: u, n }); a = -1; }; for (let x = 0; x < W; x++) { const g = S[(y + 1) * W + x] - S[(y - 1) * W + x], q = Math.abs(g) > corte ? Math.sign(g) : 0; if (q && (a < 0 || q === s)) { if (a < 0) { a = x; n = 0; s = q; } u = x; n++; } else if (a >= 0 && x - u > 6) fecha(); } fecha(); }
    const j = []; for (const l of out) { const k = j.find((q) => l.y - q.yb <= 3 && Math.min(q.x1, l.x1) - Math.max(q.x0, l.x0) > 0.5 * Math.min(q.x1 - q.x0, l.x1 - l.x0)); if (k) { k.yb = l.y; k.x0 = Math.min(k.x0, l.x0); k.x1 = Math.max(k.x1, l.x1); } else j.push({ ya: l.y, yb: l.y, x0: l.x0, x1: l.x1 }); } return j.map((k) => ({ y: (k.ya + k.yb) / 2, x0: k.x0, x1: k.x1 }));
  }
  function tabelasPorTexto(blocos, alt, riscos, W, H) {
    const filas = []; for (const b of [...blocos].sort((p, q) => meio(p) - meio(q))) { const f = filas.find((k) => Math.abs(k.y - meio(b)) <= 0.5 * alt); if (f) { f.bs.push(b); f.y = f.bs.reduce((s, q) => s + meio(q), 0) / f.bs.length; } else filas.push({ y: meio(b), bs: [b] }); }
    for (const f of filas) f.bs.sort((a, b) => a.x0 - b.x0); filas.sort((a, b) => a.y - b.y);
    const combina = (f, c) => f.bs.filter((b) => c.some((k) => Math.abs(k.x0 - b.x0) <= 0.9 * alt || Math.abs(k.x1 - b.x1) <= 0.9 * alt || Math.abs(k.x0 + k.x1 - b.x0 - b.x1) <= 1.4 * alt)).length, usadas = new Set(), out = [];
    for (let i = 0; i < filas.length; i++) { if (usadas.has(i) || filas[i].bs.length < 3) continue; const q = [i]; let passo = null;
      for (let j = i + 1; j < filas.length; j++) { const u = filas[q.at(-1)], f = filas[j], d = f.y - u.y; if (d > 6.5 * alt || (passo && d > 1.45 * passo)) break; const base = q.flatMap((k) => filas[k].bs), bate = combina(f, base); if (passo && Math.abs(d - passo) > 0.28 * passo) continue; if (bate < 2 || bate < 0.55 * f.bs.length) { if (passo) break; else continue; } if (!passo && f.bs.length < 2) continue; q.push(j); passo = med(q.slice(1).map((k, n) => filas[k].y - filas[q[n]].y)); }
      if (q.length < 3) continue; q.forEach((k) => usadas.add(k)); const fs = q.map((k) => filas[k]), p = passo;
      // fila de título logo acima, no mesmo passo e alinhada, com menos textos
      const ac = filas.findIndex((f) => Math.abs(fs[0].y - f.y - p) < 0.3 * p); if (ac >= 0 && !usadas.has(ac) && filas[ac].bs.length >= 2 && combina(filas[ac], fs.flatMap((f) => f.bs)) >= Math.max(2, 0.7 * filas[ac].bs.length)) { fs.unshift(filas[ac]); usadas.add(ac); }
      let a = Math.min(...fs.flatMap((f) => f.bs.map((b) => b.x0))), b = Math.max(...fs.flatMap((f) => f.bs.map((k) => k.x1))); const rs = riscos.filter((r) => r.x0 < a + 3 * alt && r.x1 > b - 3 * alt && r.y > fs[0].y - 1.2 * p && r.y < fs.at(-1).y + 1.2 * p);
      const lim = [fs[0].y - p / 2, ...fs.slice(1).map((f, k) => (f.y + fs[k].y) / 2), fs.at(-1).y + p / 2].map((y) => { const r = rs.filter((k) => Math.abs(k.y - y) < 0.3 * p).sort((m, n) => Math.abs(m.y - y) - Math.abs(n.y - y))[0]; return r ? r.y : y; });
      if (rs.length >= 2) { a = Math.min(a, med(rs.map((r) => r.x0))); b = Math.max(b, med(rs.map((r) => r.x1))); } else { a -= 0.8 * alt; b += 0.8 * alt; }
      // colunas: vãos que nenhuma fila atravessa
      const M = new Uint8Array(W + 1); for (const f of fs) for (const k of f.bs) for (let x = Math.max(0, Math.floor(k.x0)); x < k.x1; x++) if (M[x] < 255) M[x]++; const tol = fs.length > 7 ? 1 : 0, tr = []; let ini = -1, ult = -1; for (let x = Math.max(0, Math.floor(a)); x <= Math.min(W, b); x++) if (M[x] > tol) { if (ini < 0) ini = x; else if (x - ult > 0.75 * alt) { tr.push([ini, ult]); ini = x; } ult = x; } if (ini >= 0) tr.push([ini, ult]);
      // a divisa fica logo antes do começo do texto alinhado à esquerda, ou no meio do vão
      const cortes = tr.slice(1).map((t, k) => { const v0 = tr[k][1], v1 = t[0], dir = fs.flatMap((f) => f.bs.filter((c) => c.x0 >= v1 - 2 && c.x0 < t[1])), esq = dir.length && dir.filter((c) => Math.abs(c.x0 - v1) < 0.5 * alt).length > 0.6 * dir.length; return esq ? v1 - Math.min((v1 - v0) / 2, 1.1 * alt) : (v0 + v1) / 2; }), xs = [a, ...cortes, b];
      out.push({ a, b, ys: lim, xs, filas: fs, alt }); }
    return out;
  }
  /** caixa em volta de cada texto (campo, botão): sai do texto para os quatro lados até achar borda; só vale se os quatro lados existirem */
  function molduras(S, W, H, textos, alt, ruido) {
    const c0 = Math.max(3.5, 2.6 * ruido), gy = (x, y) => (y < 1 || y > H - 2 ? 0 : Math.abs(S[(y + 1) * W + x] - S[(y - 1) * W + x])), gx = (x, y) => (x < 1 || x > W - 2 ? 0 : Math.abs(S[y * W + x + 1] - S[y * W + x - 1])), acordo = (v) => { const q = v.filter((k) => k != null); if (q.length < 0.6 * v.length) return null; const m = med(q); return q.filter((k) => Math.abs(k - m) <= 2).length >= 0.6 * v.length ? m : null; };
    const pico = (f, de, passo, ate) => { let forte = 0, onde = null; for (let k = 0; k < ate; k++) { const p = de + passo * k, g = f(p); if (g > c0 && g > forte) { forte = g; onde = p; } else if (onde != null && g < forte * 0.8) return onde; } return onde; };
    return textos.map((b) => { const n = 9, xs = Array.from({ length: n }, (_, i) => Math.round(b.x0 + (b.x1 - b.x0) * (i + 0.5) / n)), y0 = acordo(xs.map((x) => pico((y) => gy(x, y), Math.floor(b.y0 - 3), -1, 1.9 * alt))), y1 = acordo(xs.map((x) => pico((y) => gy(x, y), Math.ceil(b.y1 + 2), 1, 1.9 * alt))); if (y0 == null || y1 == null || y1 - y0 < 1.5 * alt || y1 - y0 > 5 * alt) return null;
      const ys = Array.from({ length: n }, (_, i) => Math.round(y0 + (y1 - y0) * (0.2 + 0.6 * i / (n - 1)))), lado = (de, passo, ate) => { // coluna em que quase todas as alturas têm borda ao mesmo tempo
        for (let k = 0; k < ate; k++) { const x = de + passo * k; if (x < 2 || x > W - 3) return null; let q = 0; for (const y of ys) if (Math.max(gx(x, y), gx(x + 1, y), gx(x - 1, y)) > c0) q++; if (q >= 0.78 * n) return x; } return null; };
      const x0 = lado(Math.floor(b.x0 - 4), -1, 14 * alt), x1 = lado(Math.ceil(b.x1 + 3), 1, 60 * alt); if (x0 == null || x1 == null) return null;
      // os quatro lados fecham: em cima e embaixo há borda também longe do texto
      for (const y of [y0, y1]) { let q = 0; for (let i = 1; i < 12; i++) { const x = Math.round(x0 + (x1 - x0) * i / 12); if (Math.max(gy(x, y - 1), gy(x, y), gy(x, y + 1)) > c0 * 0.8) q++; } if (q < 8) return null; } return cx4(x0, y0, x1, y1); });
  }
  /** campos vazios: par de riscos com os dois lados fechados */
  function caixasDeCampo(riscos, alt, S, W, H, ruido) { const o = [], c0 = Math.max(3.5, 2.6 * ruido), fecha = (x, a, b) => { for (let d = -4; d <= 4; d++) { let q = 0; for (let i = 1; i < 10; i++) { const y = Math.round(a + (b - a) * i / 10), u = Math.round(x + d); if (u > 0 && u < W - 1 && Math.abs(S[y * W + u + 1] - S[y * W + u - 1]) > c0) q++; } if (q >= 7) return true; } return false; };
    for (let i = 0; i < riscos.length; i++) for (let j = i + 1; j < riscos.length; j++) { const a = riscos[i], b = riscos[j], h = b.y - a.y; if (h < 1.5 * alt) continue; if (h > 5.5 * alt) break; const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), m = Math.max(a.x1, b.x1) - Math.min(a.x0, b.x0); if (w < 0.88 * m || w < 3 * alt || w > 60 * alt) continue; const x0 = Math.min(a.x0, b.x0), x1 = Math.max(a.x1, b.x1); if (!fecha(x0, a.y, b.y) || !fecha(x1, a.y, b.y)) continue; o.push(cx4(x0, a.y, x1, b.y)); break; } return o; }

  function preparar(img, op = {}) {
    const g = G.endireitar(img, op), z = g.tipo === "reta" && op.ampliar !== 1 ? ampliacao(img) : 1; let R = g.imagem, H = g.H; if (z > 1) { R = G.retificar(R, [1, 0, 0, 0, 1, 0, 0, 0, 1], R.width, R.height, z); H = G.mul(H, [1 / z, 0, 0, 0, 1 / z, 0, 0, 0, 1]); }
    const W = R.width, HH = R.height, foto = g.tipo !== "reta", ruidosa = foto && G.manchas(G.luz(R), W, HH).ruido > 1.5, clara = ruidosa ? equilibrar(alisar(alisar(R))) : foto ? equilibrar(R) : R, pr = L.lerPrint(clara, { foto }), limpa = pr.marcas.length ? semMarcas(R, pr.ignorar) : R, Lz = G.luz(limpa), mt = G.manchas(Lz, W, HH), alt = mt.altura, S = G.suave(Lz, W, HH), riscos = linhasRetas(Lz, W, HH);
    const textos = mt.blocos.map((b, i) => ({ id: "X" + i, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 })), mold = molduras(S, W, HH, textos, alt, mt.ruido); textos.forEach((t, i) => { t.caixa = mold[i]; });
    const cob = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)), ar = (a) => (a.x1 - a.x0) * (a.y1 - a.y0), dentroDe = (b, c) => (b.x0 + b.x1) / 2 > c.x0 && (b.x0 + b.x1) / 2 < c.x1 && meio(b) > c.y0 && meio(b) < c.y1;
    // formulário não é tabela: as caixas dos campos ficam soltas, sem outra caixa encostada embaixo
    const emGrade = (c) => textos.some((t) => t.caixa && (Math.abs(t.caixa.y0 - c.y1) < 0.35 * alt || Math.abs(t.caixa.y1 - c.y0) < 0.35 * alt) && cob({ ...t.caixa, y0: 0, y1: 1 }, { ...c, y0: 0, y1: 1 }) > 0.5 * Math.min(t.caixa.x1 - t.caixa.x0, c.x1 - c.x0)), formulario = (c, n) => textos.filter((t) => t.caixa && dentroDe(t, c) && !emGrade(t.caixa)).length >= 0.3 * n;
    const E = foto ? { tabelas: [], blocos: [] } : L.estrutura(R, pr), tx = tabelasPorTexto(textos, alt, riscos, W, HH).filter((t) => !formulario(cx4(t.a, t.ys[0], t.b, t.ys.at(-1)), t.filas.reduce((s, f) => s + f.bs.length, 0)));
    const tabs = E.tabelas.filter((t) => !formulario(t.caixa, textos.filter((x) => dentroDe(x, t.caixa)).length)); for (const t of tabs) if (!t.cabecalho) t.incerta = true;
    for (const t of tx) { const c = cx4(t.a, t.ys[0], t.b, t.ys.at(-1)), cols = t.xs.slice(1).map((x, i) => ({ n: i + 1, x0: t.xs[i], x1: x })), ja = tabs.find((k) => cob(k.caixa, c) > 0.4 * Math.min(ar(c), ar(k.caixa))); if (ja) { if (cols.length > ja.colunas.length) { cols[0].x0 = Math.min(cols[0].x0, ja.caixa.x0); cols.at(-1).x1 = Math.max(cols.at(-1).x1, ja.caixa.x1); ja.colunas = cols; } continue; }
      tabs.push({ caixa: c, cabecalho: false, origem: "texto", incerta: true, linhas: t.ys.slice(1).map((y, i) => ({ n: i + 1, cabecalho: false, y0: t.ys[i], y1: y })), colunas: cols }); }
    tabs.sort((a, b) => a.caixa.y0 - b.caixa.y0 || a.caixa.x0 - b.caixa.x0).forEach((t, i) => { t.id = "T" + (i + 1); });
    const naTab = (b) => tabs.some((t) => dentroDe(b, t.caixa)), bl = [], soma = (c) => { if (!naTab(c) && !bl.some((k) => cob(k, c) > 0.6 * Math.min(ar(k), ar(c)))) bl.push(cx4(c.x0, c.y0, c.x1, c.y1)); };
    for (const t of textos) if (t.caixa) soma(t.caixa); for (const c of caixasDeCampo(riscos, alt, S, W, HH, mt.ruido)) soma(c);
    for (const b of E.blocos) { const d = textos.filter((t) => dentroDe(t, b)); if (d.length < 2) soma(b); }                             // bloco com dois textos são dois elementos: cada texto fala por si
    for (const t of textos) if (!naTab(t) && !bl.some((b) => cob(b, t) > 0.6 * ar(t))) bl.push(cx4(t.x0 - 2, t.y0 - 2, t.x1 + 2, t.y1 + 2));
    const estrutura = { formato: "sol.estrutura-tela/2", largura: W, altura: HH, tabelas: tabs, blocos: bl.map((b, i) => ({ id: "B" + (i + 1), ...b })) };
    return { original: { largura: img.width, altura: img.height }, geometria: { tipo: g.tipo, angulo: g.angulo, confiavel: g.confiavel, vertical: g.vertical || null, motivo: g.motivo }, H, I: G.inversa(H), foto, ampliacao: z, imagem: limpa, comMarcas: R, estrutura, textos, altura_letra: alt / z, print: pr.marcas, legivel: alt / z >= 5.5 };
  }
  const ampliacao = (img) => { const h = G.manchas(G.luz(img), img.width, img.height).altura; return h < 8.5 && img.width < 1700 ? 2 : 1; };

  // ---------- da imagem original para a endireitada e de volta
  function levar(f, T) { // marcação desenhada na original → mesma marcação na endireitada
    const p = (q) => G.aplicar(T.I, q[0], q[1]).map((v) => +v.toFixed(2)), P = f.pontos, zz = escalaEm(T, P[0]); let pts;
    if (f.tipo === "circulo" || f.tipo === "retangulo") { const [a, b] = [P[0], P.at(-1)], x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]), c = f.tipo === "circulo" ? Array.from({ length: 24 }, (_, i) => [(x0 + x1) / 2 + (x1 - x0) / 2 * Math.cos(i * Math.PI / 12), (y0 + y1) / 2 + (y1 - y0) / 2 * Math.sin(i * Math.PI / 12)]) : null;
      if (c) { const q = c.map(p); pts = [[Math.min(...q.map((k) => k[0])), Math.min(...q.map((k) => k[1]))], [Math.max(...q.map((k) => k[0])), Math.max(...q.map((k) => k[1]))]]; }
      else { const q = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(p); pts = [[(q[0][0] + q[3][0]) / 2, (q[0][1] + q[1][1]) / 2], [(q[1][0] + q[2][0]) / 2, (q[3][1] + q[2][1]) / 2]]; } }
    else pts = P.map(p); return { ...f, pontos: pts, espessura: Math.max(1, (f.espessura || 1) / zz), ...(f.tamanho ? { tamanho: f.tamanho / zz } : {}) };
  }
  const escalaEm = (T, p) => { const [x, y] = G.aplicar(T.I, p[0], p[1]), a = G.aplicar(T.H, x, y), b = G.aplicar(T.H, x + 10, y); return Math.max(0.05, Math.hypot(b[0] - a[0], b[1] - a[1]) / 10); };
  const cantos = (T, c) => [[c.x0, c.y0], [c.x1, c.y0], [c.x1, c.y1], [c.x0, c.y1]].map(([x, y]) => G.aplicar(T.H, x, y).map((v) => +v.toFixed(1)));

  // ---------- o que está escrito no alvo
  const recuo = (c, k) => cx4(c.x0 + k, c.y0 + k, c.x1 - k, c.y1 - k);
  async function lerCelula(T, t, l, c, leitor) { // texto dentro da célula: junta as manchas dela, para não pegar a régua
    const alt = T.altura_letra * T.ampliacao, m = T.textos.filter((b) => meio(b) > l.y0 && meio(b) < l.y1 && (b.x0 + b.x1) / 2 > c.x0 && (b.x0 + b.x1) / 2 < c.x1); if (!m.length) return { texto: null, certeza: "vazio", opcoes: [] };
    const q = cx4(Math.min(...m.map((b) => b.x0)) - 0.35 * alt, Math.min(...m.map((b) => b.y0)) - 0.3 * alt, Math.max(...m.map((b) => b.x1)) + 0.35 * alt, Math.max(...m.map((b) => b.y1)) + 0.3 * alt); q.y0 = Math.max(q.y0, l.y0 + 1); q.y1 = Math.min(q.y1, l.y1 - 1); return leitor.ler(T.imagem, q);
  }
  /** a 1ª fila é cabeçalho? Quando a cor não diz, o texto diz: títulos sem número em cima de colunas com números */
  async function conferirCabecalho(T, t, leitor) {
    if (!t.incerta || t.visto) return; t.visto = true; const am = [1, Math.min(2, t.linhas.length - 1), t.linhas.length - 1].filter((v, i, a) => a.indexOf(v) === i); let sim = 0, nao = 0, vistos = 0;
    for (const c of t.colunas) { const p = await lerCelula(T, t, t.linhas[0], c, leitor); if (!p.texto) continue; vistos++; const n1 = /\d/.test(p.texto); let q = 0; for (const i of am) { const v = await lerCelula(T, t, t.linhas[i], c, leitor); if (v.texto && (v.texto.match(/\d/g) || []).length >= 2) q++; } if (q >= Math.ceil(am.length * 0.6)) { if (n1) nao++; else sim++; } if (TITULOS.test(p.texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()) && !n1) sim += 0.5; }
    t.cabecalho = sim >= 1 && nao === 0 && vistos >= 2; if (t.cabecalho) t.linhas.forEach((l, i) => { l.n = i; l.cabecalho = i === 0; }); t.cabecalho_duvida = !t.cabecalho && nao === 0 && vistos >= 2;
  }
  const TITULOS = /^(nome|fornecedor|cliente|produto|descricao|item|codigo|valor|total|preco|data|vencimento|emissao|situacao|status|documento|numero|quantidade|qtd|saldo|parcela|cidade|telefone|responsavel|categoria|conta|banco|tipo|setor|cargo|funcionario|placa|motorista|destino|origem)\b/;
  async function rotuloDe(T, b, leitor) { // o nome do campo: texto solto à esquerda na mesma fila, ou logo acima e alinhado
    const alt = T.altura_letra * T.ampliacao, fora = T.textos.filter((x) => !x.caixa && !(x.x0 >= b.x0 - 3 && x.x1 <= b.x1 + 3 && x.y0 >= b.y0 - 3 && x.y1 <= b.y1 + 3)), h = b.y1 - b.y0;
    const ac = fora.filter((x) => x.y1 <= b.y0 + 3 && b.y0 - x.y1 < 1.6 * alt && x.x0 > b.x0 - 1.5 * alt && x.x0 < b.x0 + 2.5 * alt).sort((p, q) => q.y1 - p.y1)[0], es = fora.filter((x) => Math.abs(meio(x) - meio(b)) < Math.max(0.6 * alt, 0.3 * h) && x.x1 <= b.x0 + 2 && b.x0 - x.x1 < 16 * alt).sort((p, q) => q.x1 - p.x1)[0];
    if (ac && es) return null; const r = ac || es; if (!r) return null; const t = await leitor.ler(T.imagem, recuo(r, -0.35 * alt)); return t.texto && t.certeza !== "nenhuma" ? { ...t, lado: ac ? "acima" : "esquerda" } : null;   // os dois ao mesmo tempo: não escolhe por palpite
  }

  /** a leitura completa. leitor: criado por TextosD6.criar (ou null: sem textos, só posição) */
  async function interpretar(T, { formas = [], anotacoes = [], respostas = [], usarPrint = false, descartadas = [], hash = null } = {}, leitor) {
    const E = T.estrutura; if (leitor) for (const t of E.tabelas) await conferirCabecalho(T, t, leitor);
    const marcas = usarPrint ? T.print.filter((m) => !descartadas.includes(m.id)) : [], resp = new Map(respostas.map((r) => [r.chave, r.resposta])), extra = T.foto ? 1.5 : 0;
    const l = L.ler({ imagem: { largura: E.largura, altura: E.altura, hash }, estrutura: E, formas: formas.map((f) => levar(f, T)), doPrint: marcas, anotacoes, respostas, incerteza: extra });
    l.imagem = { ...T.original, hash }; l.geometria = T.geometria; l.textos_lidos = !!leitor;
    const perg = (tipo, i, pergunta, opcoes, sub) => { const chave = [tipo, i ? i.marcacoes.join("+") : "", sub].join("#"), r = resp.get(chave), op = opcoes.find((o) => o.id === r); l.conflitos.push({ chave, tipo, marcacoes: i ? i.marcacoes : [], numeros: i ? [i.n] : [], pergunta, opcoes, ponto: i && i.ponta ? [i.ponta.x, i.ponta.y] : null, resposta: op ? op.id : null }); if (op) l.esclarecidos.push({ pergunta, resposta: op.rotulo }); return op ? op.id : undefined; };
    // geometria em que não dá para confiar: pergunta antes de tudo
    if (!T.geometria.confiavel && T.geometria.tipo !== "cantos" && l.itens.length) perg("geometria", null, T.geometria.tipo === "indefinida" ? "Não consegui saber se esta imagem está reta. As linhas azuis estão em cima das linhas da tela?" : "Esta foto está inclinada e não tenho certeza do alinhamento. As linhas azuis estão em cima das linhas da tela?", [{ id: "sim", rotulo: "Sim, estão certas" }, { id: "cantos", rotulo: "Não: vou marcar os quatro cantos da tela", acao: "cantos" }], T.H.map((v) => v.toPrecision(4)).join());
    if (leitor) for (const i of l.itens) { if (i.descartada || i.ligado_a) continue; for (const a of i.alvos) await descrever(T, i, a, leitor, perg, l); }
    // opções das dúvidas também dizem o que está escrito, para a pessoa reconhecer
    if (leitor) for (const c of l.conflitos) if (!c.resposta) for (const o of c.opcoes) { const m = /^(T\d+)\.(L\d+|cab)(?:\.C(\d+))?$/.exec(o.id); if (m) { const t = E.tabelas.find((k) => k.id === m[1]), li = t && t.linhas.find((k) => (m[2] === "cab" ? k.cabecalho : !k.cabecalho && k.n === +m[2].slice(1))); if (li) { const p = await lerCelula(T, t, li, t.colunas[0], leitor), q = m[3] && +m[3] > 1 ? await lerCelula(T, t, li, t.colunas[+m[3] - 1], leitor) : null; const tx = [p, q].filter((k) => k && k.texto).map((k) => "“" + k.texto + "”" + (k.certeza === "alta" ? "" : " (?)")); if (tx.length) o.rotulo += ": " + tx.join(", "); } }
      else if (/^B\d+$/.test(o.id)) { const b = E.blocos.find((k) => k.id === o.id), t = b && await lerBloco(T, b, leitor); if (t && t.nome) o.rotulo = t.nome; } }
    for (const i of l.itens) { i.caixa_original = cantos(T, i.caixa); for (const k of ["ponta", "cauda", "centro"]) if (i[k]) { const [x, y] = G.aplicar(T.H, i[k].x, i[k].y); i[k] = { x: +x.toFixed(1), y: +y.toFixed(1), x_pct: +(x / T.original.largura * 100).toFixed(1), y_pct: +(y / T.original.altura * 100).toFixed(1) }; } for (const a of i.alvos) a.cantos = cantos(T, a.caixa); }
    for (const c of l.conflitos) { for (const o of c.opcoes) if (o.caixa) o.cantos = cantos(T, o.caixa); if (c.ponto) c.ponto_original = G.aplicar(T.H, ...c.ponto).map((v) => +v.toFixed(1)); }
    l.abertos = l.conflitos.filter((c) => !c.resposta).length; l.pronto = l.abertos === 0; l.formato = "sol.leitura-marcacoes/2"; return l;
  }
  async function lerBloco(T, b, leitor) { const alt = T.altura_letra * T.ampliacao, m = T.textos.filter((x) => x.x0 >= b.x0 - 3 && x.x1 <= b.x1 + 3 && meio(x) > b.y0 && meio(x) < b.y1); const valor = m.length ? await leitor.ler(T.imagem, cx4(Math.min(...m.map((x) => x.x0)) - 0.35 * alt, Math.min(...m.map((x) => x.y0)) - 0.3 * alt, Math.max(...m.map((x) => x.x1)) + 0.35 * alt, Math.max(...m.map((x) => x.y1)) + 0.3 * alt)) : { texto: null, certeza: "vazio", opcoes: [] }; const rot = await rotuloDe(T, b, leitor), tem = valor.texto, campo = !!rot && (b.x1 - b.x0) > 9 * alt;
    return { valor, rotulo: campo ? rot : null, nome: campo ? `campo “${rot.texto}”${tem ? `, com “${valor.texto}”` : ", vazio"}` : tem ? `“${valor.texto}”` : null }; }
  async function descrever(T, i, a, leitor, perg, l) {
    const conf = (oque, v, sub, caixa) => { // valor lido com dúvida: mostra o recorte e pergunta
      const ops = v.opcoes.map((t) => ({ id: "=" + t, rotulo: "“" + t + "”", caixa })); ops.push({ id: "posicao", rotulo: "Nenhum destes: siga só pela posição" }); return perg("confirmar_texto", i, `${i.rotulo} ${i.n}: não tenho certeza do que está escrito ${oque}. Qual é o certo?`, ops, sub); };
    if (a.tipo === "linha") { const t = T.estrutura.tabelas.find((k) => k.id === a.tabela), li = t.linhas.find((k) => k.n === a.linha && !!k.cabecalho === !!a.cabecalho), c = a.coluna ? t.colunas[a.coluna - 1] : null, cab = t.cabecalho && t.linhas[0];
      const id = a.cabecalho ? null : await lerCelula(T, t, li, t.colunas[0], leitor), tit = c && cab ? await lerCelula(T, t, cab, c, leitor) : null; if (id && id.texto && id.certeza === "alta") a.identificacao = id.texto; if (tit && tit.texto && tit.certeza !== "nenhuma") a.coluna_nome = tit.texto;
      if (t.cabecalho_duvida) a.contagem = "contando de cima, sem certeza se a primeira é cabeçalho";
      if (c && (a.coluna > 1 || a.cabecalho)) { const v = await lerCelula(T, t, li, c, leitor); if (v.certeza === "alta") a.valor = v.texto; else if (v.certeza === "vazio") a.valor = ""; else if (v.opcoes.length) { const r = conf(`na linha ${a.linha}${a.coluna_nome ? `, coluna “${a.coluna_nome}”` : ""}`, v, a.id + ".C" + a.coluna + "=" + v.opcoes.join("|"), caixaDe(li, c)); if (r && r[0] === "=") { a.valor = r.slice(1); a.valor_confirmado = true; } else if (r === undefined) a.valor_duvida = v.opcoes; } else a.valor_ilegivel = true; }
      else if (c && a.coluna === 1 && a.identificacao) a.valor = a.identificacao;
      a.descricao += (a.identificacao ? ` · linha de “${a.identificacao}”` : "") + (a.coluna_nome ? ` · coluna “${a.coluna_nome}”` : "") + (a.valor ? ` · valor “${a.valor}”` : a.valor === "" ? " · célula vazia" : a.valor_ilegivel ? " · texto ilegível na imagem" : ""); }
    else if (a.tipo === "bloco") { const b = T.estrutura.blocos.find((k) => k.id === a.bloco), t = await lerBloco(T, b, leitor); if (t.rotulo && t.rotulo.certeza !== "nenhuma") a.campo = t.rotulo.texto; if (t.valor.certeza === "alta") a.valor = t.valor.texto; else if (t.valor.certeza === "vazio") a.valor = ""; else if (t.valor.opcoes.length) { const r = conf(a.campo ? `no campo “${a.campo}”` : "neste ponto", t.valor, a.id + "=" + t.valor.opcoes.join("|"), a.caixa); if (r && r[0] === "=") { a.valor = r.slice(1); a.valor_confirmado = true; } else if (r === undefined) a.valor_duvida = t.valor.opcoes; } else a.valor_ilegivel = true;
      const [p] = cantos(T, a.caixa), q = cantos(T, a.caixa)[2]; a.descricao = (a.campo ? `campo “${a.campo}”` + (a.valor ? `, com “${a.valor}”` : "") : a.valor ? `“${a.valor}”` : "elemento") + ` na área (${Math.round(p[0])}, ${Math.round(p[1])}) a (${Math.round(q[0])}, ${Math.round(q[1])})`; }
  }
  const caixaDe = (l, c) => cx4(c.x0, l.y0, c.x1, l.y1);
  const api = { preparar, interpretar, equilibrar, semMarcas, tabelasPorTexto, linhasRetas, levar, cantos };
  if (no) module.exports = api; else raiz.InterpretarD6 = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
