/*
 * Editor de vídeo (laboratório) · núcleo sem tela. ORD-20261230-L34WSDND.
 * Tudo em segundos do vídeo ORIGINAL. O vídeo nunca é alterado: o projeto só guarda o que cortar, onde congelar e o que desenhar.
 *   cortes      [{id, ini, fim}]            pedaços retirados
 *   trechos     [{id, nome, ini, fim}]      pedaços salvos, para exportar um a um
 *   congelados  [{id, t, dur}]              a imagem para em t durante dur segundos
 *   marcas      [{id, tipo, cor, esp, pts:[[x,y]...] (0 a 1), ini, fim, texto?}]
 */
(function (raiz) {
  "use strict";
  const EPS = 0.02, MIN = 0.05, ALTURA_REF = 720;
  const TIPOS = ["livre", "realce", "linha", "seta", "ret", "elipse", "texto"];
  const LIMITES = { itens: 500, pontos: 5000, texto: 500, nome: 80, congelar: 60, projeto: 5 * 1024 * 1024 };
  const num = (v) => typeof v === "number" && Number.isFinite(v);
  const lim = (v, a, b) => Math.min(b, Math.max(a, v));
  let contador = 0;
  const novoId = (p) => p + Date.now().toString(36) + (contador++).toString(36);
  const vazio = () => ({ cortes: [], trechos: [], congelados: [], marcas: [] });

  // ---- intervalos ----
  function unir(lista, dur) {
    const l = lista.map((c) => ({ id: c.id, ini: lim(c.ini, 0, dur), fim: lim(c.fim, 0, dur) })).filter((c) => c.fim - c.ini > 1e-6).sort((a, b) => a.ini - b.ini);
    const r = [];
    for (const c of l) { const u = r[r.length - 1]; if (u && c.ini <= u.fim + 1e-6) u.fim = Math.max(u.fim, c.fim); else r.push(c); }
    return r;
  }
  function mantidos(cortes, ini, fim) {
    const r = []; let a = ini;
    for (const c of unir(cortes, Infinity)) { if (c.fim <= ini || c.ini >= fim) continue; if (c.ini > a) r.push({ ini: a, fim: c.ini }); a = Math.max(a, c.fim); }
    if (a < fim) r.push({ ini: a, fim });
    return r.filter((x) => x.fim - x.ini > 1e-3);
  }
  const retirar = (p, ini, fim, dur) => ({ ...p, cortes: unir([...p.cortes, { id: novoId("c"), ini, fim }], dur) });
  const manterSo = (p, ini, fim, dur) => ({ ...p, cortes: unir([...p.cortes, { id: novoId("c"), ini: 0, fim: ini }, { id: novoId("c"), ini: fim, fim: dur }], dur) });
  const corteEm = (p, t) => p.cortes.find((c) => t >= c.ini - 1e-6 && t < c.fim - 1e-6) || null;

  // ---- roteiro: a ordem exata do que a exportação grava ----
  function roteiro(p, ini, fim) {
    const passos = [], usados = new Set(), cong = [...p.congelados].sort((a, b) => a.t - b.t);
    for (const m of mantidos(p.cortes, ini, fim)) {
      let a = m.ini;
      for (const c of cong) {
        if (usados.has(c.id) || c.t < m.ini - 1e-6 || c.t > m.fim + 1e-6) continue;
        usados.add(c.id);
        if (c.t - a > 1e-3) passos.push({ tipo: "video", de: a, ate: c.t });
        passos.push({ tipo: "parado", t: c.t, dur: c.dur }); a = Math.max(a, c.t);
      }
      if (m.fim - a > 1e-3) passos.push({ tipo: "video", de: a, ate: m.fim });
    }
    return passos;
  }
  const duracaoRoteiro = (passos) => passos.reduce((s, x) => s + (x.tipo === "video" ? x.ate - x.de : x.dur), 0);

  // ---- prévia: o que fazer quando o tempo andou de "antes" para "agora" ----
  function avaliar(p, antes, agora, dur) {
    const cruzados = p.congelados.filter((c) => c.t > antes && c.t <= agora + 1e-6 && !p.cortes.some((k) => c.t > k.ini + 1e-6 && c.t < k.fim - 1e-6)).sort((a, b) => a.t - b.t);
    const corte = corteEm(p, agora);
    if (cruzados.length && (!corte || cruzados[0].t <= corte.ini + 1e-6)) return { acao: "congelar", t: cruzados[0].t, dur: cruzados[0].dur, id: cruzados[0].id };
    if (corte) return corte.fim >= dur - 1e-3 ? { acao: "fim", t: corte.ini } : { acao: "pular", t: corte.fim };
    return { acao: "seguir" };
  }

  // ---- marcações ----
  const ativa = (m, t) => t >= m.ini - EPS && t <= m.fim + EPS;
  const fonteTexto = (m, h) => `bold ${Math.max(6, m.esp * 5 * h / ALTURA_REF)}px "Segoe UI", Arial, sans-serif`;
  const linhas = (m) => String(m.texto || "").split("\n");
  function desenharMarca(g, m, w, h) {
    const e = Math.max(1, m.esp * h / ALTURA_REF), P = m.pts.map(([x, y]) => [x * w, y * h]);
    g.save(); g.strokeStyle = g.fillStyle = m.cor; g.lineWidth = e; g.lineCap = "round"; g.lineJoin = "round";
    const [a, b = a] = P;
    if (m.tipo === "livre" || m.tipo === "realce") {
      if (m.tipo === "realce") { g.globalAlpha = 0.4; g.lineWidth = e * 4; }
      g.beginPath(); g.moveTo(...a);
      if (P.length === 1) g.lineTo(a[0] + 0.01, a[1]);
      for (let i = 1; i < P.length - 1; i++) g.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2);
      if (P.length > 1) g.lineTo(...P[P.length - 1]);
      g.stroke();
    } else if (m.tipo === "linha" || m.tipo === "seta") {
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), comp = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const cab = m.tipo === "seta" ? Math.min(comp, e * 4.5) : 0;
      g.beginPath(); g.moveTo(...a); g.lineTo(b[0] - Math.cos(ang) * cab * 0.8, b[1] - Math.sin(ang) * cab * 0.8); g.stroke();
      if (cab) { g.beginPath(); g.moveTo(...b); for (const s of [-1, 1]) g.lineTo(b[0] - Math.cos(ang + s * 0.45) * cab, b[1] - Math.sin(ang + s * 0.45) * cab); g.closePath(); g.fill(); }
    } else if (m.tipo === "ret") {
      g.strokeRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
    } else if (m.tipo === "elipse") {
      g.beginPath(); g.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) / 2, Math.abs(b[1] - a[1]) / 2, 0, 0, Math.PI * 2); g.stroke();
    } else if (m.tipo === "texto") {
      g.font = fonteTexto(m, h); g.textBaseline = "top"; const alt = m.esp * 6 * h / ALTURA_REF;
      g.lineWidth = Math.max(2, alt / 9); g.strokeStyle = /^#(f|e|d|c)/i.test(m.cor) ? "rgba(0,0,0,.75)" : "rgba(255,255,255,.85)";
      linhas(m).forEach((l, i) => { g.strokeText(l, a[0], a[1] + i * alt); g.fillText(l, a[0], a[1] + i * alt); });
    }
    g.restore();
  }
  const desenhar = (g, marcas, w, h, t) => { for (const m of marcas) if (ativa(m, t)) desenharMarca(g, m, w, h); };
  function caixa(m, w, h) {
    const xs = m.pts.map((p) => p[0] * w), ys = m.pts.map((p) => p[1] * h);
    if (m.tipo === "texto") { const l = linhas(m), alt = m.esp * 6 * h / ALTURA_REF; return { x: xs[0], y: ys[0], w: Math.max(...l.map((s) => s.length), 1) * alt * 0.5, h: l.length * alt }; }
    const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }
  function distSeg(x, y, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], q = dx * dx + dy * dy, k = q ? lim(((x - a[0]) * dx + (y - a[1]) * dy) / q, 0, 1) : 0;
    return Math.hypot(x - a[0] - k * dx, y - a[1] - k * dy);
  }
  // x,y em pixels da área; folga maior serve para o dedo
  function acertou(m, x, y, w, h, folga) {
    const f = (folga || 8) + m.esp * h / ALTURA_REF / 2, c = caixa(m, w, h), P = m.pts.map((p) => [p[0] * w, p[1] * h]);
    if (m.tipo === "texto") return x >= c.x - f && x <= c.x + c.w + f && y >= c.y - f && y <= c.y + c.h + f;
    if (m.tipo === "ret") { const q = [[c.x, c.y], [c.x + c.w, c.y], [c.x + c.w, c.y + c.h], [c.x, c.y + c.h]]; return q.some((a, i) => distSeg(x, y, a, q[(i + 1) % 4]) <= f); }
    if (m.tipo === "elipse") {
      const cx = c.x + c.w / 2, cy = c.y + c.h / 2; let ant = [cx + c.w / 2, cy];
      for (let i = 1; i <= 40; i++) { const q = [cx + Math.cos(i * Math.PI / 20) * c.w / 2, cy + Math.sin(i * Math.PI / 20) * c.h / 2]; if (distSeg(x, y, ant, q) <= f) return true; ant = q; }
      return false;
    }
    if (P.length === 1) return Math.hypot(x - P[0][0], y - P[0][1]) <= f;
    for (let i = 1; i < P.length; i++) if (distSeg(x, y, P[i - 1], P[i]) <= f) return true;
    return false;
  }
  const acharMarca = (marcas, t, x, y, w, h, folga) => { for (let i = marcas.length - 1; i >= 0; i--) if (ativa(marcas[i], t) && acertou(marcas[i], x, y, w, h, folga)) return marcas[i]; return null; };
  function mover(m, dx, dy) {   // sem deixar a marca sair do quadro
    const xs = m.pts.map((p) => p[0]), ys = m.pts.map((p) => p[1]);
    const x = lim(dx, -Math.min(...xs), 1 - Math.max(...xs)), y = lim(dy, -Math.min(...ys), 1 - Math.max(...ys));
    return { ...m, pts: m.pts.map((p) => [p[0] + x, p[1] + y]) };
  }

  // ---- links ----
  const SEM_ARQUIVO = [[/(^|\.)vimeo\.com$/, "Vimeo"], [/(^|\.)(drive|docs)\.google\.com$/, "Google Drive"], [/(^|\.)instagram\.com$/, "Instagram"], [/(^|\.)tiktok\.com$/, "TikTok"], [/(^|\.)(facebook\.com|fb\.watch)$/, "Facebook"], [/(^|\.)(x|twitter)\.com$/, "X"]];
  function interpretarLink(texto) {
    const s = String(texto || "").trim(); if (!s) return { erro: "Cole o link do vídeo." };
    let u; try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : "https://" + s); } catch { return { erro: "Isto não parece um link." }; }
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".") && u.hostname !== "localhost") return { erro: "Use um link que comece com https://" };
    if (u.username || u.password) return { erro: "O link tem usuário ou senha. Use um link sem credencial." };
    const h = u.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
    if (h === "youtu.be" || h === "youtube.com" || h === "youtube-nocookie.com") {
      const id = h === "youtu.be" ? u.pathname.slice(1).split("/")[0] : u.searchParams.get("v") || (u.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/]+)/) || [])[1];
      return /^[A-Za-z0-9_-]{11}$/.test(id || "") ? { tipo: "youtube", id, url: "https://www.youtube.com/watch?v=" + id } : { erro: "Este link do YouTube não é de um vídeo." };
    }
    const site = SEM_ARQUIVO.find(([re]) => re.test(u.hostname.toLowerCase()));
    if (site) return { erro: `O ${site[1]} não entrega o arquivo do vídeo pelo link. Baixe o vídeo e use "Abrir arquivo".` };
    return { tipo: "link", url: u.href };
  }

  // ---- projeto (.json): o que vem de fora é conferido campo a campo ----
  function limpar(d, dur) {
    const D = num(dur) && dur > 0 ? dur : Infinity, lista = (x) => Array.isArray(x) ? x.slice(0, LIMITES.itens) : [], id = (p) => novoId(p);
    const faixa = (x) => x && num(x.ini) && num(x.fim) && x.fim >= x.ini && x.ini >= 0 && x.ini <= D;
    const r = vazio();
    r.cortes = unir(lista(d.cortes).filter(faixa).map((c) => ({ id: id("c"), ini: c.ini, fim: c.fim })), D);
    r.trechos = lista(d.trechos).filter((x) => faixa(x) && Math.min(x.fim, D) - x.ini >= MIN).map((x) => ({ id: id("t"), nome: String(x.nome || "Trecho").slice(0, LIMITES.nome), ini: x.ini, fim: Math.min(x.fim, D) }));
    r.congelados = lista(d.congelados).filter((x) => x && num(x.t) && num(x.dur) && x.t >= 0 && x.t <= D && x.dur > 0).map((x) => ({ id: id("g"), t: x.t, dur: lim(x.dur, 0.1, LIMITES.congelar) }));
    r.marcas = lista(d.marcas).filter((m) => faixa(m) && TIPOS.includes(m.tipo) && /^#[0-9a-f]{6}$/i.test(m.cor) && num(m.esp) && Array.isArray(m.pts) && m.pts.length && m.pts.length <= LIMITES.pontos && m.pts.every((p) => Array.isArray(p) && num(p[0]) && num(p[1])))
      .filter((m) => !["linha", "seta", "ret", "elipse"].includes(m.tipo) || m.pts.length === 2)
      .map((m) => ({ id: id("m"), tipo: m.tipo, cor: m.cor, esp: lim(m.esp, 1, 40), pts: m.pts.map((p) => [lim(p[0], 0, 1), lim(p[1], 0, 1)]), ini: m.ini, fim: Math.min(m.fim, D), ...(m.tipo === "texto" ? { texto: String(m.texto || "").slice(0, LIMITES.texto) } : {}) }));
    return r;
  }
  function lerProjeto(texto, dur) {
    if (texto.length > LIMITES.projeto) throw new Error("O arquivo é grande demais para ser um projeto do editor.");
    let d; try { d = JSON.parse(texto); } catch { throw new Error("O arquivo não é um projeto do editor."); }
    if (!d || d.formato !== "solutions-editor-video" || d.versao !== 1) throw new Error("O arquivo não é um projeto do editor.");
    const f = d.fonte || {};
    return { fonte: { tipo: f.tipo, nome: String(f.nome || "").slice(0, 200), url: typeof f.url === "string" ? f.url : null, duracao: num(f.duracao) ? f.duracao : null }, edicao: limpar(d.edicao || {}, dur) };
  }
  const gravarProjeto = (fonte, edicao) => JSON.stringify({ formato: "solutions-editor-video", versao: 1, fonte: { tipo: fonte.tipo, nome: fonte.nome, url: fonte.url || null, duracao: fonte.duracao }, edicao }, null, 1);

  // ---- textos ----
  function relogio(t) { const d = Math.max(0, Math.round((num(t) ? t : 0) * 10)), h = Math.floor(d / 36000), m = Math.floor(d / 600) % 60, s = Math.floor(d / 10) % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0") + "," + d % 10; }
  function lerTempo(s) {   // "1:02,5" ou "62.5"
    const p = String(s).trim().replace(",", ".").split(":"); if (!p.length || p.length > 3 || p.some((x, i) => !(i === p.length - 1 ? /^\d+(\.\d+)?$/ : /^\d+$/).test(x))) return null;
    return p.reduce((a, x) => a * 60 + Number(x), 0);
  }
  // nome do arquivo no fim do link; "%" solto (100%.webm) não é código válido: fica o nome como veio, sem travar a abertura
  const nomeDoLink = (url) => { let n = ""; try { n = new URL(url).pathname.split("/").pop(); n = decodeURIComponent(n); } catch { /* mantém o nome sem decodificar */ } return (n || "video").slice(0, 200); };
  const nomeArquivo = (s) => (String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\.[a-z0-9]{2,4}$/i, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase().slice(0, 60)) || "video";

  // ---- WebM do navegador sai sem a duração no cabeçalho (o player mostra tempo infinito): escreve a duração ----
  function duracaoWebm(b, ms) {
    const id = (p) => { let n = 1, k = 0x80; while (n <= 4 && !(b[p] & k)) { n++; k >>= 1; } if (n > 4) return null; let v = 0; for (let i = 0; i < n; i++) v = v * 256 + b[p + i]; return { v, n }; };
    const tam = (p) => { let n = 1, k = 0x80; while (n <= 8 && !(b[p] & k)) { n++; k >>= 1; } if (n > 8) return null; let v = b[p] & (k - 1), cheio = v === k - 1; for (let i = 1; i < n; i++) { v = v * 256 + b[p + i]; if (b[p + i] !== 255) cheio = false; } return { v, n, aberto: cheio }; };
    const elem = (p) => { const i = id(p); if (!i) return null; const s = tam(p + i.n); return s && { id: i.v, pTam: p + i.n, nTam: s.n, ini: p + i.n + s.n, tam: s.v, aberto: s.aberto }; };
    const cab = elem(0); if (!cab || cab.id !== 0x1A45DFA3) return b;
    const seg = elem(cab.ini + cab.tam); if (!seg || seg.id !== 0x18538067) return b;
    let p = seg.ini, info = null;
    while (p < b.length) { const e = elem(p); if (!e || e.aberto || e.id === 0x1F43B675) break; if (e.id === 0x114D9B74) return b; if (e.id === 0x1549A966) { info = e; break; } p = e.ini + e.tam; }
    if (!info) return b;
    let escala = 1e6; const val = new Uint8Array(8);
    for (p = info.ini; p < info.ini + info.tam;) {
      const e = elem(p); if (!e) return b;
      if (e.id === 0x2AD7B1) { escala = 0; for (let i = 0; i < e.tam; i++) escala = escala * 256 + b[e.ini + i]; }
      if (e.id === 0x4489) { const v = new DataView(b.buffer, b.byteOffset + e.ini, e.tam), r = b.slice(), w = new DataView(r.buffer, e.ini, e.tam); if ((e.tam === 4 ? v.getFloat32(0) : v.getFloat64(0)) > 0) return b; e.tam === 4 ? w.setFloat32(0, ms * 1e6 / escala) : w.setFloat64(0, ms * 1e6 / escala); return r; }
      p = e.ini + e.tam;
    }
    if (!seg.aberto || !escala) return b;
    new DataView(val.buffer).setFloat64(0, ms * 1e6 / escala);
    const novo = info.tam + 11, t8 = new Uint8Array(8); t8[0] = 1; for (let i = 7, v = novo; i > 0; i--) { t8[i] = v % 256; v = Math.floor(v / 256); }
    const partes = [b.subarray(0, info.pTam), t8, b.subarray(info.ini, info.ini + info.tam), Uint8Array.of(0x44, 0x89, 0x88), val, b.subarray(info.ini + info.tam)];
    const r = new Uint8Array(partes.reduce((s, x) => s + x.length, 0)); let q = 0; for (const x of partes) { r.set(x, q); q += x.length; }
    return r;
  }

  const API = { EPS, MIN, TIPOS, LIMITES, lim, novoId, vazio, unir, mantidos, retirar, manterSo, corteEm, roteiro, duracaoRoteiro, avaliar, ativa, desenhar, desenharMarca, caixa, acertou, acharMarca, mover, interpretarLink, limpar, lerProjeto, gravarProjeto, relogio, lerTempo, nomeDoLink, nomeArquivo, duracaoWebm };
  raiz.EditorVideoCore = API;
  if (typeof module === "object" && module.exports) module.exports = API;
})(typeof window === "object" ? window : globalThis);
