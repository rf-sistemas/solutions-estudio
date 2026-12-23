/* D6 · SOL20-BOTAO-01 — leitura precisa das marcações visuais. Regras puras (sem tela, sem rede, sem modelo de IA).
 *
 *   estrutura(img)       acha na imagem, pelos pixels, as tabelas (linhas e colunas) e os blocos (botões, campos, textos)
 *   lerPrint(img)        acha as marcações já desenhadas dentro do print (seta, círculo, retângulo, destacador, escrita)
 *   ler({...})           diz, para cada marcação, as coordenadas, a ponta, o alvo e o texto ligado a ela, e lista os CONFLITOS
 *   paraTexto(leitura)   a leitura em texto simples, para seguir junto da imagem marcada
 *
 * REGRA: na dúvida, pergunta. Nenhum conflito é resolvido por palpite; leitura.pronto só é true sem conflito em aberto.
 * O que está escrito na tela NÃO é lido (não há OCR): a linha da tabela sai pelo número e pelo recorte, nunca por um nome suposto.
 * img = { data (RGBA), width, height }. Coordenadas sempre em pixels da imagem ORIGINAL, origem no canto superior esquerdo.
 */
(function (raiz) {
  "use strict";
  const FORMATO = "sol.leitura-marcacoes/1";
  const LIM = Object.freeze({
    TOL_FRACAO: 0.2, TOL_MIN: 3, TOL_MAX: 14,   // faixa de dúvida em volta da divisa entre duas linhas (fração da altura da linha)
    ALCANCE: 70,                                 // até onde a seta "alcança" um alvo que a ponta não tocou (px, em tela de 1280)
    FAIXA_SIM: 0.75, FAIXA_NAO: 0.25,            // quanto do miolo da linha a marca cobre: acima = sim, abaixo = não, no meio = dúvida
    TEXTO_PERTO: 170, TEXTO_EMPATE: 16,          // distância máxima do texto à marca e diferença mínima para não perguntar
  });
  const escala = (w) => Math.max(1, w / 1280);
  const med = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; };
  const arr1 = (n) => Math.round(n * 10) / 10;
  const cx4 = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
  const dentro = (c, x, y) => x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1;
  const area = (c) => Math.max(0, c.x1 - c.x0) * Math.max(0, c.y1 - c.y0);
  const inter = (a, b) => cx4(Math.max(a.x0, b.x0), Math.max(a.y0, b.y0), Math.min(a.x1, b.x1), Math.min(a.y1, b.y1));
  const areaInter = (a, b) => { const i = inter(a, b); return i.x1 > i.x0 && i.y1 > i.y0 ? area(i) : 0; };
  const distCaixa = (c, x, y) => Math.hypot(Math.max(c.x0 - x, 0, x - c.x1), Math.max(c.y0 - y, 0, y - c.y1));
  const distCaixas = (a, b) => Math.hypot(Math.max(a.x0 - b.x1, b.x0 - a.x1, 0), Math.max(a.y0 - b.y1, b.y0 - a.y1, 0));
  function distSeg(px, py, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l2)) : 0;
    return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
  }

  // ---------------------------------------------------------------- estrutura da tela
  function luz(img) {
    const n = img.width * img.height, d = img.data, L = new Uint8Array(n);
    for (let i = 0, j = 0; i < n; i++, j += 4) L[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
    return L;
  }
  // a marcação pode tapar a ponta de uma divisa (seta quase deitada em cima dela): am/bm dizem até onde a divisa PODE ir por baixo da marca
  const mesmaFaixa = (k, l, tol) => { const lado = (r1, m1, r2, m2, s) => Math.abs(r1 - r2) <= tol || (s * (r2 - r1) > 0 && s * (r2 - m1) <= tol) || (s * (r1 - r2) > 0 && s * (r1 - m2) <= tol); return lado(k.a, k.am, l.a, l.am, -1) && lado(k.b, k.bm, l.b, l.bm, 1); };
  const juntarFaixa = (k, l) => { k.a = Math.min(k.a, l.a); k.b = Math.max(k.b, l.b); k.am = Math.min(k.am, l.am); k.bm = Math.max(k.bm, l.bm); };
  /** divisas retas: trechos longos em que a cor muda sempre para o mesmo lado. eixo "h" = linhas horizontais; "v" = verticais. */
  function divisas(L, W, H, eixo, minimo, area_, ign) {
    const h = eixo === "h", A = area_ || cx4(0, 0, W, H), out = [];
    const p0 = Math.floor(h ? A.y0 : A.x0) + 1, p1 = Math.ceil(h ? A.y1 : A.x1), q0 = Math.floor(h ? A.x0 : A.y0), q1 = Math.ceil(h ? A.x1 : A.y1);
    const passo = h ? 1 : W, atras = h ? W : 1;
    for (let p = Math.max(1, p0); p < Math.min(p1, h ? H : W); p++) {
      let ini = -1, fim = -1, sinal = 0, falha = 0, tapa = -1, am = 0, bm = 0, i = h ? p * W + q0 : q0 * W + p;
      const fechar = () => { if (ini >= 0 && fim - ini + 1 >= minimo) out.push({ p, a: ini, b: fim + 1, am, bm: Math.max(bm, fim + 1) }); ini = -1; sinal = 0; falha = 0; };
      for (let q = q0; q < q1; q++, i += passo) {
        if (ign && (ign[i] || ign[i - atras])) { if (tapa < 0) tapa = q; if (sinal) bm = q + 1; continue; }          // coberto por uma marcação: não quebra a divisa
        const d = L[i] - L[i - atras], s = d >= 3 ? 1 : d <= -3 ? -1 : 0;
        if (s && s === sinal) { fim = q; falha = 0; }
        else if (sinal && ++falha <= 3) { /* pequena falha */ }
        else { if (sinal) fechar(); if (s) { ini = fim = q; sinal = s; falha = 0; am = tapa >= 0 ? tapa : q; bm = q + 1; } }
        tapa = -1;
      }
      fechar();
    }
    // a mesma divisa aparece como 2 mudanças (entra e sai da linha fina): junta
    const juntas = [];
    for (const t of out) {
      const j = juntas.find((k) => t.p - k.p1 <= 3 && mesmaFaixa(k, t, 20));
      if (j) { j.p1 = t.p; juntarFaixa(j, t); } else juntas.push({ ...t, p0: t.p, p1: t.p });
    }
    return juntas.map((j) => ({ ...j, p: (j.p0 + j.p1) / 2 }));
  }
  function tinta(L, W, H, ign) {
    const T = new Uint8Array(W * H);
    for (let y = 1; y < H; y++) for (let x = 1, i = y * W + 1; x < W; x++, i++) {
      if (ign && ign[i] === 1) continue;                              // 1 = tapado pela marca; 2 = debaixo do destacador, onde o texto continua visível
      if (Math.abs(L[i] - L[i - 1]) > 18 && !(ign && ign[i - 1] === 1)) T[i] = 1;
      else if (Math.abs(L[i] - L[i - W]) > 18 && !(ign && ign[i - W] === 1)) T[i] = 1;
    }
    return T;
  }
  /** trechos com tinta ao longo de x numa faixa de y, separados por vãos de pelo menos `vao` px */
  function trechosX(T, W, x0, x1, faixas, vao) {
    const col = new Uint8Array(x1 - x0);
    for (const [a, b] of faixas) for (let y = Math.max(0, Math.ceil(a)); y < b; y++) for (let x = x0, i = y * W + x0; x < x1; x++, i++) if (T[i]) col[x - x0] = 1;
    const tr = []; let ini = -1, ult = -1;
    for (let k = 0; k < col.length; k++) if (col[k]) { if (ini < 0) ini = k; else if (k - ult > vao) { tr.push([x0 + ini, x0 + ult + 1]); ini = k; } ult = k; }
    if (ini >= 0) tr.push([x0 + ini, x0 + ult + 1]);
    return tr;
  }
  function fundo(L, W, c) { // luminância mais comum
    const h = new Uint32Array(256); let m = 0;
    for (let y = Math.ceil(c.y0) + 2; y < c.y1 - 2; y++) for (let x = Math.ceil(c.x0) + 2; x < c.x1 - 2; x += 2) h[L[y * W + x]]++;
    for (let i = 1; i < 256; i++) if (h[i] > h[m]) m = i;
    return m;
  }
  /** o 2º parâmetro é o que lerPrint devolveu: onde há marca (para não confundir com a tela) e os botões de cor cheia */
  function estrutura(img, { ignorar, solidos = [] } = {}) {
    const W = img.width, H = img.height, s = escala(W), L = luz(img), T = tinta(L, W, H, ignorar), vao = 14 * s;
    const hs = divisas(L, W, H, "h", Math.max(100, W * 0.12), null, ignorar).sort((a, b) => a.p - b.p);
    const grupos = [];
    for (const l of hs) {
      const g = grupos.filter((k) => mesmaFaixa(k, l, 18 * s) && l.p - k.ys.at(-1) <= 140 * s).at(-1);
      if (!g) grupos.push({ ...l, ys: [l.p] });
      else if (l.p - g.ys.at(-1) >= 13) { g.ys.push(l.p); juntarFaixa(g, l); }
    }
    let blocos = acharBlocos(T, W, H, s, ignorar, solidos); const porTexto = tabelaSemDivisas(blocos, s);
    const tabelas = [];
    const temLinha = (g, y0, y1) => y0 >= 0 && y1 <= H && trechosX(T, W, g.a, g.b, [[y0 + 3, y1 - 3]], vao).length >= 2;
    // linha de fora da 1ª ou da última divisa: só conta se o texto cair nas MESMAS colunas (título ou botões perto da tabela não são linha)
    const mesmaColuna = (g, y0, y1, r0, r1) => {
      if (y0 < 0 || y1 > H || trechosX(T, W, g.a, g.b, [[y0 - 1, y0 + 2]], vao).length) return false;
      const a = trechosX(T, W, g.a, g.b, [[y0 + 3, y1 - 3]], vao), b = trechosX(T, W, g.a, g.b, [[r0 + 3, r1 - 3]], vao); if (a.length < 2 || b.length < 2) return false;
      return b.filter((q) => a.some((p) => Math.abs(p[0] - q[0]) <= 8 * s || Math.abs(p[1] - q[1]) <= 8 * s || Math.abs(p[0] + p[1] - q[0] - q[1]) <= 12 * s)).length >= Math.max(2, 0.7 * b.length) && a.length <= b.length + 1;
    };
    for (const g of grupos) {
      if (g.ys.length < 3) continue;
      const m = med(g.ys.slice(1).map((y, i) => y - g.ys[i])), partes = [[g.ys[0]]];
      for (let i = 1; i < g.ys.length; i++) if (g.ys[i] - g.ys[i - 1] > 2.2 * m) partes.push([g.ys[i]]); else partes.at(-1).push(g.ys[i]);
      for (const ys of partes) {
        if (ys.length < 3) continue;
        if (mesmaColuna(g, ys[0] - m, ys[0], ys[0], ys[1])) ys.unshift(ys[0] - m);                 // 1ª ou última linha sem divisa do lado de fora
        if (mesmaColuna(g, ys.at(-1) + 1, ys.at(-1) + m, ys.at(-2), ys.at(-1))) ys.push(ys.at(-1) + m);
        for (let i = 1; i < ys.length; i++) {                                       // linha com o dobro da altura e texto nas duas metades: faltou uma divisa
          const [p, q] = [ys[i - 1], ys[i]], c = (p + q) / 2; if (q - p > 1.7 * m && temLinha(g, p, c) && temLinha(g, c, q) && !trechosX(T, W, g.a, g.b, [[c - 3, c + 3]], vao).length) ys.splice(i--, 0, c);
        }
        const cheias = ys.slice(1).filter((y, i) => temLinha(g, ys[i], y)).length;
        if (ys.length < 4 || cheias < 3 || cheias < (ys.length - 1) * 0.6) continue;   // cartões empilhados não são tabela
        tabelas.push({ a: g.a, b: g.b, ys, origem: "divisas" });
      }
    }
    // prova pelo texto: se as filas de texto alinhadas não casam uma a uma com as linhas achadas pelas divisas, valem as filas (e a divisa real mais próxima)
    for (const q of porTexto) {
      const c = cx4(q.a, q.ys[0], q.b, q.ys.at(-1)), i = tabelas.findIndex((t) => areaInter(cx4(t.a, t.ys[0], t.b, t.ys.at(-1)), c) > 0.4 * Math.min(area(c), area(cx4(t.a, t.ys[0], t.b, t.ys.at(-1)))));
      if (i >= 0) { const t = tabelas[i], ok = q.my.every((y) => { const k = t.ys.findIndex((v) => v > y); return k > 0 && q.my.filter((o) => o > t.ys[k - 1] && o < t.ys[k]).length === 1; }) && q.my.length <= t.ys.length - 1; if (ok) continue; tabelas.splice(i, 1); }
      const p = med(q.my.slice(1).map((y, k) => y - q.my[k])), ls = hs.filter((l) => l.am <= q.a + 24 * s && l.bm >= q.b - 24 * s);
      q.ys = q.ys.map((y) => { const l = ls.filter((k) => Math.abs(k.p - y) < p * 0.3).sort((a, b) => Math.abs(a.p - y) - Math.abs(b.p - y))[0]; return l ? l.p : y; });
      if (ls.length) { q.a = Math.min(q.a, ...ls.map((l) => l.a)); q.b = Math.max(q.b, ...ls.map((l) => l.b)); }
      // cabeçalho com fundo próprio logo acima, com títulos que não alinham com as colunas (centralizados)
      const topo = ls.find((l) => Math.abs(l.p - (q.ys[0] - p)) < p * 0.35); if (topo && trechosX(T, W, Math.round(q.a), Math.round(q.b), [[topo.p + 3, q.ys[0] - 3]], vao).length >= 2) {
        const f0 = fundo(L, W, cx4(q.a, topo.p, q.b, q.ys[0])), f = q.ys.slice(1).map((y, k) => fundo(L, W, cx4(q.a, q.ys[k], q.b, y))); if (f.filter((v) => Math.abs(v - f0) > 4).length >= 0.75 * f.length) q.ys.unshift(topo.p); }
      tabelas.push(q);
    }
    const naTab = (c) => tabelas.some((t) => dentro(cx4(t.a - 4, t.ys[0] - 4, t.b + 4, t.ys.at(-1) + 4), (c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2));
    blocos = blocos.filter((c) => !naTab(c));
    const prontas = tabelas.sort((p, q) => p.ys[0] - q.ys[0] || p.a - q.a).map((t, k) => montarTabela(t, k + 1, L, T, W, H, vao, ignorar));
    return { formato: "sol.estrutura-tela/1", largura: W, altura: H, tabelas: prontas, blocos: blocos.map((c, i) => ({ id: "B" + (i + 1), ...c })) };
  }
  function montarTabela(t, n, L, T, W, H, vao, ign) {
    const f = t.ys.slice(1).map((y, i) => fundo(L, W, cx4(t.a, t.ys[i], t.b, y)));
    const cab = f.length >= 3 && f.slice(1).filter((v) => Math.abs(v - f[0]) > 4).length >= 0.75 * (f.length - 1);   // fundo próprio; numa zebrada, metade das linhas repete o da 1ª
    const linhas = t.ys.slice(1).map((y, i) => ({ n: cab ? i : i + 1, cabecalho: cab && i === 0, y0: arr1(t.ys[i]), y1: arr1(y) }));
    const y0 = t.ys[0], y1 = t.ys.at(-1);
    const vs = divisas(L, W, H, "v", (y1 - y0) * 0.6, cx4(Math.max(0, t.a - 3), y0, Math.min(W, t.b + 3), y1), ign).map((v) => v.p).filter((x) => x - t.a > 12 && t.b - x > 12);
    let cortes = vs.filter((x, i) => !i || x - vs[i - 1] > 12);
    if (!cortes.length) { const tr = trechosX(T, W, t.a + 3, t.b - 3, linhas.map((l) => [l.y0 + 4, l.y1 - 4]), vao); cortes = tr.slice(1).map((k, i) => (tr[i][1] + k[0]) / 2); }
    const xs = [t.a, ...cortes, t.b];
    return { id: "T" + n, caixa: cx4(t.a, arr1(y0), t.b, arr1(y1)), cabecalho: cab, origem: t.origem, linhas, colunas: xs.slice(1).map((x, i) => ({ n: i + 1, x0: arr1(xs[i]), x1: arr1(x) })) };
  }
  function acharBlocos(T, W, H, s, ign, solidos) {
    const k = Math.round(4 * s), gw = Math.ceil(W / k), gh = Math.ceil(H / k), G = new Uint8Array(gw * gh), D = new Uint8Array(gw * gh);
    for (let y = 0; y < H; y++) for (let x = 0, i = y * W, g = Math.floor(y / k) * gw; x < W; x++, i++) if (T[i]) G[g + Math.floor(x / k)] = 1;
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (G[y * gw + x]) for (let u = Math.max(0, x - 1); u <= Math.min(gw - 1, x + 1); u++) D[y * gw + u] = 1;
    const out = [];
    for (const c of componentes(D, gw, gh)) {
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, cheias = 0;
      for (const i of c.px) if (G[i]) { const x = i % gw, y = (i / gw) | 0; cheias++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const b = cx4(x0 * k, y0 * k, Math.min(W, (x1 + 1) * k), Math.min(H, (y1 + 1) * k)), larg = b.x1 - b.x0, alt = b.y1 - b.y0;
      if (larg < 10 || alt < 6 || larg * alt < 120) continue;
      if (alt > 90 * s && cheias / ((x1 - x0 + 1) * (y1 - y0 + 1)) < 0.3) continue;      // moldura de painel, não é alvo
      if (larg > W * 0.6 && alt < 14 * s) continue;                                        // divisória da página
      if (area(b) > W * H * 0.35) continue;
      out.push(b);
    }
    out.push(...solidos);
    // um elemento cortado pelo traço da marca continua sendo um só
    if (ign) for (let i = 0; i < out.length; i++) for (let j = out.length - 1; j > i; j--) {
      const a = out[i], b = out[j], lx = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), vy = Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1); if (vy < 0 || vy > 10 * s || lx < 0.8 * Math.min(a.x1 - a.x0, b.x1 - b.x0)) continue;
      const y = Math.round((Math.max(a.y0, b.y0) + Math.min(a.y1, b.y1)) / 2), x0 = Math.max(a.x0, b.x0); let tap = 0; for (let x = x0; x < x0 + lx; x++) if (ign[y * W + x] === 1) tap++;
      if (tap >= 0.4 * lx) { out[i] = cx4(Math.min(a.x0, b.x0), Math.min(a.y0, b.y0), Math.max(a.x1, b.x1), Math.max(a.y1, b.y1)); out.splice(j, 1); j = out.length; }
    }
    // o mesmo botão achado pelo contorno e pela cor conta uma vez só
    for (let i = 0; i < out.length; i++) for (let j = out.length - 1; j > i; j--) { const q = areaInter(out[i], out[j]); if (q > 0.7 * (area(out[i]) + area(out[j]) - q)) out.splice(j, 1); }
    // o texto de dentro de um botão ou campo é o próprio botão
    return out.filter((b) => !out.some((a) => a !== b && area(a) > area(b) && a.y1 - a.y0 <= 80 * s && areaInter(a, b) >= area(b) * 0.98));
  }
  function tabelaSemDivisas(blocos, s) {
    const filas = [];
    for (const b of [...blocos].filter((c) => c.y1 - c.y0 <= 60 * s).sort((p, q) => (p.y0 + p.y1) - (q.y0 + q.y1))) {
      const my = (b.y0 + b.y1) / 2, f = filas.find((k) => Math.abs(k.my - my) <= 7 * s);
      if (f) { f.bs.push(b); } else filas.push({ my, bs: [b] });
    }
    const ok = filas.filter((f) => f.bs.length >= 3).map((f) => ({ my: f.my, x0: Math.min(...f.bs.map((b) => b.x0)), x1: Math.max(...f.bs.map((b) => b.x1)), y0: Math.min(...f.bs.map((b) => b.y0)), y1: Math.max(...f.bs.map((b) => b.y1)) }));
    const seqs = [];
    for (const f of ok) {
      const q = seqs.find((k) => { const u = k.at(-1), d = f.my - u.my, d0 = k.length > 1 ? k[1].my - k[0].my : d; return Math.abs(u.x0 - f.x0) <= 8 * s && d >= 16 && d <= 90 * s && Math.abs(d - d0) <= d0 * 0.3; });
      if (q) q.push(f); else seqs.push([f]);
    }
    return seqs.filter((q) => q.length >= 3).map((q) => {
      const p = med(q.slice(1).map((f, i) => f.my - q[i].my));
      return { a: Math.min(...q.map((f) => f.x0)) - 8, b: Math.max(...q.map((f) => f.x1)) + 8, my: q.map((f) => f.my), ys: [q[0].my - p / 2, ...q.slice(1).map((f, i) => (f.my + q[i].my) / 2), q.at(-1).my + p / 2], origem: "alinhamento" };
    });
  }
  function componentes(M, W, H) {
    const V = new Uint8Array(M.length), out = [], pilha = [];
    for (let i = 0; i < M.length; i++) {
      if (!M[i] || V[i]) continue;
      const px = []; V[i] = 1; pilha.push(i);
      while (pilha.length) {
        const j = pilha.pop(); px.push(j); const x = j % W, y = (j / W) | 0;
        for (let v = Math.max(0, y - 1); v <= Math.min(H - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(W - 1, x + 1); u++) { const k = v * W + u; if (M[k] && !V[k]) { V[k] = 1; pilha.push(k); } }
      }
      out.push({ px });
    }
    return out;
  }

  // ---------------------------------------------------------------- forma de um traço (à mão ou já desenhado no print)
  /** pts = [[x, y]…]; w = espessura do traço. Devolve {tipo, caixa, ponta?, cauda?, extremos?, confianca} */
  function classificar(pts, w) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, sx = 0, sy = 0;
    for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; sx += x; sy += y; }
    const caixa = cx4(x0, y0, x1, y1), bw = x1 - x0, bh = y1 - y0, n = pts.length;
    // anel: círculo ou retângulo fechado (aceita uma falha pequena)
    if (Math.min(bw, bh) >= Math.max(14, 3 * w)) {
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, rx = (bw - w) / 2, ry = (bh - w) / 2, bins = new Uint8Array(36); let eE = 0, eR = 0, miolo = 0;
      for (const [x, y] of pts) {
        const u = (x - mx) / rx, v = (y - my) / ry, m = Math.max(Math.abs(u), Math.abs(v));
        bins[Math.min(35, Math.floor((Math.atan2(v, u) + Math.PI) / (2 * Math.PI) * 36))] = 1;
        eE += Math.abs(Math.hypot(u, v) - 1); eR += Math.abs(m - 1); if (m < 0.55) miolo++;
      }
      const cob = bins.reduce((a, b) => a + b, 0) / 36; eE /= n; eR /= n;
      if (cob >= 0.86 && miolo / n < 0.05 && Math.min(eE, eR) < 0.17) return { tipo: eR < eE * 0.8 ? "retangulo" : "circulo", caixa, confianca: Math.abs(eE - eR) > 0.04 ? "alta" : "media" };
      if (cob >= 0.7 && miolo / n < 0.04 && Math.min(eE, eR) < 0.13) return { tipo: eR < eE * 0.7 ? "retangulo" : "circulo", caixa, confianca: "media", aberto: true };   // volta à mão que não fechou
      if (cob >= 0.95 && miolo / n < 0.12 && eE < 0.24) return { tipo: "circulo", caixa, confianca: "media" };                                                              // volta e meia, com as pontas para dentro
    }
    // reta (seta, sublinhado ou linha): eixo principal e largura ao longo dele
    const gx = sx / n, gy = sy / n; let a = 0, b = 0, c = 0;
    for (const [x, y] of pts) { a += (x - gx) ** 2; b += (x - gx) * (y - gy); c += (y - gy) ** 2; }
    const ang = 0.5 * Math.atan2(2 * b, a - c), ux = Math.cos(ang), uy = Math.sin(ang);
    let t0 = 1e9, t1 = -1e9; const tu = pts.map(([x, y]) => { const t = (x - gx) * ux + (y - gy) * uy; if (t < t0) t0 = t; if (t > t1) t1 = t; return [t, -(x - gx) * uy + (y - gy) * ux]; });
    { let v0 = 1e9, v1 = -1e9; for (const [, u] of tu) { if (u < v0) v0 = u; if (u > v1) v1 = u; }     // volta deitada (elipse inclinada), também quando não fechou
      const rt = (t1 - t0 - w) / 2, rv = (v1 - v0 - w) / 2; if (v1 - v0 >= Math.max(14, 3 * w) && !setaCurva(pts, w, caixa)) { const bins = new Uint8Array(36); let e = 0, miolo = 0; for (const [q, u] of tu) { const p = (q - (t0 + t1) / 2) / rt, v = (u - (v0 + v1) / 2) / rv, r = Math.hypot(p, v); bins[Math.min(35, Math.floor((Math.atan2(v, p) + Math.PI) / (2 * Math.PI) * 36))] = 1; e += Math.abs(r - 1); if (r < 0.55) miolo++; } if (bins.reduce((a, b) => a + b, 0) >= 26 && miolo / n < 0.04 && e / n < 0.16) return { tipo: "circulo", caixa, confianca: "media", inclinado: true }; } }
    const C = t1 - t0, N = 24, mi = new Array(N).fill(1e9), ma = new Array(N).fill(-1e9);
    if (C < 18) return { tipo: "livre", caixa, confianca: "baixa" };
    for (const [t, u] of tu) { const k = Math.min(N - 1, Math.floor((t - t0) / C * N)); if (u < mi[k]) mi[k] = u; if (u > ma[k]) ma[k] = u; }
    const lg = mi.map((m, k) => (ma[k] >= m ? ma[k] - m : 0)), corpo = med(lg), meio = mi.map((m, k) => (ma[k] >= m ? (ma[k] + m) / 2 : null)).slice(6, 18).filter((v) => v != null);
    const curva = Math.max(...meio, 0) - Math.min(...meio, 0);
    if (corpo > Math.max(2.4 * w, 0.14 * C) || curva > Math.max(2 * w, 0.16 * C)) return setaCurva(pts, w, caixa) || { tipo: "livre", caixa, confianca: "baixa" };
    const ka = Math.max(...lg.slice(0, 11)), kb = Math.max(...lg.slice(13)), base = Math.max(corpo, w), maior = Math.max(ka, kb), menor = Math.min(ka, kb);
    const extremo = (lado) => { const alvo = lado > 0 ? t1 : t0, q = pts.filter((_, i) => Math.abs(tu[i][0] - alvo) <= 1.2); return [q.reduce((r, p) => r + p[0], 0) / q.length, q.reduce((r, p) => r + p[1], 0) / q.length]; };
    if (maior >= Math.max(1.8 * base, base + 5) && maior >= menor * 1.35) {
      const lado = kb > ka ? 1 : -1; return { tipo: "seta", caixa, ponta: bico(pts, tu, lado, lado > 0 ? t1 : t0, extremo(lado), [ux * lado, uy * lado], maior), cauda: extremo(-lado), confianca: "alta" };
    }
    if (maior >= Math.max(1.8 * base, base + 5)) return { tipo: "linha", caixa, extremos: [extremo(-1), extremo(1)], confianca: "baixa" };   // duas pontas parecidas
    return { tipo: Math.abs(uy) < 0.21 ? "sublinhado" : "linha", caixa, extremos: [extremo(-1), extremo(1)], confianca: "media" };
  }

  /** o bico da seta é fino demais para ter cor cheia e some na borda suavizada: a largura dos últimos pixels diz onde ele termina de verdade */
  function bico(pts, tu, lado, fim, p, dir, cabeca) {
    const D = Math.min(16, Math.max(5, cabeca * 0.6)), q = new Float32Array(Math.ceil(D) + 1); for (const [t] of tu) { const d = (fim - t) * lado; if (d >= 0 && d < q.length) q[Math.floor(d)]++; } const passo = med([...q].filter((v) => v > 0)) ? pts.passo || 1 : 1;
    let n = 0, sx = 0, sy = 0, xx = 0, xy = 0; for (let d = 1; d < D; d++) { const l = q[d] * passo; if (!l) continue; n++; sx += d + 0.5; sy += l; xx += (d + 0.5) ** 2; xy += (d + 0.5) * l; } if (n < 4) return p; const m = (n * xy - sx * sy) / (n * xx - sx * sx), b = (sy - m * sx) / n; if (m < 0.35 || m > 2.4 || b < 0) return p;
    const k = Math.min(4, b / m); return [p[0] + dir[0] * k, p[1] + dir[1] * k];
  }
  /** seta curva feita à mão: segue o traço de uma ponta à outra; a cabeça é o lado com mais tinta */
  function setaCurva(pts, w, caixa) {
    const q = Math.max(2, Math.round(w / 2)), M = new Map(); for (const [x, y] of pts) { const k = Math.floor(x / q) + "," + Math.floor(y / q), c = M.get(k); if (c) { c.x += x; c.y += y; c.n++; } else M.set(k, { x, y, n: 1, i: Math.floor(x / q), j: Math.floor(y / q) }); } const C = [...M.values()]; if (C.length < 12) return null; C.forEach((c) => { c.x /= c.n; c.y /= c.n; });
    const longe = (de) => { for (const c of C) c.d = -1; de.d = 0; const f = [de]; let u = de; for (let h = 0; h < f.length; h++) { const c = f[h]; u = c; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const k = M.get((c.i + a) + "," + (c.j + b)); if (k && k.d < 0) { k.d = c.d + 1; k.pai = c; f.push(k); } } } return { u, vistos: f.length }; };
    const A = longe(C[0]).u, r = longe(A), B = r.u, comp = B.d * q; if (r.vistos < 0.85 * C.length || comp < 40 || Math.hypot(A.x - B.x, A.y - B.y) < 0.45 * comp) return null; const R = Math.min(30, Math.max(12, 4.5 * w)), tinta = (p) => C.reduce((t, c) => t + (Math.hypot(c.x - p.x, c.y - p.y) < R ? c.n : 0), 0), a = tinta(A), b = tinta(B); if (Math.max(a, b) < 1.4 * Math.min(a, b)) return null;
    const p = b > a ? B : A, o = b > a ? A : B; longe(o); const cam = []; for (let c = p; c; c = c === o ? null : c.pai) cam.push(c); const i0 = cam.find((c) => Math.hypot(c.x - p.x, c.y - p.y) > R * 1.1) || o, i1 = cam.find((c) => Math.hypot(c.x - p.x, c.y - p.y) > R * 2.4) || o, L = Math.hypot(i0.x - i1.x, i0.y - i1.y) || 1, ux = (i0.x - i1.x) / L, uy = (i0.y - i1.y) / L;
    // resto fora do caminho e longe da cabeça: não é seta, é rabisco
    const fora = C.filter((c) => !cam.some((k) => Math.abs(k.x - c.x) + Math.abs(k.y - c.y) < 2.5 * w + q) && Math.hypot(c.x - p.x, c.y - p.y) > 1.6 * R).length; if (fora > 0.12 * C.length) return null;
    let m = -1e9; const perto = pts.filter(([x, y]) => Math.hypot(x - p.x, y - p.y) < R * 1.5); for (const [x, y] of perto) m = Math.max(m, x * ux + y * uy); const f = perto.filter(([x, y]) => x * ux + y * uy > m - 1.5), ponta = [f.reduce((t, k) => t + k[0], 0) / f.length, f.reduce((t, k) => t + k[1], 0) / f.length];
    return { tipo: "seta", caixa, ponta, cauda: [o.x, o.y], rumo: [ux, uy], curva: true, confianca: "media" };
  }

  // ---------------------------------------------------------------- marcações já desenhadas dentro do print
  function classeCor(r, g, b, foto) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; const esc = d >= 30 && d < 90 && g >= b + 24 && r >= b && mx < 175;   // destacador por cima de tela escura
    if (d < 45 && !esc) return 0;
    const L = (r * 77 + g * 150 + b * 29) >> 8, forte = d >= (foto ? 78 : 105); if (!forte && L < 160 && !(esc && L >= 55)) return 0;
    let h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60;
    const m = h < 20 || h >= 340 ? 1 : h < 72 ? 2 : h < 170 ? 3 : h < 260 ? 4 : 5;
    return forte ? m : m + 5;                                       // 1–5 traço forte; 6–10 cor clara (destacador transparente)
  }
  /** seta pequena ou de cor desbotada (imagem comprimida ao ser enviada): fraca demais para ser lida sozinha, mas não pode sumir. Vai para as possíveis, com aviso */
  function apagadas(img, s, tem, botoes) {
    const W = img.width, H = img.height, d = img.data, M = new Uint8Array(W * H), o = []; for (let i = 0, j = 0; i < M.length; i++, j += 4) if (Math.max(d[j], d[j + 1], d[j + 2]) - Math.min(d[j], d[j + 1], d[j + 2]) >= 45) M[i] = 1;
    for (const b of botoes) for (let y = Math.max(0, b.y0 - 2); y < Math.min(H, b.y1 + 2); y++) M.fill(0, y * W + Math.max(0, b.x0 - 2), y * W + Math.min(W, b.x1 + 2));   // botão cheio em que a seta encosta
    for (const c of componentes(M, W, H)) {
      const A = c.px.length; if (A < 60) continue; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, borda = 0; const t = [0, 0, 0]; for (const i of c.px) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let k = 0; k < 3; k++) t[k] += d[i * 4 + k]; if (!M[i - 1] || !M[i + 1] || !M[i - W] || !M[i + W]) borda++; }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1, w = 2 * A / borda, maior = Math.max(bw, bh); if (maior < 18 * s || maior > 220 * s || A > 0.5 * bw * bh || w < 1.4 * s) continue;
      const caixa = cx4(x0, y0, x1 + 1, y1 + 1); if (tem.some((q) => distCaixas(q, caixa) < 3)) continue;
      const passo = Math.max(1, Math.floor(A / 3000)), pts = []; for (let k = 0; k < A; k += passo) pts.push([c.px[k] % W + 0.5, ((c.px[k] / W) | 0) + 0.5]); pts.passo = passo; const f = classificar(pts, w); if (f.tipo !== "seta") continue;
      const cor = "#" + t.map((v) => Math.round(v / A).toString(16).padStart(2, "0")).join(""); o.push({ ...f, caixa, cor, espessura: arr1(w), classe: 0, confianca: "baixa" });
    }
    return o;
  }
  function lerPrint(img, { foto = false } = {}) {
    const W = img.width, H = img.height, d = img.data, s = escala(W), K = new Uint8Array(W * H), ign = new Uint8Array(W * H), marcas = [], soltos = [], solidos = [], finas = [];
    for (let i = 0, j = 0; i < K.length; i++, j += 4) K[i] = classeCor(d[j], d[j + 1], d[j + 2], foto);
    const usadas = new Set(K); usadas.delete(0);
    // botão ou selo colorido da tela: miolo cheio e liso. Sai antes, para a seta que encosta nele (mesmo de cor parecida) ficar inteira
    const tirarCheios = () => { const m = Math.max(5, Math.round(9 * s)) | 1, r = m >> 1, I = new Uint32Array((W + 1) * (H + 1)); for (let y = 0; y < H; y++) { let q = 0; for (let x = 0; x < W; x++) { const k = (y * W + x) * 4, a = d[k], b = d[k + 1], c = d[k + 2]; q += Math.max(a, b, c) - Math.min(a, b, c) >= 72 && ((a * 77 + b * 150 + c * 29) >> 8) < 190 ? 1 : 0; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + q; } } const N = new Uint8Array(W * H); let ha = 0; for (let y = r; y < H - r; y++) for (let x = r; x < W - r; x++) if (I[(y + r + 1) * (W + 1) + x + r + 1] - I[(y - r) * (W + 1) + x + r + 1] - I[(y + r + 1) * (W + 1) + x - r] + I[(y - r) * (W + 1) + x - r] === m * m) { N[y * W + x] = 1; ha++; } if (!ha) return;
      for (const c of componentes(N, W, H)) { let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; const hs = [new Uint32Array(64), new Uint32Array(64), new Uint32Array(64)]; for (const i of c.px) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let k = 0; k < 3; k++) hs[k][d[i * 4 + k] >> 2]++; } if (x1 - x0 < 20 * s) continue;
        const cor = hs.map((h) => { let a = 0, k = 0; while (k < 63 && (a += h[k]) < c.px.length / 2) k++; return k * 4 + 2; }), igual = (i) => Math.abs(d[i * 4] - cor[0]) + Math.abs(d[i * 4 + 1] - cor[1]) + Math.abs(d[i * 4 + 2] - cor[2]) < 66; x0 = Math.max(0, x0 - r); y0 = Math.max(0, y0 - r); x1 = Math.min(W - 1, x1 + r); y1 = Math.min(H - 1, y1 + r); const col = (x) => { if (x < 0 || x >= W) return false; let k = 0; for (let y = y0; y <= y1; y++) if (igual(y * W + x)) k++; return k > 0.45 * (y1 - y0 + 1); }, lin = (y) => { if (y < 0 || y >= H) return false; let k = 0; for (let x = x0; x <= x1; x++) if (igual(y * W + x)) k++; return k > 0.45 * (x1 - x0 + 1); }; for (let k = 0; k < 40 && lin(y0 - 1); k++) y0--; for (let k = 0; k < 40 && lin(y1 + 1); k++) y1++; while (col(x0 - 1)) x0--; while (col(x1 + 1)) x1++; if (solidos.some((o) => x0 < o.x1 && x1 > o.x0 && y0 < o.y1 && y1 > o.y0)) continue; let q = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (igual(y * W + x)) q++; const bw = x1 - x0 + 1, bh = y1 - y0 + 1; if (q < 0.66 * bw * bh || bh < 14 * s) continue;
        for (let y = Math.max(0, y0 - 3); y <= Math.min(H - 1, y1 + 3); y++) for (let x = Math.max(0, x0 - 3); x <= Math.min(W - 1, x1 + 3); x++) if (igual(y * W + x) || (K[y * W + x] && (x < x0 + 1 || x > x1 - 1 || y < y0 + 1 || y > y1 - 1) && Math.abs(d[(y * W + x) * 4] - cor[0]) + Math.abs(d[(y * W + x) * 4 + 1] - cor[1]) + Math.abs(d[(y * W + x) * 4 + 2] - cor[2]) < 130)) K[y * W + x] = 0; let fora = 0, qf = 0; for (let y = y0; y <= y1; y += 2) for (const x of [x0 - 8, x0 - 7, x1 + 7, x1 + 8]) if (x >= 0 && x < W) { qf++; if (igual(y * W + x)) fora++; } if (bh <= 80 * s && bw <= W * 0.5 && fora < 0.2 * qf) solidos.push(cx4(x0, y0, x1 + 1, y1 + 1)); } };
    // amarelo e verde: o destacador muda de força ao passar sobre fundos diferentes, então forte e claro são procurados juntos (código 20 e 30)
    for (const cl of [20, 30, ...usadas]) {
      if (cl < 20 && !solidos.feito) { solidos.feito = true; tirarCheios(); }
      const M = new Uint8Array(K.length), junta = cl >= 20 ? cl / 10 : 0; let ha = 0; for (let i = 0; i < K.length; i++) if (junta ? K[i] === junta || K[i] === junta + 5 : K[i] === cl) { M[i] = 1; ha++; } if (!ha) continue;
      for (const c of componentes(M, W, H)) {
        const A = c.px.length; if (A < 12) continue;
        let borda = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, R = 0, G = 0, B = 0;
        for (const i of c.px) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; R += d[i * 4]; G += d[i * 4 + 1]; B += d[i * 4 + 2];
          if (!M[i - 1] || !M[i + 1] || !M[i - W] || !M[i + W]) borda++; }
        const caixa = cx4(x0, y0, x1 + 1, y1 + 1), bw = x1 - x0 + 1, bh = y1 - y0 + 1, cheio = A / (bw * bh), w = 2 * A / borda;
        const cor = "#" + [R, G, B].map((v) => Math.round(v / A).toString(16).padStart(2, "0")).join(""), clara = (R * 77 + G * 150 + B * 29) / A / 256 >= 165;
        const guardar = (m) => { marcas.push({ cor, espessura: arr1(w), classe: (cl - 1) % 5, ...m }); for (const i of c.px) { const x = i % W, y = (i / W) | 0; for (let v = Math.max(0, y - 2); v <= Math.min(H - 1, y + 2); v++) for (let u = Math.max(0, x - 2); u <= Math.min(W - 1, x + 2); u++) ign[v * W + u] = 1; } };
        const foraL = () => { let t = 0, q = 0; for (const y of [y0 - 6, y0 - 5, y1 + 5, y1 + 6]) if (y >= 0 && y < H) for (let x = x0; x <= x1; x += 3) { const k = (y * W + x) * 4; t += (d[k] * 77 + d[k + 1] * 150 + d[k + 2] * 29) >> 8; q++; } return q ? t / q : 255; }, tom = (R * 77 + G * 150 + B * 29) / A / 256;
        if ((clara || (cl > 5 && tom < 175 && tom > foraL() + 22 && foraL() < 95 && bw >= 3 * bh)) && cheio >= 0.5 && bh >= 9 * s && bh <= 70 * s && bw >= 1.6 * bh) { marcas.push({ tipo: "destacador", caixa, cor, espessura: bh, classe: junta ? junta - 1 : (cl - 1) % 5, confianca: "media" }); for (const i of c.px) K[i] = 0;
          const topo = new Int32Array(bw).fill(1e9), pe = new Int32Array(bw).fill(-1); for (const i of c.px) { const x = i % W - x0, y = (i / W) | 0; if (y < topo[x]) topo[x] = y; if (y > pe[x]) pe[x] = y; }
          for (let x = Math.max(0, x0 - 3); x <= Math.min(W - 1, x1 + 3); x++) { const k = Math.max(0, Math.min(bw - 1, x - x0)); let a = topo[k], b = pe[k]; for (let u = Math.max(0, k - 3); u <= Math.min(bw - 1, k + 3); u++) { a = Math.min(a, topo[u]); b = Math.max(b, pe[u]); } const ponta = x < x0 + 2 || x > x1 - 2; for (let y = Math.max(0, a - 3); y <= Math.min(H - 1, b + 3); y++) if (!ign[y * W + x]) ign[y * W + x] = !ponta && y > topo[k] + 2 && y < pe[k] - 2 ? 2 : 1; }
          continue; }
        if (cl > 5) continue;                                          // cor clara que não é faixa: sombra, selo, contorno suavizado
        if (foto) { // na foto, a mesa e a trama da tela também têm cor: marca de verdade destoa do que está em volta dela
          let r = 0, g = 0, b = 0, q = 0; const pulo = Math.max(1, Math.floor(A / 300)), e = Math.round(w + 5 * s); for (let k = 0; k < A; k += pulo) { const x = c.px[k] % W, y = (c.px[k] / W) | 0; for (const [u, v] of [[e, 0], [-e, 0], [0, e], [0, -e], [2 * e, 0], [0, 2 * e]]) { const a = x + u, z = y + v; if (a < 0 || z < 0 || a >= W || z >= H || M[z * W + a]) continue; const i = (z * W + a) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; q++; } }
          if (!q || Math.abs(R / A - r / q) + Math.abs(G / A - g / q) + Math.abs(B / A - b / q) < 110) continue; }
        if (cl < 20 && solidos.some((o) => x0 >= o.x0 - 2 && x1 <= o.x1 + 2 && y0 >= o.y0 - 2 && y1 <= o.y1 + 2)) continue;   // letra ou desenho de dentro do botão
        if (bw > 0.85 * W && bh > 0.85 * H) continue;                     // a beira da própria imagem
        if (Math.max(bw, bh) < 26 * s) { if (bh >= 4) soltos.push({ caixa, classe: cl - 1, cor, px: c.px }); continue; }
        if (cheio > 0.6 && w > 9) { if (bh <= 80 * s && bw <= W * 0.5) solidos.push(caixa); continue; }   // botão ou faixa colorida da própria tela
        const passo = Math.max(1, Math.floor(A / 6000)), pts = []; for (let k = 0; k < A; k += passo) pts.push([c.px[k] % W + 0.5, ((c.px[k] / W) | 0) + 0.5]); pts.passo = passo;
        const f = classificar(pts, w); if (f.tipo === "livre" && bh <= 40 * s && bw <= 90 * s) { soltos.push({ caixa, classe: cl - 1, cor, px: c.px }); continue; }
        if (w < 2.6 * s && ["sublinhado", "linha", "retangulo"].includes(f.tipo)) { finas.push({ ...f, caixa, cor, espessura: arr1(w), classe: (cl - 1) % 5 }); continue; }   // reta fina: contorno de campo ou divisória da própria tela
        guardar({ ...f, caixa });
      }
    }
    if (!foto) finas.push(...apagadas(img, s, [...marcas.map((m) => m.caixa), ...finas.map((m) => m.caixa)], solidos));
    if (foto) for (let k = marcas.length - 1; k >= 0; k--) { const m = marcas[k], iguais = marcas.filter((q) => q.classe === m.classe && q.tipo === m.tipo).length; if ((m.tipo === "linha" || m.tipo === "sublinhado" || m.tipo === "livre") && (m.espessura < 3 * s || iguais > 6)) marcas.splice(k, 1); }   // textura da foto (moiré, mesa) não é marca
    for (let k = marcas.length - 1; k >= 0; k--) { const m = marcas[k]; if (m.tipo !== "destacador") continue; const o = marcas.find((q, j) => j < k && q.tipo === "destacador" && (q.classe === m.classe || (q.classe < 3 && m.classe < 3 && q.classe && m.classe)) && Math.min(q.caixa.y1, m.caixa.y1) - Math.max(q.caixa.y0, m.caixa.y0) > 0.6 * Math.min(q.caixa.y1 - q.caixa.y0, m.caixa.y1 - m.caixa.y0) && Math.max(q.caixa.x0, m.caixa.x0) - Math.min(q.caixa.x1, m.caixa.x1) < (foto ? 0.5 * W : 40 * s)); if (o) { o.caixa = cx4(Math.min(o.caixa.x0, m.caixa.x0), Math.min(o.caixa.y0, m.caixa.y0), Math.max(o.caixa.x1, m.caixa.x1), Math.max(o.caixa.y1, m.caixa.y1)); marcas.splice(k, 1); } }   // a mesma faixa partida em pedaços
    // letras soltas da mesma cor de uma marca, perto dela: escrita (o conteúdo não é lido)
    const grupos = [];
    for (const l of soltos.sort((p, q) => p.caixa.x0 - q.caixa.x0)) {
      const g = grupos.find((k) => k.classe === l.classe && distCaixas(k.caixa, l.caixa) <= 14 * s && Math.abs((k.caixa.y0 + k.caixa.y1) - (l.caixa.y0 + l.caixa.y1)) / 2 <= 14 * s);
      if (g) { g.n++; g.caixa = cx4(Math.min(g.caixa.x0, l.caixa.x0), Math.min(g.caixa.y0, l.caixa.y0), Math.max(g.caixa.x1, l.caixa.x1), Math.max(g.caixa.y1, l.caixa.y1)); }
      else grupos.push({ n: 1, classe: l.classe, cor: l.cor, caixa: l.caixa });
    }
    const formas = marcas.filter((m) => m.tipo !== "livre" || area(m.caixa) > 400);
    for (const g of grupos) if (g.n >= 3 && g.caixa.x1 - g.caixa.x0 >= 24 * s && g.caixa.y1 - g.caixa.y0 >= 14 * s && formas.some((m) => m.classe === g.classe && distCaixas(m.caixa, g.caixa) <= 160 * s)) {
      marcas.push({ tipo: "escrita", caixa: g.caixa, cor: g.cor, espessura: 2, classe: g.classe, confianca: "media" });
      for (let y = Math.max(0, g.caixa.y0 - 2); y < Math.min(H, g.caixa.y1 + 2); y++) for (let x = Math.max(0, g.caixa.x0 - 2); x < Math.min(W, g.caixa.x1 + 2); x++) ign[y * W + x] = 1;
    }
    marcas.sort((p, q) => p.caixa.y0 - q.caixa.y0 || p.caixa.x0 - q.caixa.x0);
    const comId = (m) => ({ id: `P${Math.round(m.caixa.x0)}-${Math.round(m.caixa.y0)}-${Math.round(m.caixa.x1)}-${Math.round(m.caixa.y1)}`, ...m });
    return { marcas: marcas.map(comId), ignorar: ign, solidos, finas: finas.map(comId) };
  }

  // ---------------------------------------------------------------- cada marcação vira um item com geometria exata
  function daForma(f) { // formas do AprovacaoCore (camada de marcação)
    const p = f.pontos, xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), e = f.espessura || 1, cx = cx4(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
    if (f.tipo === "seta") return { tipo: "seta", caixa: cx, cauda: p[0].slice(0, 2), ponta: p.at(-1).slice(0, 2), confianca: "alta" };
    if (f.tipo === "destacador") return { tipo: "destacador", caixa: cx4(cx.x0, cx.y0 - e / 2, cx.x1, cx.y1 + e / 2), confianca: "alta" };
    if (f.tipo === "texto") { const t = f.tamanho || 24; return { tipo: "texto", texto: f.texto, caixa: cx4(p[0][0], p[0][1] - t, p[0][0] + Math.max(1, (f.texto || "").length) * t * 0.55, p[0][1] + t * 0.25), confianca: "alta" }; }
    return { tipo: f.tipo, caixa: cx, confianca: "alta" };
  }
  function pontosDoTraco(p) { const o = []; for (let i = 1; i < p.length; i++) { const n = Math.max(1, Math.ceil(Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]))); for (let k = 0; k < n; k++) o.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k / n, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k / n]); } o.push([p.at(-1)[0], p.at(-1)[1]]); return o; }
  function daCaneta(tracos) { // traços à mão que se tocam (haste + ponta feitas separadas) são uma marcação só
    const gs = [];
    for (const t of tracos) {
      const pts = pontosDoTraco(t.f.pontos), cx = daForma(t.f).caixa, folga = Math.max(8, 2 * t.f.espessura);
      const perto = gs.filter((g) => g.cor === t.f.cor && distCaixas(g.caixa, cx) <= folga && g.pts.some((a) => pts.some((b) => Math.abs(a[0] - b[0]) <= folga && Math.abs(a[1] - b[1]) <= folga)));
      const novo = { cor: t.f.cor, pts: [...perto.flatMap((g) => g.pts), ...pts], ts: [...perto.flatMap((g) => g.ts), t] };
      novo.caixa = novo.ts.map((k) => daForma(k.f).caixa).reduce((a, b) => cx4(Math.min(a.x0, b.x0), Math.min(a.y0, b.y0), Math.max(a.x1, b.x1), Math.max(a.y1, b.y1)));
      for (const g of perto) gs.splice(gs.indexOf(g), 1); gs.push(novo);
    }
    return gs.map((g) => { const e = Math.max(...g.ts.map((t) => t.f.espessura)), c = classificar(g.pts, Math.max(2, Math.min(e, 6)));
      return { ...c, tipo: c.tipo === "livre" && g.ts.length >= 4 ? "escrita" : c.tipo, a_mao: true, cor: g.cor, espessura: e, ns: g.ts.map((t) => t.n), ids: g.ts.map((t) => t.f.id) }; });
  }

  // ---------------------------------------------------------------- alvo
  const refLinha = (t, l, c) => ({ tipo: "linha", tabela: t.id, linha: l.n, cabecalho: l.cabecalho, coluna: c ? c.n : null, caixa: cx4(c ? c.x0 : t.caixa.x0, l.y0, c ? c.x1 : t.caixa.x1, l.y1) });
  const refBloco = (b) => ({ tipo: "bloco", bloco: b.id, caixa: cx4(b.x0, b.y0, b.x1, b.y1) });
  const refRegiao = (c) => ({ tipo: "regiao", caixa: cx4(arr1(c.x0), arr1(c.y0), arr1(c.x1), arr1(c.y1)) });
  const idAlvo = (a) => (a.tipo === "linha" ? `${a.tabela}.${a.cabecalho ? "cab" : "L" + a.linha}` : a.tipo === "entre" ? `${a.tabela}.${a.entre.join("|")}` : a.tipo === "bloco" ? a.bloco : `R${Math.round(a.caixa.x0)},${Math.round(a.caixa.y0)}`);
  function descreverAlvo(a, E) {
    const varias = E && E.tabelas.length > 1, t = E && E.tabelas.find((k) => k.id === a.tabela), tab = varias && a.tabela ? `da tabela ${a.tabela.slice(1)}` : "da tabela";
    if (a.tipo === "linha") return (a.cabecalho ? `cabeçalho ${tab}` : `linha ${a.linha} ${tab} (${t && t.cabecalho ? "sem contar o cabeçalho" : "contando de cima"})`) + (a.coluna ? `, coluna ${a.coluna}` : "");
    if (a.tipo === "entre") return `espaço entre ${a.entre.map((l) => (l === 0 ? "o cabeçalho" : "a linha " + l)).join(" e ")} ${tab}`;
    const c = a.caixa, r = `(${Math.round(c.x0)}, ${Math.round(c.y0)}) a (${Math.round(c.x1)}, ${Math.round(c.y1)})`;
    return a.tipo === "bloco" ? `elemento na área ${r}` : `região ${r}`;
  }
  const tolLinha = (l, inc) => Math.min((l.y1 - l.y0) * 0.4, Math.max(LIM.TOL_MIN, Math.min(LIM.TOL_MAX, (l.y1 - l.y0) * LIM.TOL_FRACAO)) + inc);
  function linhaDoPonto(t, x, y, inc, vertical) {
    const i = Math.max(0, t.linhas.findIndex((l) => y < l.y1)), l = y >= t.caixa.y1 ? t.linhas.at(-1) : t.linhas[i], k = t.linhas.indexOf(l), tol = tolLinha(l, inc);
    const j = t.colunas.findIndex((c) => x < c.x1), c = t.colunas[j < 0 ? t.colunas.length - 1 : j], q = t.colunas.indexOf(c), naDivisa = (q > 0 && x - c.x0 < 4 + inc) || (q < t.colunas.length - 1 && c.x1 - x < 4 + inc);
    const col = naDivisa ? null : c;
    const viz = y - l.y0 < tol && k > 0 ? t.linhas[k - 1] : l.y1 - y < tol && k < t.linhas.length - 1 ? t.linhas[k + 1] : null;
    if (viz) { const [a, b] = viz.y0 < l.y0 ? [viz, l] : [l, viz]; return { candidatos: [refLinha(t, a, col), refLinha(t, b, col)], motivo: "divisa" }; }
    if (naDivisa && vertical && t.colunas.length > 1) { const v = x - c.x0 < 4 + inc && q > 0 ? t.colunas[q - 1] : t.colunas[q + 1]; return { candidatos: [refLinha(t, l, v.x0 < c.x0 ? v : c), refLinha(t, l, v.x0 < c.x0 ? c : v)], motivo: "coluna" }; }
    return { alvos: [refLinha(t, l, col)] };
  }
  function alvoDaPonta(p, dir, E, inc) {
    const [x, y] = p, s = escala(E.largura), alc = LIM.ALCANCE * s, vert = Math.abs(dir[1]) > Math.abs(dir[0]);
    if (x < 0 || y < 0 || x > E.largura || y > E.altura) return { alvos: [], motivo: "fora" };
    const t = E.tabelas.find((k) => dentro(k.caixa, x, y)); if (t) return linhaDoPonto(t, x, y, inc, vert);
    const b = E.blocos.filter((k) => dentro(k, x, y)).sort((q, r) => area(q) - area(r))[0]; if (b) return { alvos: [refBloco(b)] };
    // a ponta parou antes: segue a direção da seta
    let hit = null;
    for (let k = 1; k <= alc && !hit; k++) { const u = x + dir[0] * k, v = y + dir[1] * k; const tt = E.tabelas.find((q) => dentro(q.caixa, u, v)), bb = !tt && E.blocos.find((q) => dentro(q, u, v)); if (tt) { const pe = y < tt.caixa.y0 || y > tt.caixa.y1 ? E.blocos.map((q) => ({ b: q, d: distCaixa(q, x, y) })).filter((q) => q.d < k).sort((q, r) => q.d - r.d)[0] : null; if (!pe) return pertoDaTabela(tt, u, v, y, inc, vert); const l = pertoDaTabela(tt, u, v, y, inc, vert); return { candidatos: [refBloco(pe.b), (l.alvos || l.candidatos)[0]], motivo: "vizinhos" }; } if (bb) hit = { b: bb, d: k }; }
    const perto = E.blocos.map((q) => ({ b: q, d: distCaixa(q, x, y) })).filter((q) => q.d <= alc * 0.5).sort((q, r) => q.d - r.d);
    if (hit) { const rival = perto.find((q) => q.b !== hit.b && q.d < hit.d * 0.6); return rival ? { candidatos: [refBloco(hit.b), refBloco(rival.b)], motivo: "vizinhos" } : { alvos: [refBloco(hit.b)] }; }
    // sem nada bem na mira: vale o que está à frente da ponta; o que ficou para trás dela não disputa sozinho
    const angulo = (b) => { const cx = Math.min(b.x1, Math.max(b.x0, x)) - x, cy = Math.min(b.y1, Math.max(b.y0, y)) - y, n = Math.hypot(cx, cy) || 1; return (cx * dir[0] + cy * dir[1]) / n; }, frente = E.blocos.map((q) => ({ b: q, d: distCaixa(q, x, y) })).filter((q) => q.d > 0 && q.d <= alc && angulo(q.b) > 0.8).sort((q, r) => q.d - r.d);
    if (frente.length && (frente.length === 1 || frente[1].d > 1.5 * frente[0].d)) { const f = frente[0], tras = perto.find((q) => q.b !== f.b && q.d < f.d); return tras ? { candidatos: [refBloco(f.b), refBloco(tras.b)], motivo: "vizinhos" } : { alvos: [refBloco(f.b)] }; }
    if (perto.length > 1 && perto[1].d - perto[0].d < Math.max(4, perto[1].d * 0.25)) return { candidatos: perto.slice(0, 2).map((q) => refBloco(q.b)), motivo: "vizinhos" };
    if (perto.length) return { alvos: [refBloco(perto[0].b)] };
    return { alvos: [], motivo: "vazio" };
  }
  // a seta parou ao lado da tabela: a altura da ponta e a direção dela têm de cair na mesma linha; se não, pergunta
  function pertoDaTabela(t, u, v, y, inc, vert) {
    const segue = linhaDoPonto(t, u, v, inc, vert); if (y < t.caixa.y0 || y > t.caixa.y1) return segue;
    const nivel = linhaDoPonto(t, u, y, inc, vert); if (nivel.candidatos) return nivel;
    const li = (r) => t.linhas.find((l) => l.y0 === r.caixa.y0), a = li(nivel.alvos[0]), b = t.linhas.find((l) => v < l.y1) || t.linhas.at(-1);
    return a === b ? nivel : { candidatos: [a, b].sort((p, q) => p.y0 - q.y0).map((l) => refLinha(t, l, null)), motivo: "parcial" };
  }
  const miolo = (a, b) => [a + (b - a) * 0.25, b - (b - a) * 0.25];
  const cobre = (a0, a1, b0, b1) => { const [m0, m1] = miolo(b0, b1); return Math.max(0, Math.min(a1, m1) - Math.max(a0, m0)) / (m1 - m0); };
  function alvoDaArea(c, E) {
    const t = E.tabelas.map((k) => ({ k, a: areaInter(k.caixa, c) })).filter((q) => q.a >= area(c) * 0.5 || (area(c) && q.a >= area(q.k.caixa) * 0.7)).sort((p, q) => q.a - p.a)[0];
    if (t) {
      const cob = t.k.linhas.map((l) => ({ l, f: cobre(c.y0, c.y1, l.y0, l.y1) })), sim = cob.filter((q) => q.f >= LIM.FAIXA_SIM), talvez = cob.filter((q) => q.f > LIM.FAIXA_NAO && q.f < LIM.FAIXA_SIM);
      const cols = t.k.colunas.filter((k) => cobre(c.x0, c.x1, k.x0, k.x1) >= 0.4), my = (c.y0 + c.y1) / 2;
      const col = cols.length === 1 && t.k.colunas.length > 1 ? cols[0] : cols.length ? null : t.k.colunas.find((k) => (c.x0 + c.x1) / 2 < k.x1) || null;
      const ref = (l) => refLinha(t.k, l, col);
      // marca pequena dentro de uma linha só (ex.: círculo num valor): vale o centro dela
      const casa = t.k.linhas.find((l) => my >= l.y0 && my < l.y1);
      if (!sim.length && casa && c.y0 >= casa.y0 - 2 && c.y1 <= casa.y1 + 2) return { alvos: [ref(casa)] };
      if (!talvez.length && sim.length) return { alvos: sim.map((q) => ref(q.l)) };
      const cand = [...sim, ...talvez].map((q) => q.l); if (!cand.length) { const r = linhaDoPonto(t.k, (c.x0 + c.x1) / 2, my, 0, false); return r.candidatos ? { ...r, motivo: "parcial" } : r; }
      if (cand.length === 1) return { alvos: [ref(cand[0])] };
      return { candidatos: cand.sort((p, q) => p.y0 - q.y0).slice(0, 4).map(ref), motivo: "parcial" };
    }
    const f = E.blocos.map((b) => ({ b, f: areaInter(b, c) / area(b) })), sim = f.filter((q) => q.f >= 0.6);
    if (sim.length) return { alvos: sim.map((q) => refBloco(q.b)) };
    const parte = f.filter((q) => q.f > 0.12 || areaInter(q.b, c) >= area(c) * 0.6).sort((p, q) => q.f - p.f);
    if (parte.length === 1 || (parte.length > 1 && parte[0].f >= 2 * parte[1].f)) return { alvos: [refBloco(parte[0].b)] };
    if (parte.length > 1) return { candidatos: parte.slice(0, 3).map((q) => refBloco(q.b)), motivo: "parcial" };
    return { alvos: [refRegiao(c)] };
  }

  // ---------------------------------------------------------------- instruções que se contradizem
  const semAcento = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const VERBOS = [
    ["tirar", /\b(remov\w*|retir\w*|tir(a|e|ar|em)|apag\w*|exclu\w*|delet\w*|elimin\w*|ocult\w*|escond\w*)\b/], ["manter", /\b(mant\w*|deix\w*|preserv\w*|conserv\w*|fica(r)?)\b/], ["acrescentar", /\b(acrescent\w*|adicion\w*|inclu\w*|inser\w*|coloc\w*|mostr\w*|exib\w*)\b/],
    ["aumentar", /\b(aument\w*|ampli\w*|maior(es)?)\b/], ["diminuir", /\b(diminu\w*|reduz\w*|menor(es)?)\b/], ["subir", /\b(sub(a|ir|e)|acima|para cima)\b/], ["descer", /\b(desc(a|er|e)|abaixo|para baixo)\b/], ["trocar", /\b(troc\w*|mud(a|e|ar)|alter\w*|substitu\w*|corrig\w*)\b/],
    ["aprovado", /\b(ok|aprovad\w*|certo|correto|esta bom)\b/], ["errado", /\b(errad\w*|incorret\w*|ajust\w*|refaz\w*)\b/],
  ];
  const OPOSTOS = [["tirar", "manter"], ["tirar", "acrescentar"], ["aumentar", "diminuir"], ["subir", "descer"], ["manter", "trocar"], ["aprovado", "errado"], ["aprovado", "tirar"], ["aprovado", "trocar"]];
  function verbos(t) {
    const x = semAcento(t), v = new Set();
    for (const [k, re] of VERBOS) { const g = new RegExp(re.source, "g"); let m; while ((m = g.exec(x))) v.add(/\b(nao|nunca|sem)\s+(\w+\s+)?$/.test(x.slice(0, m.index)) ? (k === "manter" ? "tirar" : k === "aprovado" ? "errado" : k === "errado" ? "aprovado" : "manter") : k); }
    return v;
  }
  function seOpoem(a, b) {
    const va = verbos(a), vb = verbos(b), op = OPOSTOS.some(([p, q]) => (va.has(p) && vb.has(q)) || (va.has(q) && vb.has(p)));
    if (op) return true;
    const alvo = (t) => (semAcento(t).match(/\b(?:para|por|pra)\s+(.+)$/) || [])[1];                  // "trocar para azul" × "trocar para verde"
    return va.has("trocar") && vb.has("trocar") && !!alvo(a) && !!alvo(b) && alvo(a).trim() !== alvo(b).trim();
  }
  function linhasCitadas(t) { // "linha 3", "linhas 3 e 4"; destino ("para a linha 2", "abaixo da linha 5") não conta
    const x = semAcento(t), out = [], re = /\blinhas?\s+(\d{1,3})(?:\s*(e|a|ate|,)\s*(\d{1,3}))?/g; let m;
    while ((m = re.exec(x))) { if (/\b(para|ate|pra|abaixo|acima|depois|antes|junto|com|como|igual)\s*(a|o|da|do|as|das|de|na)?\s*$/.test(x.slice(0, m.index))) continue;
      const a = +m[1], b = m[3] ? +m[3] : a; if (m[2] === "a" || m[2] === "ate") for (let k = a; k <= Math.min(b, a + 50); k++) out.push(k); else out.push(...new Set([a, b])); }
    return out;
  }

  // ---------------------------------------------------------------- a leitura
  const ROT = { seta: "Seta", circulo: "Círculo", retangulo: "Retângulo", destacador: "Destacador", texto: "Texto", escrita: "Escrita à mão", livre: "Traço livre", sublinhado: "Sublinhado", linha: "Linha sem ponta clara" };
  /**
   * formas: lista do AprovacaoCore na ordem da tela (o número é a posição + 1); doPrint: marcas de lerPrint();
   * anotacoes: [{marcacao, texto}] (etapa 7); respostas: [{chave, resposta}] (esclarecimentos já dados pela pessoa).
   */
  /** resposta sempre aceita nas dúvidas de lugar: nenhum dos lugares oferecidos; vale só o ponto marcado */
  const NENHUMA = { id: "nenhuma", rotulo: "Nenhuma das opções: vale só o ponto marcado" }, COM_NENHUMA = ["alvo_parcial", "entre_linhas", "entre_colunas", "seta_ou_marca", "sem_ponta"];
  function ler({ imagem, estrutura: E, formas = [], doPrint = [], anotacoes = [], respostas = [], incerteza = 0, naPonta = null, ignoradas = [] }) {   // incerteza: px a mais quando a imagem foi endireitada (foto)
    const W = imagem.largura, H = imagem.altura, s = escala(W), resp = new Map(respostas.map((r) => [r.chave, r.resposta])), conflitos = [], usadas = [];
    const semE = !E, EE = E || { largura: W, altura: H, tabelas: [], blocos: [] };
    const caneta = formas.map((f, i) => ({ f, n: i + 1 })).filter((k) => k.f.tipo === "caneta");
    let itens = formas.map((f, i) => (f.tipo === "caneta" ? null : { ...daForma(f), cor: f.cor, espessura: f.espessura, ns: [i + 1], ids: [f.id] })).filter(Boolean).concat(daCaneta(caneta)).map((i) => ({ ...i, origem: "marcacao" }));
    itens.sort((a, b) => a.ns[0] - b.ns[0]);
    itens = itens.concat(doPrint.map((m, i) => ({ ...m, ns: ["P" + (i + 1)], ids: [m.id], origem: "print" })));
    const nome = (i) => `${ROT[i.tipo]} ${i.ns[0]}`, nomeMin = (i) => { const r = nome(i); return (i.tipo === "seta" || i.tipo === "linha" || i.tipo === "escrita" ? "a " : "o ") + r[0].toLowerCase() + r.slice(1); };
    /** registra o conflito e devolve a resposta já dada (ou undefined = em aberto) */
    function perguntar(tipo, itensDele, pergunta, opcoes, ponto) {
      const geo = itensDele.map((i) => [i.ids.join("+"), ...(i.ponta || []), i.caixa.x0, i.caixa.y0, i.caixa.x1, i.caixa.y1].map((v) => (typeof v === "number" ? Math.round(v * 10) / 10 : v)).join(",")).join(";");
      const chave = [tipo, geo, opcoes.map((o) => o.id).join("/")].join("#"), r = resp.get(chave), livre = COM_NENHUMA.includes(tipo), op = opcoes.find((o) => o.id === r) || (livre && r === "nenhuma" ? NENHUMA : null);
      const c = { chave, tipo, marcacoes: itensDele.flatMap((i) => i.ids), numeros: itensDele.map((i) => i.ns[0]), pergunta, opcoes, ...(livre ? { nenhuma: true } : {}), ponto: ponto || null, resposta: op ? op.id : null };
      conflitos.push(c); if (op) usadas.push({ pergunta, resposta: op.rotulo }); return op ? op.id : undefined;
    }
    const opAlvo = (a) => ({ id: idAlvo(a) + (a.coluna ? ".C" + a.coluna : ""), rotulo: descreverAlvo(a, EE), caixa: a.caixa });
    const descartados = new Set(), emVoltaDe = (p) => cx4(Math.max(0, p[0] - 40 * s), Math.max(0, p[1] - 24 * s), Math.min(W, p[0] + 40 * s), Math.min(H, p[1] + 24 * s));
    const areas = [];                                                  // círculos, retângulos e destacadores vêm antes: uma seta pode apontar para eles
    for (const i of [...itens.filter((k) => k.tipo !== "seta" && k.tipo !== "linha"), ...itens.filter((k) => k.tipo === "seta" || k.tipo === "linha")]) {
      i.incerteza_px = i.origem === "print" ? arr1(Math.max(1.5, i.espessura / 2)) : i.a_mao ? 2 : 0.5; i.incerteza_px = arr1(i.incerteza_px + incerteza);
      if (i.ids.every((k) => ignoradas.includes(k))) { descartados.add(i); i.alvos = []; continue; }   // a pessoa disse "Não é marca"
      if (i.tipo === "linha") {
        const [a, b] = i.extremos, rot = (p) => `A ponta é em (${Math.round(p[0])}, ${Math.round(p[1])})`;
        const r = perguntar("sem_ponta", [i], `${nome(i)}: não dá para saber qual lado é a ponta. Para onde ela aponta?`, [{ id: "A", rotulo: rot(a), caixa: refPonto(a) }, { id: "B", rotulo: rot(b), caixa: refPonto(b) }, { id: "descartar", rotulo: "Não é uma seta: ignorar este traço" }]);
        if (r === "A" || r === "B") { i.tipo = "seta"; i.ponta = r === "A" ? a : b; i.cauda = r === "A" ? b : a; } else { i.alvos = r === "nenhuma" ? [refRegiao(i.caixa)] : []; if (r === "descartar") descartados.add(i); continue; }
      }
      if (i.tipo === "texto" || i.tipo === "escrita") continue;
      let q;
      if (i.tipo === "seta") {
        const [dx, dy] = i.rumo || [i.ponta[0] - i.cauda[0], i.ponta[1] - i.cauda[1]], m = Math.hypot(dx, dy) || 1; i.direcao = direcao(dx, dy);
        const bt = !semE && naPonta && naPonta(i.ponta, [dx / m, dy / m]); q = semE ? { alvos: [], motivo: "sem_estrutura" } : bt ? (bt.length > 1 ? { candidatos: bt.map(refBloco), motivo: "vizinhos" } : { alvos: [refBloco(bt[0])] }) : alvoDaPonta(i.ponta, [dx / m, dy / m], EE, i.incerteza_px);
        const rumo = areas.map((a) => { for (let k = 0; k <= LIM.ALCANCE * s; k++) if (dentro(a.caixa, i.ponta[0] + dx / m * k, i.ponta[1] + dy / m * k)) return { a, d: k }; return null; }).filter(Boolean).sort((a, b) => a.d - b.d)[0];
        if (rumo && !semE) {
          if (!(q.alvos || []).length && q.motivo === "vazio") { q = { alvos: rumo.a.alvos }; if (!rumo.a.alvos.length) { i.alvos = []; i.espera = rumo.a.ns[0]; continue; } }   // a seta aponta para outra marca: vale o alvo dela
          else if (rumo.d > 0 && rumo.d <= 30 * s && q.alvos && q.alvos.length && rumo.a.alvos.length === 1 && !rumo.a.alvos.some((a) => q.alvos.some((b) => idAlvo(a) === idAlvo(b)))) q = { candidatos: [q.alvos[0], rumo.a.alvos[0]], motivo: "marca", outra: rumo.a };
        }
      } else if (i.tipo === "sublinhado") { const x = (i.caixa.x0 + i.caixa.x1) / 2, y = (i.caixa.y0 + i.caixa.y1) / 2, t = EE.tabelas.find((k) => dentro(k.caixa, x, y - 4)), l = t && t.linhas.find((k) => y - (k.y1 - k.y0) * 0.3 < k.y1);
        q = t ? alvoDaArea(cx4(i.caixa.x0, l.y0, i.caixa.x1, l.y1), EE) : semE ? { alvos: [refRegiao(i.caixa)] } : alvoDaPonta([x, y - 3], [0, -1], EE, 0); if (q.motivo === "vazio") q = { alvos: [refRegiao(i.caixa)] }; }
      else q = semE ? { alvos: [refRegiao(i.caixa)] } : alvoDaArea(i.caixa, EE);
      i.alvos = q.alvos || [];
      if (q.candidatos) {
        const c = q.candidatos, op = c.map(opAlvo), n = c.length, verbo = i.tipo === "seta" ? "A ponta" : "A marca", ds = op.map((o) => o.rotulo);
        const per = q.motivo === "divisa" ? `${nome(i)}: a ponta está na divisa entre ${c.map((a) => (a.cabecalho ? "o cabeçalho" : "a linha " + a.linha)).join(" e ")}. Qual delas você quis marcar?`
          : q.motivo === "marca" ? `${nome(i)}: a ponta parou em ${ds[0]}, mas segue na direção d${nomeMin(q.outra)}, que marca ${ds[1]}. Qual vale?`
          : q.motivo === "coluna" ? `${nome(i)}: a ponta está na divisa entre a coluna ${c[0].coluna} e a coluna ${c[1].coluna}. Qual delas?`
          : `${nome(i)}: ${verbo.toLowerCase()} pega parte de ${n} lugares. Qual deles você quis marcar?`;
        if (q.motivo !== "coluna") op.push({ id: "todas", rotulo: n === 2 ? "As duas" : "Todas elas" });
        if (q.motivo === "divisa") op.push({ id: "entre", rotulo: "O espaço entre as duas (por exemplo, incluir algo ali)", caixa: cx4(c[0].caixa.x0, c[0].caixa.y1 - 4, c[0].caixa.x1, c[0].caixa.y1 + 4) });
        const r = perguntar(q.motivo === "divisa" ? "entre_linhas" : q.motivo === "coluna" ? "entre_colunas" : q.motivo === "marca" ? "seta_ou_marca" : "alvo_parcial", [i], per, op, i.ponta);
        i.candidatos = ds;
        if (r === "todas") i.alvos = c; else if (r === "nenhuma") i.alvos = [refRegiao(i.ponta ? emVoltaDe(i.ponta) : i.caixa)]; else if (r === "entre") i.alvos = [{ tipo: "entre", tabela: c[0].tabela, entre: c.map((a) => a.linha), caixa: op.at(-1).caixa }]; else if (r !== undefined) i.alvos = [c[op.findIndex((o) => o.id === r)]];
      } else if (!i.alvos.length && q.motivo === "fora") { if (perguntar("fora", [i], `${nome(i)}: a ponta está fora da imagem. O que fazer?`, [{ id: "descartar", rotulo: "Ignorar esta marcação" }], i.ponta)) descartados.add(i); }
      else if (!i.alvos.length && q.motivo === "vazio") {
        const c = cx4(Math.max(0, i.ponta[0] - 40 * s), Math.max(0, i.ponta[1] - 24 * s), Math.min(W, i.ponta[0] + 40 * s), Math.min(H, i.ponta[1] + 24 * s));
        const r = perguntar("sem_alvo", [i], `${nome(i)}: a ponta não encosta em nenhum elemento da tela. O que ela marca?`, [{ id: "vazio", rotulo: "O espaço vazio em volta da ponta", caixa: c }, { id: "descartar", rotulo: "Nada: ignorar esta marcação" }], i.ponta);
        if (r === "vazio") i.alvos = [refRegiao(c)]; else if (r) descartados.add(i);
      }
      if (["circulo", "retangulo", "destacador"].includes(i.tipo)) areas.push(i);
    }
    for (const i of itens) if (i.espera != null) i.alvos = itens.find((k) => k.ns[0] === i.espera).alvos;
    // texto → marca: vale a mais próxima (na seta, conta principalmente a cauda, onde se costuma escrever)
    const marcas = itens.filter((i) => i.tipo !== "texto" && i.tipo !== "escrita" && !descartados.has(i));
    for (const i of itens) i.textos = anotacoes.filter((a) => i.ids.includes(a.marcacao) && a.texto).map((a) => a.texto);
    const dist = (t, m) => { if (m.tipo !== "seta") return distCaixas(t.caixa, m.caixa); const c = t.caixa, cauda = distCaixa(c, ...m.cauda); let haste = 1e9; for (const q of [[c.x0, c.y0], [c.x1, c.y0], [c.x0, c.y1], [c.x1, c.y1], [(c.x0 + c.x1) / 2, c.y0], [(c.x0 + c.x1) / 2, c.y1]]) haste = Math.min(haste, distSeg(q[0], q[1], m.cauda, m.ponta)); return Math.min(cauda, haste + 18 * s); };
    const mesmoAlvo = (a, b) => a.alvos.length && a.alvos.map(idAlvo).sort().join() === b.alvos.map(idAlvo).sort().join();
    const ligar = (t, m) => { (t.ligado_a = t.ligado_a || []).push(m.ns[0]); m.textos.push(t.tipo === "texto" ? t.texto : "(escrita não lida: ver a imagem)"); };
    for (const t of itens.filter((k) => k.tipo === "texto" || k.tipo === "escrita")) {
      const p = marcas.map((m) => ({ m, d: dist(t, m) })).filter((k) => k.d <= LIM.TEXTO_PERTO * s).sort((a, b) => a.d - b.d);
      if (!p.length) { const c = semE ? null : alvoDaArea(t.caixa, EE); t.alvos = c && c.alvos ? c.alvos : [refRegiao(t.caixa)]; t.solto = true; continue; }
      const emp = p.filter((k) => k.d - p[0].d < LIM.TEXTO_EMPATE * s && (k === p[0] || !mesmoAlvo(k.m, p[0].m)));
      if (emp.length === 1) { ligar(t, p[0].m); continue; }
      const oque = t.tipo === "texto" ? `o texto “${t.texto.slice(0, 60)}”` : "a escrita à mão";
      const r = perguntar("texto_dividido", [t, ...emp.map((k) => k.m)], `${nome(t)}: ${oque} está entre ${emp.map((k) => nomeMin(k.m)).join(" e ")}. A qual marcação ele pertence?`,
        [...emp.map((k) => ({ id: "M" + k.m.ids[0], rotulo: nome(k.m) + (k.m.alvos.length ? " → " + k.m.alvos.map((a) => descreverAlvo(a, EE)).join("; ") : ""), caixa: k.m.caixa })), { id: "todas", rotulo: "A todas elas" }, { id: "nenhuma", rotulo: "A nenhuma: é um comentário geral" }]);
      if (r === "todas") emp.forEach((k) => ligar(t, k.m)); else if (r === "nenhuma") { t.solto = true; t.alvos = []; } else if (r) ligar(t, emp.find((k) => "M" + k.m.ids[0] === r).m);
    }
    // o texto cita uma linha e a marca está em outra
    for (const m of marcas) for (const tx of [...m.textos]) {
      const cit = linhasCitadas(tx), ls = m.alvos.filter((a) => a.tipo === "linha" && !a.cabecalho); if (!cit.length || !ls.length || cit.every((n) => ls.some((a) => a.linha === n))) continue;
      const t = EE.tabelas.find((k) => k.id === ls[0].tabela), doTexto = cit.map((n) => t.linhas.find((l) => l.n === n && !l.cabecalho)).filter(Boolean).map((l) => refLinha(t, l, null));
      const op = [{ id: "marca", rotulo: "Vale a marcação: " + ls.map((a) => descreverAlvo(a, EE)).join("; "), caixa: ls[0].caixa }]; if (doTexto.length) op.push({ id: "texto", rotulo: "Vale o texto: " + doTexto.map((a) => descreverAlvo(a, EE)).join("; "), caixa: doTexto[0].caixa });
      if (perguntar("texto_diverge", [m], `${nome(m)}: o texto “${tx.slice(0, 60)}” fala da linha ${cit.join(", ")}, mas a marcação está na linha ${ls.map((a) => a.linha).join(", ")}. Qual vale?`, op, m.ponta) === "texto") m.alvos = doTexto;
    }
    // instruções opostas para o mesmo lugar
    const pedidos = marcas.flatMap((m) => m.textos.map((tx) => ({ m, tx })));
    for (let a = 0; a < pedidos.length; a++) for (let b = a + 1; b < pedidos.length; b++) {
      const [p, q] = [pedidos[a], pedidos[b]], comum = p.m.alvos.find((x) => q.m.alvos.some((y) => idAlvo(x) === idAlvo(y)));
      if (p.anulado || q.anulado || (p.m !== q.m && !comum) || !seOpoem(p.tx, q.tx)) continue;
      const onde = comum ? descreverAlvo(comum, EE).replace(/ \((sem|contando) [^)]*\)/, "") : nomeMin(p.m);
      const r = perguntar("pedidos_opostos", p.m === q.m ? [p.m] : [p.m, q.m], `Dois pedidos opostos para o mesmo lugar (${onde}): “${p.tx.slice(0, 60)}” e “${q.tx.slice(0, 60)}”. Qual vale?`,
        [{ id: "1:" + p.tx.slice(0, 60), rotulo: `“${p.tx.slice(0, 80)}”`, caixa: p.m.caixa }, { id: "2:" + q.tx.slice(0, 60), rotulo: `“${q.tx.slice(0, 80)}”`, caixa: q.m.caixa }], p.m.ponta);
      const perde = r && (r[0] === "1" ? q : p); if (perde) { perde.anulado = true; perde.m.textos.splice(perde.m.textos.indexOf(perde.tx), 1); (perde.m.anulados = perde.m.anulados || []).push(perde.tx); }
    }
    const pct = (x, y) => ({ x: arr1(x), y: arr1(y), x_pct: arr1(x / W * 100), y_pct: arr1(y / H * 100) });
    const saida = itens.map((i) => ({ n: i.ns[0], numeros: i.ns, marcacoes: i.ids, tipo: i.tipo, rotulo: ROT[i.tipo], origem: i.origem, a_mao: !!i.a_mao, cor: i.cor || null, confianca: i.confianca, incerteza_px: i.incerteza_px,
      caixa: refRegiao(i.caixa).caixa, centro: pct((i.caixa.x0 + i.caixa.x1) / 2, (i.caixa.y0 + i.caixa.y1) / 2), ...(i.tipo === "circulo" ? { raio_x: arr1((i.caixa.x1 - i.caixa.x0) / 2), raio_y: arr1((i.caixa.y1 - i.caixa.y0) / 2) } : {}),
      ...(i.ponta ? { ponta: pct(...i.ponta), cauda: pct(...i.cauda), direcao: i.direcao } : {}), ...(i.texto ? { texto: i.texto } : {}), ligado_a: i.ligado_a || null, solto: !!i.solto,
      textos: i.textos, anulados: i.anulados || [], descartada: descartados.has(i), alvos: (i.alvos || []).map((a) => ({ ...a, id: idAlvo(a), descricao: descreverAlvo(a, EE) })) }));
    const abertos = conflitos.filter((c) => !c.resposta);
    return { formato: FORMATO, imagem: { largura: W, altura: H, hash: imagem.hash || null }, estrutura_lida: !semE, itens: saida, conflitos, esclarecidos: usadas, abertos: abertos.length, pronto: !abertos.length };
  }
  function refPonto(p) { return cx4(p[0] - 14, p[1] - 14, p[0] + 14, p[1] + 14); }
  function direcao(dx, dy) { const a = (Math.atan2(-dy, dx) * 180 / Math.PI + 360) % 360; return ["para a direita", "para cima e à direita", "para cima", "para cima e à esquerda", "para a esquerda", "para baixo e à esquerda", "para baixo", "para baixo e à direita"][Math.round(a / 45) % 8]; }

  /** leitura em texto; nunca passa de `max` caracteres e diz quando ficou alguma marcação de fora */
  function paraTexto(l, { max = 3000 } = {}) {
    const xy = (p) => `(${Math.round(p.x)}, ${Math.round(p.y)})`, L = [];
    for (const i of l.itens) {
      if (i.descartada && i.textos.length) { L.push(`Pedido escrito numa marcação que a pessoa tirou da leitura: ${i.textos.map((t) => `“${t}”`).join(" e ")}`); continue; }
      if (i.descartada || i.ligado_a) continue;                    // o texto ligado já sai junto da marca dele
      const onde = i.ponta ? `ponta em ${xy(i.ponta)}, ${i.direcao}` : `de (${Math.round(i.caixa.x0)}, ${Math.round(i.caixa.y0)}) a (${Math.round(i.caixa.x1)}, ${Math.round(i.caixa.y1)})`;
      const alvo = i.alvos.map((a) => a.descricao).join("; ");
      L.push(`${i.n}. ${i.rotulo}${i.texto ? ` “${i.texto}”` : ""}${alvo ? " → " + alvo : ""} · ${onde}${i.textos.length ? ` · pedido: ${i.textos.map((t) => `“${t}”`).join(" e ")}` : ""}`);
    }
    for (const e of l.esclarecidos) L.push(`Esclarecido: ${e.pergunta} Resposta: ${e.resposta}`);
    for (const c of l.conflitos) if (!c.resposta) L.push(`EM ABERTO, não executar: ${c.pergunta}`);
    for (const a of l.avisos || []) L.push(`Atenção: ${a}`);
    const cab = `[Leitura das marcações · tela de ${l.imagem.largura}×${l.imagem.altura} px, medidas a partir do canto superior esquerdo]`; let t = cab, k = 0;
    for (; k < L.length && t.length + L[k].length + 60 <= max; k++) t += "\n" + L[k];
    if (k < L.length) t += `\n(+${L.length - k} item(ns) não couberam aqui)`;
    return t;
  }

  // ---------- leitura só por posições, igual na tela de marcação e na de demandas ----------
  /** o que há na imagem: marcas já desenhadas, traços que parecem marca (possiveis) e a estrutura (tabelas, blocos) */
  function daImagem(px) { const p = lerPrint(px); return { largura: px.width, altura: px.height, print: p.marcas, possiveis: p.finas.map((m) => ({ ...m, da_tela: true })), estrutura: estrutura(px, p) }; }
  const marcasDoPrint = (t, ep) => (ep.ligada ? [...t.print, ...(t.possiveis || []).filter((m) => (ep.aceitas || []).includes(m.id))].filter((m) => !ep.descartadas.includes(m.id)) : []);
  /** fora da leitura: o que parece da própria imagem e a pessoa ainda não aceitou, mais o que ela tirou */
  const foraDoPrint = (t, ep) => (ep.ligada ? [...(t.possiveis || []).filter((m) => !(ep.aceitas || []).includes(m.id) || ep.descartadas.includes(m.id)), ...(t.marcas || t.print).filter((m) => ep.descartadas.includes(m.id))] : []);
  /** nenhuma marca some calada: o que não foi lido é dito na tela e no texto que segue */
  function avisosDoPrint(t, ep) {
    const n = (k, um, varios) => (k === 1 ? "1 " + um : k + " " + varios), o = [];
    if (!ep.ligada && t.print.length) o.push(`a imagem já veio com ${n(t.print.length, "marca desenhada que não foi lida", "marcas desenhadas que não foram lidas")}.`);
    const k = foraDoPrint(t, ep).filter((m) => !ep.descartadas.includes(m.id)).length; if (k) o.push(`${n(k, "traço colorido ficou", "traços coloridos ficaram")} fora da leitura por parecer da própria imagem.`);
    return o;
  }

  const api = { NENHUMA, FORMATO, LIM, ROT, estrutura, lerPrint, daImagem, marcasDoPrint, foraDoPrint, avisosDoPrint, classificar, ler, paraTexto, seOpoem, linhasCitadas, descreverAlvo };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else raiz.LeituraD6 = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
