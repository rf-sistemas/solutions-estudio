/* D6 · interpretação de imagens — o que é da PRÓPRIA TELA e o que a pessoa desenhou por cima; e qual botão está na ponta da seta.
 *   separar(img, marcas, { alt })          { ficam, tela, possiveis }: tela = com certeza da imagem original (ícone, calendário, faixa); possiveis = parece da imagem, fica à mão na lista, sem pergunta
 *   recipiente(img, x, y, { alt })         a caixa do botão ou campo que contém o ponto, com o lugar do texto, ou null
 *   entreDois(img, ponta, dir, { alt, textos, tabelas })   a ponta parou entre dois vizinhos: devolve os dois
 *   naPonta(img, ponta, dir, { alt, alcance })   o mesmo, também quando a seta parou perto, antes de encostar
 * Só pixels, sem rede. Nada some: o que sai daqui, com certeza ou não, aparece na lista "Fora da leitura" (interpretar.js junta os dois grupos em possiveis).
 */
(function (raiz) {
  "use strict";
  const med = (v) => { const o = [...v].sort((a, b) => a - b); return o.length ? o[o.length >> 1] : 0; }, cx4 = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
  const larg = (c) => c.x1 - c.x0, altu = (c) => c.y1 - c.y0, meioX = (c) => (c.x0 + c.x1) / 2, meioY = (c) => (c.y0 + c.y1) / 2, corDe = (m) => [1, 3, 5].map((i) => parseInt(m.cor.slice(i, i + 2), 16)), croma = (c) => Math.max(...c) - Math.min(...c);
  const dentroDe = (a, b, k = 0) => a.x0 >= b.x0 - k && a.x1 <= b.x1 + k && a.y0 >= b.y0 - k && a.y1 <= b.y1 + k;

  /** peças: tudo que destoa do fundo em volta, em metade do tamanho (ícones, bolinhas, chaves, letras) */
  function pecas(img, min, max) {
    const W = img.width >> 1, H = img.height >> 1, d = img.data, W0 = img.width, q = 24, gw = Math.ceil(W / q), gh = Math.ceil(H / q), F = new Uint8Array(gw * gh * 3), px = (x, y, c) => d[((y * 2) * W0 + x * 2) * 4 + c];
    // (duas divisões de cor, para o ruído do JPG não repartir o fundo em dois)
    // fundo de cada quadro: a cor mais comum na BORDA de uma janela maior, para o próprio ícone não virar fundo
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const x0 = Math.max(0, i * q - 2 * q), x1 = Math.min(W - 1, (i + 3) * q), y0 = Math.max(0, j * q - q), y1 = Math.min(H - 1, (j + 2) * q), conta = new Map(); let melhor = null; for (let y = y0; y <= y1; y += 3) for (let x = x0; x <= x1; x += 3) for (const o of [0, 8]) { const k = o << 15 | ((px(x, y, 0) + o) >> 4) << 10 | ((px(x, y, 1) + o) >> 4) << 5 | (px(x, y, 2) + o) >> 4, c = conta.get(k) || { n: 0, x, y }; c.n++; conta.set(k, c); if (!melhor || c.n > melhor.n) melhor = c; } for (let c = 0; c < 3; c++) F[(j * gw + i) * 3 + c] = px(melhor.x, melhor.y, c); }
    // barra que atravessa a tela (aplicativos, menu): a cor que domina a linha inteira também é fundo
    const daLinha = (y) => { const conta = new Map(); let m = null, n = 0; for (let x = 0; x < W; x += 4) { n++; const k = ((px(x, y, 0) + 4) >> 3) << 12 | ((px(x, y, 1) + 4) >> 3) << 6 | (px(x, y, 2) + 4) >> 3, c = conta.get(k) || { n: 0, x }; c.n++; conta.set(k, c); if (!m || c.n > m.n) m = c; } return m.n > 0.42 * n ? [0, 1, 2].map((c) => px(m.x, y, c)) : null; };
    const M = new Uint8Array(W * H), V = new Uint8Array(W * H), out = [], pilha = []; for (let y = 0; y < H; y++) { const g = daLinha(y); for (let x = 0; x < W; x++) { if (g && Math.abs(px(x, y, 0) - g[0]) + Math.abs(px(x, y, 1) - g[1]) + Math.abs(px(x, y, 2) - g[2]) <= 20) continue; const k = (((y / q) | 0) * gw + ((x / q) | 0)) * 3; if (Math.abs(px(x, y, 0) - F[k]) + Math.abs(px(x, y, 1) - F[k + 1]) + Math.abs(px(x, y, 2) - F[k + 2]) > 34) M[y * W + x] = 1; } }
    for (let i = 0; i < M.length; i++) { if (!M[i] || V[i]) continue; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, n = 0; V[i] = 1; pilha.push(i); while (pilha.length) { const j = pilha.pop(), x = j % W, y = (j / W) | 0; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let v = Math.max(0, y - 1); v <= Math.min(H - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(W - 1, x + 1); u++) { const k = v * W + u; if (M[k] && !V[k]) { V[k] = 1; pilha.push(k); } } }
      const c = cx4(x0 * 2, y0 * 2, x1 * 2 + 2, y1 * 2 + 2); if (larg(c) <= max && altu(c) <= max && larg(c) >= 6 && altu(c) >= 6) out.push(c); }
    for (let mudou = true; mudou;) { mudou = false; for (let i = 0; i < out.length && !mudou; i++) for (let j = i + 1; j < out.length; j++) { const a = out[i], b = out[j]; if (a.x0 < b.x1 + 2 && b.x0 < a.x1 + 2 && a.y0 < b.y1 + 2 && b.y0 < a.y1 + 2) { const u = cx4(Math.min(a.x0, b.x0), Math.min(a.y0, b.y0), Math.max(a.x1, b.x1), Math.max(a.y1, b.y1)); if (larg(u) > max || altu(u) > max) continue; out[i] = u; out.splice(j, 1); mudou = true; break; } } }
    return out.filter((c) => Math.max(larg(c), altu(c)) >= min);
  }
  /** fileira: três ou mais peças quase quadradas, do mesmo tamanho, alinhadas (barra de aplicativos, paleta de cores, ícones de uma lista) */
  function fileiras(ps, folga = 1) {   // folga: na foto o mesmo ícone sai de tamanhos um pouco diferentes
    const o = new Set(), quad = ps.filter((p) => larg(p) / altu(p) > 0.72 && larg(p) / altu(p) < 1.4); for (const p of quad) for (const [eixo, passo] of [[meioY, meioX], [meioX, meioY]]) { const t = Math.max(larg(p), altu(p)), g = quad.filter((r) => Math.abs(Math.max(larg(r), altu(r)) - t) <= 0.14 * folga * t && Math.abs(eixo(r) - eixo(p)) <= 0.12 * folga * t && Math.abs(passo(r) - passo(p)) < 9 * t); if (g.length >= 3) g.forEach((r) => { r.irmas = Math.max(r.irmas || 0, g.length); o.add(r); }); } return [...o];
  }
  function separar(img, marcas, { alt, foto = false, textos = [] } = {}) {
    if (!marcas.length) return { ficam: [], tela: [], possiveis: [] };
    const W = img.width, H = img.height, d = img.data, s = Math.max(1, W / 1280), tela = new Set(), talvez = new Set(), max = Math.max(110 * s, 7 * alt), icones = fileiras(pecas(img, Math.max(14 * s, 1.1 * alt), max), foto ? 1.6 : 1);
    const cor = (x, y) => { const k = (Math.min(H - 1, Math.max(0, Math.round(y))) * W + Math.min(W - 1, Math.max(0, Math.round(x)))) * 4; return [d[k], d[k + 1], d[k + 2]]; }, dif = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
    for (const m of marcas) { const c = m.caixa, w = larg(c), h = altu(c);
      const inteira = (p) => m.tipo === "seta" && m.confianca !== "baixa" && p.irmas < 4 && Math.max(w, h) > 4.5 * alt;   // seta grande que caiu por acaso ao lado de duas peças do mesmo tamanho
      if (icones.some((p) => dentroDe(c, p, 3 * s) && !inteira(p))) { (foto || m.tipo === "seta" ? talvez : tela).add(m); continue; }                                      // parte de um ícone de uma fileira
      // faixa de compromisso, etiqueta, selo: duas ou mais irmãs do mesmo tamanho exato. Só para faixa cheia: retângulos de contorno iguais são o que a ferramenta de forma desenha
      if (m.tipo === "destacador") { const irmas = marcas.filter((q) => q !== m && q.tipo === m.tipo && Math.abs(altu(q.caixa) - h) <= 1.5 * s && Math.abs(larg(q.caixa) - w) <= 2.5 * s && (Math.abs(q.caixa.x0 - c.x0) > 2 || Math.abs(q.caixa.y0 - c.y0) > 2)), cores = new Set([m, ...irmas].map((q) => corDe(q).map((v) => v >> 5).join())); if (irmas.length >= 2 || (irmas.length && cores.size > 1)) { tela.add(m); continue; } }
      // faixa interrompida: o fundo da página aparece inteiro no meio dela. São compromissos vizinhos; o destacador da pessoa é contínuo
      if (m.tipo === "destacador" && !foto && w >= 20 * alt) { const f = corDe(m); let vao = 0, maior = 0; for (let x = c.x0 + alt; x < c.x1 - alt; x++) { const b = cor(x, c.y0 - 5); let n = 0, ig = 0; for (let y = c.y0 + 3; y < c.y1 - 3; y += 2) { n++; const k = cor(x, y); if (dif(k, b) < 20 && dif(k, f) > 40) ig++; } vao = ig >= n - 1 ? vao + 1 : 0; maior = Math.max(maior, vao); } if (maior >= 0.4 * alt) { tela.add(m); continue; } }
      // palavra colorida e grossa ("Desfazer" em amarelo sobre aviso escuro): o fundo de fora aparece entre as letras. O destacador tinge tudo o que cobre
      if (m.tipo === "destacador" && !foto && h <= 1.9 * alt && w < 20 * alt) { const f = corDe(m), vs = [cor(c.x0 - 6, meioY(c)), cor(c.x1 + 5, meioY(c)), cor(meioX(c), c.y0 - 6), cor(meioX(c), c.y1 + 5)], b = vs.find((v) => vs.filter((u) => dif(u, v) < 40).length >= 3); let n = 0, ig = 0; if (b) for (let y = Math.ceil(c.y0) + 1; y < c.y1 - 1; y++) for (let x = Math.ceil(c.x0) + 1; x < c.x1 - 1; x++) { n++; const k = cor(x, y); if (dif(k, b) < 60 && dif(k, f) > 90) ig++; } if (b && dif(b, f) > 150 && ig > 0.22 * n) { tela.add(m); continue; } }
      // letra branca sobre a faixa, em página clara: o destacador é transparente e nunca clareia a letra
      if (m.tipo === "destacador" && !foto && w < 20 * alt) { const v = [], f = corDe(m), lf = f[0] + f[1] + f[2]; for (let y = c.y0 + 2; y < c.y1 - 2; y++) for (let x = c.x0 + 2; x < c.x1 - 2; x += 1) v.push(cor(x, y)); const fundo = [cor(c.x0 - 6, meioY(c)), cor(c.x1 + 5, meioY(c)), cor(meioX(c), c.y0 - 5), cor(meioX(c), c.y1 + 5)].map((k) => k[0] + k[1] + k[2]), brancas = v.filter((k) => k[0] + k[1] + k[2] > Math.max(lf + 90, 690)).length; if (med(fundo) > 600 && brancas > 0.025 * v.length) { tela.add(m); continue; } }
      // botão ou aba cheia: alto como um botão, com o texto no meio exato dos quatro lados. A faixa da pessoa acompanha a linha do texto e não centraliza assim
      if (m.tipo === "destacador" && !foto && h >= 3.2 * alt) { const q = recipiente(img, c.x0 + 0.5 * alt, meioY(c), { alt }), t = q && q.tinta; if (t && larg(q) > 0.9 * w && larg(q) < 1.1 * w && altu(q) > 0.9 * h && altu(q) < 1.1 * h && Math.abs(t.x0 - q.x0 - (q.x1 - t.x1)) <= 4 * s && Math.min(t.x0 - q.x0, q.x1 - t.x1) >= alt && Math.abs(t.y0 - q.y0 - (q.y1 - t.y1)) <= 0.3 * alt) { talvez.add(m); continue; } }
      // "sublinhado" que sobe e desce várias linhas: é a linha de um gráfico
      if (m.tipo === "sublinhado" && h > 4 * alt) { talvez.add(m); continue; }
      // traço que continua na cor do que está em volta: pedaço de degradê, cabeçalho ou menu
      if (m.tipo !== "destacador" && m.tipo !== "seta") { const f = corDe(m), k = Math.max(4, 0.5 * alt); let n = 0, ig = 0; for (let x = c.x0 - k; x <= c.x1 + k; x += 2) for (const y of [c.y0 - k, c.y1 + k]) if (x >= 0 && y >= 0 && x < W && y < H) { n++; if (dif(cor(x, y), f) < 75) ig++; } for (let y = c.y0 - k; y <= c.y1 + k; y += 2) for (const x of [c.x0 - k, c.x1 + k]) if (x >= 0 && y >= 0 && x < W && y < H) { n++; if (dif(cor(x, y), f) < 75) ig++; } if (n && ig > 0.3 * n) { tela.add(m); continue; } }
      // anel perfeito e pequeno, sem texto dentro: relógio, botão de opção, ícone. Pode ser uma volta da pessoa em torno de um desenho: fica como possível
      if (m.tipo === "circulo" && Math.abs(w - h) <= Math.max(2, 0.05 * w) && w < Math.max(6 * alt, 80 * s) && !textos.some((t) => meioX(t) > c.x0 && meioX(t) < c.x1 && meioY(t) > c.y0 && meioY(t) < c.y1 && (larg(t) > 0.45 * w || (larg(t) > 0.3 * w && altu(t) < 1.3 * alt && altu(t) > 0.6 * alt && larg(t) > 1.2 * altu(t))))) { talvez.add(m); continue; }
    }
    const soltos = marcas.filter((m) => m.tipo === "destacador" && !tela.has(m) && larg(m.caixa) < 20 * alt);
    if (soltos.length && !foto) { const fs = pecas(img, alt, 20 * alt).filter((p) => larg(p) > 2 * altu(p) && altu(p) < 3 * alt); for (const m of soltos) { const a = fs.find((p) => dentroDe(m.caixa, p, 4 * s) && altu(p) < altu(m.caixa) + 6 * s); if (a && fs.filter((p) => Math.abs(altu(p) - altu(a)) <= 3 * s && Math.abs(larg(p) - larg(a)) <= 5 * s).length >= 3) tela.add(m); } }   // agenda: três ou mais faixas do mesmo tamanho, de qualquer cor
    // a pessoa costuma usar uma cor só: havendo uma marca clara, traço curto e sem forma, de outra cor, é da tela
    const resto = marcas.filter((m) => !tela.has(m) && !talvez.has(m)), claras = resto.filter((m) => (m.tipo === "seta" && m.confianca !== "baixa") || ((m.tipo === "circulo" || m.tipo === "retangulo") && textos.some((t) => meioX(t) > m.caixa.x0 && meioX(t) < m.caixa.x1 && meioY(t) > m.caixa.y0 && meioY(t) < m.caixa.y1)));
    const lado = (m) => Math.max(larg(m.caixa), altu(m.caixa)), outraCor = (m, v) => v.length && v.every((c) => dif(corDe(c), corDe(m)) > 130);
    const desbotadas = foto ? resto.filter((m) => m.tipo === "destacador" && larg(m.caixa) < 20 * alt && croma(corDe(m)) < 90 && outraCor(m, claras)) : [];
    for (const m of resto) {
      if (m.tipo === "circulo" || m.tipo === "retangulo") continue; const f = corDe(m);
      if (m.tipo === "destacador") { if (desbotadas.length >= 2 && desbotadas.includes(m)) talvez.add(m); continue; }                      // na foto, duas ou mais faixas desbotadas: agenda ou etiquetas; uma só pode ser o marca-texto da pessoa
      if (m.tipo === "seta" && claras.includes(m)) { if (lado(m) < (foto ? 3.5 : 3) * alt && outraCor(m, claras.filter((c) => c !== m && lado(c) > 1.6 * lado(m)))) talvez.add(m); continue; }   // pedaço de ícone em forma de seta
      if ((lado(m) < (foto ? 5 : 3.5) * alt || (foto && Math.max(...f) < 115)) && outraCor(m, claras)) talvez.add(m);
    }
    return { ficam: marcas.filter((m) => !tela.has(m) && !talvez.has(m)), tela: [...tela], possiveis: [...talvez] };
  }

  // ---------------------------------------------------------------- o botão na ponta da seta
  function recipiente(img, x, y, { alt, tol = 30, coberto = null } = {}) {   // coberto: onde a marca da pessoa passa; fecha a borda que ela cobre e não conta como letra
    const W = img.width, H = img.height, d = img.data; x = Math.round(x); y = Math.round(y); if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1 || (coberto && coberto[y * W + x])) return null;
    const maxW = Math.round(Math.min(0.6 * W, 40 * alt)), maxH = Math.round(7 * alt), X0 = Math.max(0, x - maxW), X1 = Math.min(W - 1, x + maxW), Y0 = Math.max(0, y - maxH), Y1 = Math.min(H - 1, y + maxH), bw = X1 - X0 + 1, V = new Uint8Array(bw * (Y1 - Y0 + 1)), i0 = (y * W + x) * 4, c0 = [d[i0], d[i0 + 1], d[i0 + 2]], igual = (u, v) => { const k = (v * W + u) * 4; return Math.abs(d[k] - c0[0]) + Math.abs(d[k + 1] - c0[1]) + Math.abs(d[k + 2] - c0[2]) <= tol; };
    let x0 = x, x1 = x, y0 = y, y1 = y, n = 0; const p = [x, y]; V[(y - Y0) * bw + x - X0] = 1;
    while (p.length) { const v = p.pop(), u = p.pop(); n++; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; if (x1 - x0 > maxW || y1 - y0 > maxH) return null; for (const [a, b] of [[u + 1, v], [u - 1, v], [u, v + 1], [u, v - 1]]) { if (a < X0 || b < Y0 || a > X1 || b > Y1) return null; const k = (b - Y0) * bw + a - X0; if (!V[k] && !(coberto && coberto[b * W + a]) && igual(a, b)) { V[k] = 1; p.push(a, b); } } }
    const w = x1 - x0 + 1, h = y1 - y0 + 1; if (h < 1.5 * alt || h > 6.5 * alt || w < 1.2 * h || n < 0.4 * w * h) return null;
    // cheio até as bordas, com cantos no máximo redondos
    let area = 0; const E = new Int32Array(h), D = new Int32Array(h); for (let v = 0; v < h; v++) { let a = -1, b = -1; for (let u = 0; u < w; u++) if (V[(v + y0 - Y0) * bw + u + x0 - X0]) { if (a < 0) a = u; b = u; } E[v] = a; D[v] = b; if (a >= 0) area += b - a + 1; } if (area < (coberto ? 0.8 : 0.86) * w * h) return null;
    // tinta: o que destoa dentro dela, sem contar a borda
    let a0 = 1e9, a1 = -1, b0 = 1e9, b1 = -1, t = 0; for (let v = 2; v < h - 2; v++) for (let u = E[v] + 3; u <= D[v] - 3; u++) { if (V[(v + y0 - Y0) * bw + u + x0 - X0]) continue; if (coberto && coberto[(v + y0) * W + u + x0]) continue; const k = ((v + y0) * W + u + x0) * 4; if (Math.abs(d[k] - c0[0]) + Math.abs(d[k + 1] - c0[1]) + Math.abs(d[k + 2] - c0[2]) < 90) continue; t++; if (u < a0) a0 = u; if (u > a1) a1 = u; if (v < b0) b0 = v; if (v > b1) b1 = v; }
    if (t < 12 || a1 - a0 < 0.6 * alt || b1 - b0 < 0.4 * alt || b1 - b0 > 2.6 * alt) return null; const esq = a0, dir = w - 1 - a1, centrado = Math.abs(esq - dir) < Math.max(0.8 * alt, 0.12 * w);
    return { x0, y0, x1: x1 + 1, y1: y1 + 1, tinta: cx4(x0 + a0, y0 + b0, x0 + a1 + 1, y0 + b1 + 1), centrado, cor: c0 };
  }
  function naPonta(img, [px, py], [dx, dy], { alt, alcance, coberto = null, foto = false, menos = null }) {   // menos: um botão já conhecido, para achar o vizinho
    const tenta = (x, y) => { for (const [u, v] of [[0, 0], [0, -0.45], [0.5, 0], [-0.5, 0], [0, 0.45], [0.9, -0.3], [-0.9, -0.3]]) { const q = [img, x + u * alt, y + v * alt], v3 = [recipiente(...q, { alt, coberto })]; if (!v3[0]) v3.push(recipiente(...q, { alt, coberto, tol: 9 })); if (foto && !v3.some((k) => k && k.centrado)) v3.push(recipiente(...q, { alt, coberto, tol: 50 })); const r = v3.find((k) => k && k.centrado) || v3.find(Boolean);   // de novo mais exigente: botão cinza-claro sobre cartão branco; na foto, também mais solto: o brilho muda a cor ao longo do botão
      if (r && !(menos && r.x0 < menos.x1 && r.x1 > menos.x0 && r.y0 < menos.y1 && r.y1 > menos.y0) && px + dx * alcance > r.x0 - alcance && x > r.x0 - 0.6 * alt && x < r.x1 + 0.6 * alt && y > r.y0 - 0.6 * alt && y < r.y1 + 0.6 * alt) return r; } return null; };
    const passo = Math.max(2, 0.4 * alt); for (let k = 0; k <= alcance; k += passo) { const r = tenta(px + dx * k, py + dy * k); if (r) return { ...r, distancia: Math.max(0, r.x0 - px, px - r.x1, r.y0 - py, py - r.y1) }; } return null;
  }
  /**
   * A ponta parou ENTRE dois lugares? Devolve os dois [a, b] para perguntar, [a] quando ela encosta claramente em um, ou null (segue a leitura normal).
   * Casos: fio curto entre dois textos (barra de ações), vão entre dois botões ou campos vizinhos, borda comum de botões colados, botão ao lado de uma ação só de texto.
   * O fio nunca é resposta: ele só separa.
   */
  function entreDois(img, [px, py], [dx, dy], { alt, textos, tabelas = [] }) {
    const W = img.width, H = img.height, d = img.data, s = Math.max(1, W / 1280), naTab = tabelas.find((t) => px > t.caixa.x0 && px < t.caixa.x1 && py > t.caixa.y0 && py < t.caixa.y1), lin = naTab && naTab.linhas.find((l) => py >= l.y0 && py < l.y1);
    const dif = (x, y, u, v) => { const a = (y * W + x) * 4, b = (v * W + u) * 4; return Math.abs(d[a] - d[b]) + Math.abs(d[a + 1] - d[b + 1]) + Math.abs(d[a + 2] - d[b + 2]); }, dist = (q) => Math.hypot(Math.max(0, q.x0 - px, px - q.x1), Math.max(0, q.y0 - py, py - q.y1));
    const lado = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0), dentro = (q, m = 0) => px > q.x0 - m && px < q.x1 + m && py > q.y0 - m && py < q.y1 + m;
    const rumoA = (q) => { const x = Math.min(q.x1, Math.max(q.x0, px)) - px, y = Math.min(q.y1, Math.max(q.y0, py)) - py; return x * dx + y * dy >= -0.3 * Math.hypot(x, y); };
    /** os dois; ou null quando a ponta está em um deles, ou encosta nele: aí vale a leitura do botão, que sabe se a seta entra nele ou sai dele */
    const toca = (a, b) => { const u = dist(a), v = dist(b), [q, m, n] = u <= v ? [a, u, v] : [b, v, u]; return m === 0 || (m <= 2.5 * s && n > 4 * m && n > 6 * s && rumoA(q)) ? q : null; }, escolher = (a, b) => (toca(a, b) ? null : [a, b]);
    const caixaDoTexto = (t) => { const r = recipiente(img, t.x0 - 0.3 * alt, (t.y0 + t.y1) / 2, { alt }); return r && r.tinta.x0 < t.x1 && r.tinta.x1 > t.x0 && r.x1 - r.x0 < 4 * (t.x1 - t.x0) + 4 * alt ? r : { x0: t.x0, y0: t.y0, x1: t.x1, y1: t.y1, texto: true }; };
    // 1. fio em pé, isolado, da altura de um botão, com texto dos dois lados
    const g = Math.max(3, Math.round(3 * s)), R = Math.round(28 * s), fio = (x, y) => x > g && x < W - g - 1 && y >= 0 && y < H && dif(x, y, x - g, y) > 20 && dif(x, y, x + g, y) > 20 && dif(x - g, y, x + g, y) < 18;
    let melhor = null; for (let x = Math.max(g + 1, Math.round(px - R)); x <= Math.min(W - g - 2, px + R); x++) for (let y0 = Math.max(0, Math.round(py - 1.4 * alt)); y0 <= Math.min(H - 1, py + 1.4 * alt); y0++) { if (!fio(x, y0)) continue; let a = y0, b = y0; while (fio(x, a - 1) && y0 - a < 4 * alt) a--; while (fio(x, b + 1) && b - y0 < 4 * alt) b++;
      const h = b - a + 1, c = Math.round(0.6 * alt); if (h >= 0.8 * alt && h <= 3.6 * alt && x > c && x < W - c - 1 && !textos.some((t) => t.x1 - t.x0 > alt && x >= t.x0 && x <= t.x1 && lado(a, b, t.y0, t.y1) > 0.5 * h)) {   // haste de letra não é fio
        let sujo = 0, n = 0; for (let y = a; y <= b; y += 2) for (let k = g; k <= c; k += 2) { n += 2; sujo += (dif(x - g, y, x - k, y) > 40) + (dif(x + g, y, x + k, y) > 40); } if (sujo < 0.04 * n && (!melhor || Math.abs(x - px) < Math.abs(melhor.x - px))) melhor = { x, a, b }; } y0 = b + 1; }
    if (melhor && lin && melhor.b - melhor.a > 0.7 * (lin.y1 - lin.y0)) melhor = null;                       // divisa de coluna da tabela, não barra de ações
    if (melhor) { const { x, a, b } = melhor, ts = textos.filter((t) => t.x1 - t.x0 > 0.45 * alt && meioY(t) > a - 0.8 * alt && meioY(t) < b + 0.8 * alt), e = ts.filter((t) => t.x1 <= x + s && x - t.x1 < 26 * alt).sort((p, q) => q.x1 - p.x1)[0], r = ts.filter((t) => t.x0 >= x - s && t.x0 - x < 26 * alt).sort((p, q) => p.x0 - q.x0)[0]; if (e && r) { const a = caixaDoTexto(e), b = caixaDoTexto(r), q = toca(a, b), daBorda = [a, b].some((k) => !k.texto && x > k.x0 - 4 * s && x < k.x1 + 4 * s); if (!daBorda) return q ? [q] : [a, b]; } }
    if (textos.some((t) => t.x1 - t.x0 > 0.45 * alt && dentro(t, s))) return null;                            // está em cima de um texto: é dele
    // fio deitado entre duas escolhas empilhadas. Dentro de tabela a divisa entre linhas já tem a pergunta dela
    if (!naTab) { const deita = (x, y) => y > g && y < H - g - 1 && x >= 0 && x < W && dif(x, y, x, y - g) > 16 && dif(x, y, x, y + g) > 16 && dif(x, y - g, x, y + g) < 18, x = Math.round(px); let fy = null; for (let y = Math.round(py - 0.7 * R); y <= py + 0.7 * R; y++) if (deita(x, y) && (fy === null || Math.abs(y - py) < Math.abs(fy - py))) fy = y;
      if (fy !== null) { let e = x, r = x; while (deita(e - 1, fy)) e--; while (deita(r + 1, fy)) r++; const perto = (cima) => textos.filter((t) => larg(t) > alt && meioX(t) > e && meioX(t) < r && (cima ? t.y1 <= fy && fy - t.y1 < 3 * alt : t.y0 >= fy && t.y0 - fy < 3 * alt)).sort((p, q) => Math.abs(meioY(p) - fy) - Math.abs(meioY(q) - fy) || Math.abs(meioX(p) - px) - Math.abs(meioX(q) - px))[0], c = perto(true), b = perto(false);
        if (r - e > 6 * alt && c && b) { const [m, n] = [Math.max(0, py - c.y1), Math.max(0, b.y0 - py)].sort((p, q) => p - q); if (m > 0.35 * n) return [caixaDoTexto(c), caixaDoTexto(b)]; } } }
    // faixa vazia entre cartões, que a divisão em linhas tomou por linha: a seta é do texto logo à frente
    if (lin && !textos.some((t) => meioY(t) > lin.y0 && meioY(t) < lin.y1 && meioX(t) > naTab.caixa.x0 && meioX(t) < naTab.caixa.x1)) for (let k = 1; k < 3.5 * alt; k += 2) { const x = px + dx * k, y = py + dy * k, t = textos.find((q) => larg(q) > alt && x > q.x0 - 0.4 * alt && x < q.x1 + 0.4 * alt && y > q.y0 && y < q.y1); if (t) return [caixaDoTexto(t)]; }
    // 2. dois botões ou campos vizinhos, com a ponta no vão ou na borda comum. Célula de tabela não conta: tem a pergunta dela
    const parecida = (q, r, e) => { const k = (c) => (e ? [c.y0, c.y1] : [c.x0, c.x1]), [a, b] = k(q), [m, n] = k(r); return lado(a, b, m, n) > 0.6 * Math.min(b - a, n - m) && Math.min(b - a, n - m) > (e ? 0.7 : 0.5) * Math.max(b - a, n - m); };
    const celula = (q) => !!lin && q.y1 - q.y0 > 0.85 * (lin.y1 - lin.y0), max = 3 * alt, caixaEm = (x, y) => recipiente(img, x, y, { alt }) || recipiente(img, x, y, { alt, tol: 9 });
    const cabe = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1, procura = (u, v, alcance) => {               // anda no vão até a cor mudar (borda ou fundo do vizinho) e só aí procura a caixa
      const x0 = Math.round(px), y0 = Math.round(py); for (let k = 1; k <= alcance; k++) { const x = x0 + u * k, y = y0 + v * k; if (!cabe(x, y)) return null; if (dif(x0, y0, x, y) <= 9) continue;
        for (const m of [2 * s, 5 * s, 0.5 * alt]) { const q = cabe(x + u * m, y + v * m) && caixaEm(x + u * m, y + v * m); if (q && !celula(q)) return q; } return null; } return null; };
    if (!cabe(px, py)) return null; const eu = caixaEm(px, py), beira = 4 * s;
    if (eu && !celula(eu)) { for (const [u, v, k, em] of [[1, 0, eu.x1 - px, true], [-1, 0, px - eu.x0, true], [0, 1, eu.y1 - py, false], [0, -1, py - eu.y0, false]]) { if (k > beira) continue; const q = recipiente(img, px + u * (k + beira + 0.3 * alt), py + v * (k + beira + 0.3 * alt), { alt }); if (q && !celula(q) && parecida(eu, q, em) && (em ? Math.max(q.x0 - eu.x1, eu.x0 - q.x1) : Math.max(q.y0 - eu.y1, eu.y0 - q.y1)) <= beira) return u + v > 0 ? [eu, q] : [q, eu]; } return null; }
    const e = procura(-1, 0, max), r = procura(1, 0, max); if (e && r && e.x1 <= px + 2 * s && r.x0 >= px - 2 * s && r.x0 - e.x1 <= max && parecida(e, r, true)) return escolher(e, r);
    const um = e && e.x1 <= px + 2 * s ? e : r && r.x0 >= px - 2 * s ? r : null;                                  // 3. botão de um lado, ação só de texto do outro
    if (um) { const t = textos.filter((k) => k.x1 - k.x0 > alt && lado(k.y0, k.y1, um.tinta.y0, um.tinta.y1) > 0.6 * (k.y1 - k.y0) && (um === e ? k.x0 >= px - s && k.x0 - e.x1 < 7 * alt : k.x1 <= px + s && r.x0 - k.x1 < 7 * alt)).sort((a, b) => dist(a) - dist(b))[0]; if (t) { const q = caixaDoTexto(t); return um === e ? escolher(e, q) : escolher(q, r); } }
    const c = procura(0, -1, max), b = procura(0, 1, max); if (c && b && c.y1 <= py + 2 * s && b.y0 >= py - 2 * s && b.y0 - c.y1 <= max + alt && parecida(c, b, false)) return escolher(c, b);
    return null;
  }
  const api = { separar, recipiente, naPonta, entreDois, pecas, fileiras };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else raiz.TelaOuMarcaD6 = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
