/* D6 · interpretação de imagens — geometria (regras puras: sem tela, sem rede, sem IA).
 *   analisar(img)            a imagem está reta, inclinada ou é foto em perspectiva? Devolve a transformação e quanto dá para confiar nela
 *   retificar(img, H, w, h)  desenha a imagem endireitada; H leva da endireitada para a ORIGINAL
 *   aplicar(H, x, y) · inversa(H) · deCantos(quatro cantos) · clarear(img)
 * img = { data (RGBA), width, height }.
 */
(function (raiz) {
  "use strict";
  const med = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; };
  // ---------- contas de matriz 3×3
  const mul = (A, B) => [0, 3, 6].flatMap((i) => [0, 1, 2].map((j) => A[i] * B[j] + A[i + 1] * B[j + 3] + A[i + 2] * B[j + 6]));
  const aplicar = (H, x, y) => { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; };
  function inversa(m) { const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, q = a * A + b * B + c * C; return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((v) => v / q); }
  /** retângulo w×h → quatro cantos (sup. esq., sup. dir., inf. dir., inf. esq.) */
  function deCantos(q, w, h) {
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, dn = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / dn, k = (dx1 * sy - sx * dy1) / dn;
    return mul([x1 - x0 + g * x1, x3 - x0 + k * x3, x0, y1 - y0 + g * y1, y3 - y0 + k * y3, y0, g, k, 1], [1 / w, 0, 0, 0, 1 / h, 0, 0, 0, 1]);
  }
  // ---------- luminância e desfoque
  function luz(img) { const n = img.width * img.height, d = img.data, L = new Float32Array(n); for (let i = 0, j = 0; i < n; i++, j += 4) L[i] = d[j] * 0.299 + d[j + 1] * 0.587 + d[j + 2] * 0.114; return L; }
  function media(S, W, H, r) { // média em janela quadrada (duas passadas)
    const A = new Float32Array(S.length), B = new Float32Array(S.length);
    for (let y = 0; y < H; y++) { let s = 0; const o = y * W; for (let x = -r; x <= r; x++) s += S[o + Math.max(0, Math.min(W - 1, x))]; for (let x = 0; x < W; x++) { A[o + x] = s / (2 * r + 1); s += S[o + Math.min(W - 1, x + r + 1)] - S[o + Math.max(0, x - r)]; } }
    const s = new Float32Array(W); for (let y = -r; y <= r; y++) { const o = Math.max(0, Math.min(H - 1, y)) * W; for (let x = 0; x < W; x++) s[x] += A[o + x]; }
    for (let y = 0; y < H; y++) { const o = y * W, e = Math.min(H - 1, y + r + 1) * W, q = Math.max(0, y - r) * W; for (let x = 0; x < W; x++) { B[o + x] = s[x] / (2 * r + 1); s[x] += A[e + x] - A[q + x]; } }
    return B;
  }
  function suave(L, W, H) { const A = new Float32Array(L.length), B = new Float32Array(L.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = y * W + x; A[o] = (L[o - (x > 0 ? 1 : 0)] + 2 * L[o] + L[o + (x < W - 1 ? 1 : 0)]) / 4; } for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = y * W + x; B[o] = (A[o - (y > 0 ? W : 0)] + 2 * A[o] + A[o + (y < H - 1 ? W : 0)]) / 4; } return B; }
  function reduzir(L, W, H, f) { const w = Math.floor(W / f), h = Math.floor(H / f), o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let v = 0; v < f; v++) for (let u = 0; u < f; u++) s += L[(y * f + v) * W + x * f + u]; o[y * w + x] = s / (f * f); } return { L: o, W: w, H: h }; }
  const virar = (L, W, H) => { const o = new Float32Array(L.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o[x * H + y] = L[y * W + x]; return o; };
  // ---------- trechos de reta quase horizontais: segue a borda coluna a coluna
  function trechos(L, W, H, { corte = 5, minimo }) {
    const G = new Float32Array(L.length); for (let y = 1; y < H - 1; y++) for (let x = 0; x < W; x++) G[y * W + x] = L[(y + 1) * W + x] - L[(y - 1) * W + x];
    const pico = (i, s) => { const g = G[i] * s; return g > corte && g >= G[i - W] * s && g > G[i + W] * s; }, usado = [new Uint8Array(L.length), new Uint8Array(L.length)], out = [];
    for (const s of [1, -1]) { const U = usado[s > 0 ? 0 : 1];
      for (let x = 0; x < W - minimo; x += 3) for (let y = 2; y < H - 2; y++) {
        const i = y * W + x; if (U[i] || !pico(i, s)) continue; const pts = []; let v = y, falha = 0, inc = 0;
        for (let u = x; u < W; u++) { const prev = pts.length > 24 ? Math.round(v0(pts, u)) : v; let k = 0; for (const d of [0, 1, -1]) { const q = prev + d; if (q > 1 && q < H - 2 && pico(q * W + u, s)) { k = q; break; } } if (!k) { if (++falha > 4) break; continue; } falha = 0; v = k; const j = v * W + u; if (U[j]) { if (++inc > 6) break; } U[j] = 1; const a = G[j - W] * s, b = G[j] * s, c = G[j + W] * s, den = a - 2 * b + c; pts.push([u, v + (den ? Math.max(-0.5, Math.min(0.5, 0.5 * (a - c) / den)) : 0)]); }
        if (pts.length < minimo) continue; const r = reta(pts); if (r.erro < 0.75) out.push({ ...r, x0: pts[0][0], x1: pts.at(-1)[0], n: pts.length });
      } }
    return out;
  }
  function v0(p, x) { const n = p.length, a = p[Math.max(0, n - 48)], b = p[n - 1]; return b[1] + (b[1] - a[1]) / Math.max(1, b[0] - a[0]) * (x - b[0]); }
  function reta(p) { let n = p.length, sx = 0, sy = 0, xx = 0, xy = 0; for (const [x, y] of p) { sx += x; sy += y; xx += x * x; xy += x * y; } const m = (n * xy - sx * sy) / (n * xx - sx * sx), b = (sy - m * sx) / n; let e = 0; for (const [x, y] of p) e += (y - m * x - b) ** 2; return { m, b, erro: Math.sqrt(e / n) }; }
  /** as retas quase horizontais de uma imagem plana em perspectiva: inclinação = a + b·y + c·x (no centro). Ajuste que ignora as que destoam. */
  function campo(T, cx, cy) {
    if (T.length < 3) return null; const P = T.map((t) => { const xm = (t.x0 + t.x1) / 2; return { x: xm - cx, y: t.m * xm + t.b - cy, m: t.m, w: Math.min(400, t.x1 - t.x0) }; });
    const tot = P.reduce((s, p) => s + p.w, 0); let melhor = null;
    // y' = m; feixe por um ponto de fuga: m·(1 + u·x) = a + v·y + … → m = a + v·y − u·(m·x)  (linear em a, v, u)
    const resolver = (q) => { let A = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]; for (const p of q) { const f = [1, p.y / 1000, -p.m * p.x / 1000]; for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) A[i][j] += p.w * f[i] * f[j]; A[i][3] += p.w * f[i] * p.m; } } A[1][1] += tot * 1e-4; A[2][2] += tot * 3e-4; return sistema(A); };
    const dif = (s, p) => Math.abs((s[0] + s[1] * p.y / 1000) / (1 + s[2] * p.x / 1000) - p.m);
    const ord = [...P].sort((a, b) => b.w - a.w).slice(0, 24);
    for (let i = 0; i < ord.length; i++) for (let j = i + 1; j < ord.length; j++) { const a = ord[i], b = ord[j]; if (Math.abs(a.y - b.y) < 40) continue; const v = (a.m - b.m) / (a.y - b.y) * 1000; if (Math.abs(v) > 0.6) continue; const s = [a.m - v * a.y / 1000, v, 0]; const w = P.reduce((k, p) => k + (dif(s, p) < 0.012 ? p.w : 0), 0); if (!melhor || w > melhor.w) melhor = { w, s }; }
    if (!melhor) { const m0 = med(P.map((p) => p.m)); melhor = { s: [m0, 0, 0] }; }
    let s = melhor.s, dentro = []; for (const lim of [0.012, 0.008, 0.006, 0.006]) { dentro = P.filter((p) => dif(s, p) < lim); if (dentro.length < 3) return null; const n = resolver(dentro); if (!n) return null; s = n; }
    const peso = dentro.reduce((k, p) => k + p.w, 0) / tot, ys = dentro.map((p) => p.y); return { s, n: dentro.length, peso, erro: med(dentro.map((p) => dif(s, p))), alcance: Math.max(...ys) - Math.min(...ys) };
  }
  function sistema(A) { const n = A.length; for (let i = 0; i < n; i++) { let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k; if (Math.abs(A[p][i]) < 1e-12) return null; [A[i], A[p]] = [A[p], A[i]]; for (let k = 0; k < n; k++) if (k !== i) { const f = A[k][i] / A[i][i]; for (let j = i; j <= n; j++) A[k][j] -= f * A[i][j]; } } return A.map((l, i) => l[n] / l[i]); }
  /** ponto de fuga em coordenadas homogêneas a partir do campo: reta por (x,y) com inclinação m → passa por V */
  function fuga(c, cx, cy) { // m(1+u x)=a+v y  → direção do feixe: V = (−1/u, −a/v…) quando existem; na forma homogênea:
    const a = c.s[0], v = c.s[1] / 1000, u = c.s[2] / 1000;                      // resolve m = (a+v·y)/(1+u·x) = (y−Vy)/(x−Vx) com v≈−1/Vx…
    // feixe geral por V: m = (y − Vy)/(x − Vx) = (Vy − y)/(Vx − x) = (Vy/Vx − y/Vx)/(1 − x/Vx): a = Vy/Vx, v = u = −1/Vx
    const k = Math.abs(v) >= Math.abs(u) ? v : (u + v) / 2, w = -k; return [1 + 0 * cx, a, w]; // (Vx,Vy,1)·w, relativo ao centro
  }
  /** print de tela: bordas que ficam EXATAMENTE na mesma fila de pontos por um bom trecho, sem ruído. Foto não tem isso, nem imagem girada (a 0,3° a borda já muda de fila) */
  function degraus(L, W, H, tol = 1) {
    const min = 0.08 * W; let filas = 0, ultima = -9;
    for (let y = 1; y < H - 1; y++) { let n = 0, maior = 0, antes = 0; for (let x = 1, i = y * W + 1; x < W; x++, i++) { const d = L[i + W] - L[i]; if (Math.abs(d) >= 7 && Math.abs(L[i] - L[i - 1]) <= tol && Math.abs(L[i + W] - L[i + W - 1]) <= tol && (!n || Math.abs(d - antes) <= tol)) { n++; if (n > maior) maior = n; } else n = 0; antes = d; }
      if (maior >= min && y - ultima > 3) { filas += maior >= 0.35 * W ? 2 : 1; ultima = y; if (filas >= 2) return true; } }
    return false;
  }
  /** decide a geometria. { tipo, angulo, H, largura, altura, confiavel, motivo } — H: endireitada → original */
  function analisar(img, { cantos, semVerticais } = {}) {
    const W0 = img.width, H0 = img.height;
    if (cantos) { const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), w = Math.round(Math.max(d(cantos[0], cantos[1]), d(cantos[3], cantos[2]))), h = Math.round(Math.max(d(cantos[0], cantos[3]), d(cantos[1], cantos[2]))); return { tipo: "cantos", angulo: 0, H: deCantos(cantos, w, h), largura: w, altura: h, confiavel: true, motivo: "cantos marcados pela pessoa" }; }
    const f = Math.max(1, Math.round(Math.max(W0, H0) / 1400)), r = f > 1 ? reduzir(luz(img), W0, H0, f) : { L: luz(img), W: W0, H: H0 }, W = r.W, H = r.H, L = suave(r.L, W, H), cx = W / 2, cy = H / 2, min = Math.max(60, Math.round(Math.min(W, H) * 0.09));
    let hs = trechos(L, W, H, { minimo: min }); const Lv = virar(L, W, H); let vs = trechos(Lv, H, W, { minimo: Math.round(min * 0.6) });
    // sem réguas: as faixas de texto borradas na horizontal também dão a inclinação
    if (hs.reduce((s, t) => s + t.n, 0) < W * 1.5) { const B = faixas(L, W, H); hs = hs.concat(trechos(B, W, H, { minimo: min, corte: 3 })); }
    const ch = campo(hs, cx, cy), cv = campo(vs, cy, cx), graus = (m) => Math.atan(m) * 180 / Math.PI;
    if (!ch && degraus(luz(img), W0, H0)) return { tipo: "reta", angulo: 0, H: [1, 0, 0, 0, 1, 0, 0, 0, 1], largura: W0, altura: H0, confiavel: true, motivo: "print sem inclinação", linhas_h: 0, linhas_v: 0, peso_h: 0, peso_v: 0 };
    if (!ch) return { tipo: "indefinida", angulo: 0, H: [1, 0, 0, 0, 1, 0, 0, 0, 1], largura: W0, altura: H0, confiavel: false, motivo: "sem linhas suficientes para saber se está reta" };
    const am = ch.s[0], ch0 = hs.reduce((k, t) => k + (Math.abs(t.m) < 0.0006 ? t.n : 0), 0) / hs.reduce((k, t) => k + t.n, 0);   // num print, as linhas são exatamente horizontais
    const reto = Math.abs(graus(am)) < 0.12 && Math.abs(ch.s[1]) < 0.006 && (ch0 > 0.7 || !cv || Math.abs(graus(cv.s[0])) < 0.35);
    const info = { linhas_h: ch.n, linhas_v: cv ? cv.n : 0, peso_h: +ch.peso.toFixed(2), peso_v: cv ? +cv.peso.toFixed(2) : 0 };
    if (reto || (Math.abs(graus(am)) < 0.4 && degraus(luz(img), W0, H0, 2))) return { tipo: "reta", angulo: 0, H: [1, 0, 0, 0, 1, 0, 0, 0, 1], largura: W0, altura: H0, confiavel: true, motivo: "imagem reta", ...info };
    const vh = fuga(ch, cx, cy), usaV = !semVerticais && cv && cv.n >= 3 && cv.peso > (cv.n > 5 ? 0.4 : 0.7) && cv.alcance > W * 0.3; let vvv = [-am, 1, 0];
    if (usaV) { const q = fuga(cv, cy, cx); vvv = [q[1], q[0], q[2]]; }
    if (!usaV || Math.abs(Math.atan(vvv[0] / vvv[1]) + Math.atan(am)) > 0.35) vvv = [-am, 1, 0];
    // linha do infinito que passa pelos dois pontos de fuga; leva-a para longe e alinha os eixos
    const l = [vh[1] * vvv[2] - vh[2] * vvv[1], vh[2] * vvv[0] - vh[0] * vvv[2], vh[0] * vvv[1] - vh[1] * vvv[0]].map((v, i, a) => v / a[2]);
    const P = [1, 0, 0, 0, 1, 0, l[0], l[1], 1], dir = (v) => { const a = P[0] * v[0], b = v[1]; return [a, b]; }, dh = dir(vh), dv = dir(vvv), nh = Math.hypot(...dh), nv = Math.hypot(...dv);
    const A = inversa([dh[0] / nh, dv[0] / nv, 0, dh[1] / nh, dv[1] / nv, 0, 0, 0, 1]), F = mul(A, P);        // centro → endireitada
    const q = [[-cx, -cy], [cx, -cy], [cx, cy], [-cx, cy]].map(([x, y]) => aplicar(F, x, y)), x0 = Math.min(...q.map((p) => p[0])), x1 = Math.max(...q.map((p) => p[0])), y0 = Math.min(...q.map((p) => p[1])), y1 = Math.max(...q.map((p) => p[1]));
    if (!(x1 - x0 < 3 * W && y1 - y0 < 3 * H)) return { tipo: "indefinida", angulo: graus(am), H: [1, 0, 0, 0, 1, 0, 0, 0, 1], largura: W0, altura: H0, confiavel: false, motivo: "perspectiva forte demais", ...info };
    const Hc = mul([1, 0, cx, 0, 1, cy, 0, 0, 1], mul(inversa(F), [1, 0, x0, 0, 1, y0, 0, 0, 1])), Hf = mul([f, 0, 0, 0, f, 0, 0, 0, 1], mul(Hc, [1 / f, 0, 0, 0, 1 / f, 0, 0, 0, 1]));
    const persp = Math.abs(ch.s[1]) > 0.012 || (usaV && Math.abs(cv.s[1]) > 0.012);
    return { tipo: persp ? "perspectiva" : "inclinada", angulo: +graus(am).toFixed(2), H: Hf, largura: Math.round((x1 - x0) * f), altura: Math.round((y1 - y0) * f), confiavel: ch.n >= 5 && ch.peso > 0.45 && ch.erro < 0.004, vertical: usaV ? "linhas" : "suposta", motivo: persp ? "foto em perspectiva" : "imagem inclinada", ...info };
  }
  // ---------- manchas de texto (palavras e números), em imagem já endireitada na horizontal
  /** fundo local pela mediana numa grade de 6 px (janela de 26 px): o texto não a desloca, ao contrário da média */
  function fundos(L, W, H, q = 6, r = 13) { const gw = Math.ceil(W / q) + 1, gh = Math.ceil(H / q) + 1, F = new Float32Array(gw * gh), P = new Uint8Array(gw * gh), h = new Uint16Array(64); for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { h.fill(0); let n = 0; const y0 = Math.max(0, j * q - r), y1 = Math.min(H, j * q + r), x0 = Math.max(0, i * q - r), x1 = Math.min(W, i * q + r); for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { h[Math.min(63, L[y * W + x] >> 2)]++; n++; } let a = 0, k = 0; while (k < 63 && (a += h[k]) < n / 2) k++; F[j * gw + i] = k * 4 + 2; let l = 0; for (let u = Math.max(0, k - 2); u <= Math.min(63, k + 2); u++) l += h[u]; P[j * gw + i] = l > 0.8 * n ? 1 : 0; } return { F, P, gw, q }; }
  function manchas(L0, W, H, { juntar = 0.9, evitar = null } = {}) {
    const L = suave(L0, W, H), { F, P, gw, q: gq } = fundos(L, W, H), n = L.length, D = new Float32Array(n), am = [];
    for (let y = 0; y < H; y++) { const j = Math.floor(y / gq) * gw; for (let x = 0; x < W; x++) { const k = j + Math.floor(x / gq), v = L[y * W + x], i = y * W + x; D[i] = Math.min(Math.abs(v - F[k]), Math.abs(v - F[k + 1]), Math.abs(v - F[k + gw]), Math.abs(v - F[k + gw + 1])); if (D[i] > 12) { const X = Math.floor(x / gq), Y = Math.floor(y / gq); for (const [a, b] of [[-2, -2], [3, -2], [-2, 3], [3, 3]]) { const u = X + a, w = Y + b; if (u >= 0 && u < gw && w >= 0 && w * gw + u < F.length && P[w * gw + u]) D[i] = Math.min(D[i], Math.abs(v - F[w * gw + u])); } } if (i % 37 === 0) am.push(D[i]); } }
    const ruido = Math.max(0, med(am) - 1), corte = Math.max(16, 5 * ruido), M = new Uint8Array(n); for (let i = 0; i < n; i++) M[i] = D[i] > corte ? 1 : 0;
    // régua (traço fino e comprido) não é texto: sai antes de juntar
    const Z = new Uint8Array(n); for (let y = 0; y < H; y++) { let a = -1, f = 0, u1 = 0; for (let x = 0; x <= W; x++) { if (x < W && M[y * W + x]) { if (a < 0) a = x; f = 0; u1 = x; } else if (a >= 0 && (++f > 1 || x === W)) { if (u1 - a > 48) { let so = 0; for (let u = a; u <= u1; u++) if (!(y > 3 && M[(y - 4) * W + u]) && !(y < H - 4 && M[(y + 4) * W + u])) so++; if (so > 0.8 * (u1 - a)) for (let u = a; u <= u1; u++) Z[y * W + u] = 1; } a = -1; } } }
    for (let i = 0; i < n; i++) if (Z[i]) M[i] = 0;
    // o mesmo para o traço em pé: lado de campo e divisória
    const ZV = new Uint8Array(n); for (let x = 0; x < W; x++) { let a = -1; for (let y = 0; y <= H; y++) { if (y < H && M[y * W + x]) { if (a < 0) a = y; } else if (a >= 0) { if (y - a > 22) { let so = 0; for (let v = a; v < y; v++) if (!(x > 3 && M[v * W + x - 4]) && !(x < W - 4 && M[v * W + x + 4])) so++; if (so > 0.85 * (y - a)) for (let v = a; v < y; v++) Z[v * W + x] = ZV[v * W + x] = 1; } a = -1; } } }
    for (let i = 0; i < n; i++) if (Z[i]) M[i] = 0;
    const V = new Uint8Array(n), pilha = [], cs = [], cheias = [], cortados = [];
    for (let i = 0; i < n; i++) { if (!M[i] || V[i]) continue; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, q = 0, forca = 0, junto = 0; V[i] = 1; pilha.push(i);
      while (pilha.length) { const j = pilha.pop(), x = j % W, y = (j / W) | 0; q++; if (Z[j - 1] || Z[j + 1] || Z[j - W] || Z[j + W] || Z[j - 2] || Z[j + 2] || Z[j - 2 * W] || Z[j + 2 * W] || (evitar && evitar[j])) junto++; if (D[j] > forca) forca = D[j]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let v = Math.max(0, y - 1); v <= Math.min(H - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(W - 1, x + 1); u++) { const k = v * W + u; if (M[k] && !V[k]) { V[k] = 1; pilha.push(k); } } }
      const w = x1 - x0 + 1, h = y1 - y0 + 1; if (junto > 0.6 * q) { if (evitar && h > 6 && h < 40 && w < 60) cortados.push({ x0, y0, x1: x1 + 1, y1: y1 + 1 }); continue; }   // sobra de divisa, de canto de célula ou da marca que foi apagada
      if (h >= 14 && h <= 90 && w >= 1.3 * h && w <= 460 && q > 0.52 * w * h) { cheias.push({ x0, y0, x1: x1 + 1, y1: y1 + 1 }); continue; } if (h < 3 || h > 48 || w > 420 || q < 5 || (w > 30 && h < 4)) continue; cs.push({ x0, y0, x1: x1 + 1, y1: y1 + 1, forca }); }
    // resto fraco (canto de campo, sombra, ruído) não é letra: a letra contrasta muito mais
    { const f = med(cs.filter((c) => c.y1 - c.y0 >= 5).map((c) => c.forca)) || 0; for (let i = cs.length - 1; i >= 0; i--) if (cs[i].forca < 0.38 * f) cs.splice(i, 1); }
    // letras → palavras → texto da célula, pela distância em relação à altura
    cs.sort((a, b) => a.x0 - b.x0); const alt = med(cs.filter((c) => c.y1 - c.y0 >= 6).map((c) => c.y1 - c.y0)) || 12, g = [], caixas = [];
    // pedaços de uma divisória em pé (imagem inclinada ou borrada): estreitos, mais fracos que as letras e um embaixo do outro
    { const fo = cs.filter((c) => c.y1 - c.y0 >= 5).map((c) => c.forca).sort((p, q) => p - q), ff = fo[Math.floor(0.85 * fo.length)] || 0, fin = cs.filter((c) => c.x1 - c.x0 <= Math.max(4, 0.8 * alt) && c.y1 - c.y0 >= 0.35 * alt && c.forca < 0.55 * ff).map((c) => ({ c, x: (c.x0 + c.x1) / 2 })).sort((p, q) => p.x - q.x), tira = new Set(); for (let i = 0; i < fin.length; i++) { const v = []; for (let j = i; j < fin.length && fin[j].x - fin[i].x <= 4; j++) v.push(fin[j].c); if (v.length < 4) continue; const y0 = Math.min(...v.map((c) => c.y0)), y1 = Math.max(...v.map((c) => c.y1)); if (y1 - y0 > 6 * alt && v.reduce((t, c) => t + c.y1 - c.y0, 0) > 0.36 * (y1 - y0)) v.forEach((c) => tira.add(c)); } if (tira.size) for (let i = cs.length - 1; i >= 0; i--) if (tira.has(cs[i])) cs.splice(i, 1); }
    // peça cheia (botão, selo): o texto é o que destoa DENTRO dela
    for (const c of cheias) { const a = Array.from({ length: 64 }, () => 0); let tt = 0; for (let y = c.y0 + 2; y < c.y1 - 2; y++) for (let x = c.x0 + 2; x < c.x1 - 2; x++) { a[Math.min(63, L[y * W + x] >> 2)]++; tt++; } let k = 0, ac = 0; while (k < 63 && (ac += a[k]) < tt / 2) k++; const fundo = k * 4 + 2, vis = new Set(), den = []; const hc = c.y1 - c.y0; if (hc < 1.9 * alt) { cs.push(c); continue; }
      const m = 3, ok = (x, y) => x >= c.x0 + m && x < c.x1 - m && y >= c.y0 + m && y < c.y1 - m && Math.abs(L[y * W + x] - fundo) > Math.max(corte, 26); for (let y = c.y0 + m; y < c.y1 - m; y++) for (let x = c.x0 + m; x < c.x1 - m; x++) { const i = y * W + x; if (vis.has(i) || !ok(x, y)) continue; let x0 = x, x1 = x, y0 = y, y1 = y, q = 0; vis.add(i); const p = [i]; while (p.length) { const j = p.pop(), u = j % W, v = (j / W) | 0; q++; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; for (let dv = -1; dv < 2; dv++) for (let du = -1; du < 2; du++) { const kk = (v + dv) * W + u + du; if (!vis.has(kk) && ok(u + du, v + dv)) { vis.add(kk); p.push(kk); } } } if (q >= 4 && y1 - y0 >= 0.22 * hc && y1 - y0 < 0.8 * (c.y1 - c.y0) && x0 > c.x0 + m && x1 < c.x1 - m - 1) den.push({ x0, y0, x1: x1 + 1, y1: y1 + 1 }); }
      if (den.length >= 2 || (den.length && hc > 1.8 * alt)) { caixas.push(c); cs.push(...den); } else if (hc < 2.2 * alt) cs.push(c); }
    cs.sort((a, b) => a.x0 - b.x0);
    const divide = (k, c) => { const y = Math.round((Math.max(c.y0, k.y0) + Math.min(c.y1, k.y1)) / 2); if (y < 0 || y >= H) return false; for (let x = k.x1 - 1; x <= c.x0; x++) if (ZV[y * W + x]) return true; return false; };   // há uma divisória entre os dois pedaços
    for (const c of cs) { let m = null, d = 1e9; for (const k of g) { const dx = c.x0 - k.x1, vy = Math.min(c.y1, k.y1) - Math.max(c.y0, k.y0); if (!divide(k, c) && dx < juntar * Math.max(alt, 0.75 * Math.min(k.y1 - k.y0, 1.8 * alt)) && dx < d && vy > -0.12 * alt && Math.max(c.y1, k.y1) - Math.min(c.y0, k.y0) < 2.1 * alt) { m = k; d = dx; } } if (m) { m.x0 = Math.min(m.x0, c.x0); m.y0 = Math.min(m.y0, c.y0); m.x1 = Math.max(m.x1, c.x1); m.y1 = Math.max(m.y1, c.y1); m.n++; } else g.push({ ...c, n: 1 }); }
    const riscado = (k) => { if (!evitar || k.n > 1 || k.x1 - k.x0 < 5 * (k.y1 - k.y0)) return false; for (let y = k.y0; y < k.y1; y++) for (let x = k.x0; x < k.x1; x++) if (evitar[y * W + x]) return true; return false; };   // faixa inteiriça encostada na marca: sombra do traço apagado, não texto
    return { altura: alt, ruido, corte, caixas, cortados, blocos: g.filter((k) => !riscado(k) && k.y1 - k.y0 >= 0.55 * alt && k.y1 - k.y0 <= 2.6 * alt && k.x1 - k.x0 >= 0.5 * alt) };
  }
  /** prumo: acha a correção vertical que mais alinha o começo (ou o fim) dos textos. Devolve a transformação endireitada → aprumada, ou null */
  function prumo(blocos, W, H, { folga = 0.3, fuga = 0.22 } = {}) {
    const B = blocos.filter((b) => b.x1 - b.x0 > 8); if (B.length < 9) return null; const cx = W / 2, cy = H / 2, P = B.map((b) => [[b.x0 - cx, (b.y0 + b.y1) / 2 - cy], [b.x1 - cx, (b.y0 + b.y1) / 2 - cy]]);
    const nota = (s, k, tol) => { const melhor = new Float32Array(P.length); for (const lado of [0, 1]) { const v = P.map((p, i) => { const [x, y] = p[lado]; return [(x + s * y) / (1 + k * y), y, i]; }).sort((a, b) => a[0] - b[0]); let a = 0, b = 0;
        for (let i = 0; i < v.length; i++) { while (v[i][0] - v[a][0] > tol) a++; while (b < v.length && v[b][0] - v[i][0] <= tol) b++; const ys = []; let t = 0; for (let j = a; j < b; j++) if (j !== i && Math.abs(v[j][1] - v[i][1]) > 12 && !ys.some((y) => Math.abs(y - v[j][1]) < 12)) { ys.push(v[j][1]); t += 1 - Math.abs(v[i][0] - v[j][0]) / tol; } if (ys.length >= 2 && t > melhor[v[i][2]]) melhor[v[i][2]] = t; } }
      return melhor.reduce((x, y) => x + Math.min(8, y), 0) * (1 - 0.25 * Math.abs(s) - 0.15 * Math.abs(k * cy)); };
    let m = { s: 0, k: 0, n: -1 }; const K = fuga / cy; const zero = nota(0, 0, 4);
    for (let s = -folga; s <= folga; s += Math.min(0.01, folga / 4)) for (let k = -K; k <= K * 1.001; k += K / 6) { const n = nota(s, k, 7); if (n > m.n) m = { s, k, n }; }
    for (const [ps, pk, tol] of [[Math.min(0.004, folga / 8), K / 14, 5], [0.0012, K / 40, 3.5], [0.0005, K / 100, 2.5]]) { let b = { ...m, n: -1 }; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const s = Math.max(-folga, Math.min(folga, m.s + i * ps)), k = Math.max(-K, Math.min(K, m.k + j * pk)), n = nota(s, k, tol) - 0.02 * Math.abs(j); if (n > b.n) b = { s, k, n }; } m = b; }
    const n = nota(m.s, m.k, 4), pares = B.length * 1.2; return { s: m.s, k: m.k, ganho: n / Math.max(1, zero), forca: n / pares, M: mul([1, 0, cx, 0, 1, cy, 0, 0, 1], mul([1, m.s, 0, 0, 1, 0, 0, m.k, 1], [1, 0, -cx, 0, 1, -cy, 0, 0, 1])) };
  }
  /** análise completa: endireita, apruma pelo texto e devolve a imagem já endireitada. Com poucas linhas verticais, compara os dois caminhos e fica com o que mais alinha as colunas de texto. */
  function endireitar(img, op = {}) {
    const a = analisar(img, op); if (a.tipo === "reta" || a.tipo === "indefinida" || op.cantos) return { ...a, imagem: a.tipo === "cantos" ? retificar(img, a.H, a.largura, a.altura) : img };
    const um = aprumar(img, a); if (a.vertical !== "linhas" || (a.linhas_v >= 6 && a.peso_v > 0.8)) return um;
    const b = analisar(img, { semVerticais: true }), dois = b.tipo === "reta" || b.tipo === "indefinida" ? null : aprumar(img, b); return dois && (dois.prumo || 0) > Math.max(a.linhas_v < 4 ? 1.1 : 2, 1.25 * (um.prumo || 0) + 0.15) ? dois : um;
  }
  function aprumar(img, a0) {
    let a = { ...a0 }, o = retificar(img, a.H, a.largura, a.altura);
    for (let volta = 0; volta < 3; volta++) {
      const linhas = a0.vertical === "linhas", incl = a0.tipo === "inclinada", p = prumo(manchas(luz(o), o.width, o.height).blocos, o.width, o.height, { folga: volta ? 0.04 : linhas ? 0.02 : incl ? 0.03 : 0.32, fuga: volta ? 0.03 : linhas || incl ? 0.02 : 0.22 }); if (!p) break;
      a.prumo = +p.forca.toFixed(2); if (p.forca < (linhas ? 1.2 : 1)) break; if (volta === 2 || p.ganho < 1.03 || (Math.abs(p.s) < 0.001 && Math.abs(p.k) * o.height < 0.002)) { if (!linhas) a.vertical = "texto"; break; }
      const I = inversa(p.M), q = [[0, 0], [a.largura, 0], [a.largura, a.altura], [0, a.altura]].map(([x, y]) => aplicar(p.M, x, y)), x0 = Math.min(...q.map((k) => k[0])), y0 = Math.min(...q.map((k) => k[1])), x1 = Math.max(...q.map((k) => k[0])), y1 = Math.max(...q.map((k) => k[1])); if (!(x1 - x0 < 2 * a.largura && y1 - y0 < 2 * a.altura)) break;
      a = { ...a, H: mul(a.H, mul(I, [1, 0, x0, 0, 1, y0, 0, 0, 1])), largura: Math.round(x1 - x0), altura: Math.round(y1 - y0) }; o = retificar(img, a.H, a.largura, a.altura);
    }
    if (a.tipo === "perspectiva" && (a.vertical === "suposta" || (a.linhas_v < 4 && (a.prumo || 0) < 1))) a.confiavel = false;   // melhor pedir os quatro cantos do que chutar
    return { ...a, imagem: o };
  }
  function faixas(L, W, H) { const B = media(L, W, H, 10), T = new Float32Array(L.length); for (let i = 0; i < T.length; i++) T[i] = Math.min(60, Math.abs(L[i] - B[i])); const o = new Float32Array(L.length), r = 14; for (let y = 0; y < H; y++) { let s = 0; for (let x = 0; x < W; x++) { s += T[y * W + x] - (x > 2 * r ? T[y * W + x - 2 * r - 1] : 0); if (x >= r) o[y * W + x - r] = s / (2 * r + 1); } } return suave(suave(o, W, H), W, H); }
  function retificar(img, H, w, h, z = 1) { // z amplia; bilinear; fora da foto repete a borda, para não criar um risco que não existe
    const W2 = Math.round(w * z), H2 = Math.round(h * z), o = { data: new Uint8ClampedArray(W2 * H2 * 4), width: W2, height: H2 }, s = img.data, W = img.width, HH = img.height, D = o.data;
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const X = (x + 0.5) / z, Y = (y + 0.5) / z, q = H[6] * X + H[7] * Y + H[8], u = (H[0] * X + H[1] * Y + H[2]) / q - 0.5, v = (H[3] * X + H[4] * Y + H[5]) / q - 0.5, k = (y * W2 + x) * 4; D[k + 3] = 255;
      const i = Math.max(0, Math.min(W - 2, Math.floor(u))), j = Math.max(0, Math.min(HH - 2, Math.floor(v))), a = Math.max(0, Math.min(1, u - i)), b = Math.max(0, Math.min(1, v - j)), p = (j * W + i) * 4, r = p + W * 4;
      for (let c = 0; c < 3; c++) D[k + c] = (s[p + c] * (1 - a) + s[p + 4 + c] * a) * (1 - b) + (s[r + c] * (1 - a) + s[r + 4 + c] * a) * b; }
    return o;
  }
  const api = { mul, aplicar, inversa, deCantos, luz, media, suave, med, analisar, retificar, manchas, prumo, endireitar };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else raiz.GeometriaD6 = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
