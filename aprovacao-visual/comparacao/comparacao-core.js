/*
 * Solutions Estúdio · Comparação visual de versões (D6, Demanda nº 20, etapa 5)
 * Núcleo, sem tela:
 *   1. pixels    → compararImagens(atual, proposta): acha as regiões que mudaram e diz o que houve em cada uma
 *                  (adicionado, removido, alterado, deslocado), quando dá para saber só pelos pixels.
 *   2. decisões  → criarComparacao(): rodadas (atual × proposta N), aprovar ou pedir ajuste POR ALTERAÇÃO,
 *                  comentários presos a uma região da tela, histórico das correções entre rodadas, registro encadeado.
 *   3. relatório → relatorio() e relatorioHtml(): antes e depois de cada alteração, decisões, comentários e histórico.
 *
 * Reaproveita do D6: Recusa, SHA-256 da etapa 6 (registro encadeado com sal; FNV só para abrir comparações antigas) e os papéis (revisor, desenvolvedor, leitura) da marcação (etapas 1–3).
 * Funciona no navegador (script clássico) e no Node (module.exports). Sem rede, sem banco, sem dependências externas.
 * REGRA: aprovar uma alteração NÃO autoriza publicação (publicacao_autorizada: false em tudo).
 */
(function (raiz) {
  "use strict";
  const AC = typeof module === "object" && module.exports ? require("../prototipo/aprovacao-core.js") : raiz.AprovacaoCore;
  if (!AC) throw new Error("comparação precisa de prototipo/aprovacao-core.js carregado antes");
  const { Recusa, fnv } = AC;
  // C-3 (parecer D5 4761702): a cadeia nova é SHA-256 (não FNV), começa com um sal aleatório gravado no 1º evento
  // e, ao abrir, o estado (rodadas, decisões, comentários) é conferido contra os eventos do registro.
  const IA = typeof module === "object" && module.exports ? require("../anexos/integridade-anexos.js") : raiz.IntegridadeAnexosD6;
  const sha = (t) => { if (!IA) throw new Recusa(503, "comparação precisa de anexos/integridade-anexos.js (SHA-256)"); return IA.sha256Js(new TextEncoder().encode(t)); };
  function salAleatorio() {
    const b = new Uint8Array(16), c = raiz.crypto || (typeof require === "function" ? require("crypto").webcrypto : null);
    c.getRandomValues(b); return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  }

  const FORMATO = "sol.comparacao/1";
  const TIPOS = ["adicionado", "removido", "alterado", "deslocado", "apontada"];
  const ROTULO_TIPO = { adicionado: "Adicionado", removido: "Removido", alterado: "Alterado", deslocado: "Deslocado", apontada: "Apontada à mão" };
  const ESTADOS = ["pendente", "aprovada", "ajuste"];
  const ROTULO_ESTADO = { pendente: "Pendente", aprovada: "Aprovada (visual)", ajuste: "Ajuste pedido" };
  const ROTULO_CORRECAO = { corrigida_conferir: "Mudou na nova proposta: conferir", desfeita: "Voltou a ficar igual à atual", sem_mudanca: "Não mudou na nova proposta" };
  const PODE = { decidir: ["revisor"], comentar: ["revisor", "desenvolvedor"], apontar: ["revisor", "desenvolvedor"], nova_rodada: ["revisor", "desenvolvedor"] };
  const PADRAO = { limiar: 10, celula: 8, junta: 2, minimoPixels: 6, fundoMax: 0.02, parecidoMax: 14 };

  const copia = (o) => JSON.parse(JSON.stringify(o));
  const ehNum = (n) => typeof n === "number" && Number.isFinite(n);

  // ======================= 1. pixels =======================
  // imagem: { w, h, dados: RGBA (Uint8ClampedArray/Uint8Array/Array) }. Fora da imagem conta como "nada".
  function px(img, x, y) {
    if (x < 0 || y < 0 || x >= img.w || y >= img.h) return null;
    const i = (y * img.w + x) * 4, d = img.dados;
    const a = d[i + 3] / 255; // compõe sobre branco: transparência não vira "diferença" falsa
    return [d[i] * a + 255 * (1 - a), d[i + 1] * a + 255 * (1 - a), d[i + 2] * a + 255 * (1 - a)];
  }
  const dist = (p, q) => (!p || !q ? (p === q ? 0 : 255) : Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), Math.abs(p[2] - q[2])));

  // máscara do que mudou, na área das duas imagens juntas
  function mascara(a, b, { limiar = PADRAO.limiar } = {}) {
    const w = Math.max(a.w, b.w), h = Math.max(a.h, b.h), m = new Uint8Array(w * h);
    let n = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (dist(px(a, x, y), px(b, x, y)) > limiar) { m[y * w + x] = 1; n++; }
    return { w, h, m, n };
  }

  // regiões: grade de células, células próximas viram uma região (junta = distância em células)
  function regioes(msk, { celula = PADRAO.celula, junta = PADRAO.junta, minimoPixels = PADRAO.minimoPixels } = {}) {
    const { w, h, m } = msk, gw = Math.ceil(w / celula), gh = Math.ceil(h / celula), g = new Uint32Array(gw * gh);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) g[((y / celula) | 0) * gw + ((x / celula) | 0)]++;
    const visto = new Uint8Array(gw * gh), saida = [];
    for (let c0 = 0; c0 < g.length; c0++) {
      if (!g[c0] || visto[c0]) continue;
      const fila = [c0]; visto[c0] = 1; let gx0 = gw, gy0 = gh, gx1 = 0, gy1 = 0, cont = 0;
      while (fila.length) {
        const c = fila.pop(), cx = c % gw, cy = (c / gw) | 0; cont += g[c];
        gx0 = Math.min(gx0, cx); gy0 = Math.min(gy0, cy); gx1 = Math.max(gx1, cx); gy1 = Math.max(gy1, cy);
        for (let dy = -junta; dy <= junta; dy++) for (let dx = -junta; dx <= junta; dx++) {
          const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
          const k = ny * gw + nx; if (g[k] && !visto[k]) { visto[k] = 1; fila.push(k); }
        }
      }
      if (cont < minimoPixels) continue;
      // caixa justa nos pixels que mudaram
      let x0 = w, y0 = h, x1 = -1, y1 = -1;
      for (let y = gy0 * celula; y < Math.min(h, (gy1 + 1) * celula); y++) for (let x = gx0 * celula; x < Math.min(w, (gx1 + 1) * celula); x++)
        if (m[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      saida.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, pixels: cont });
    }
    return saida;
  }

  // cor de fundo em volta de uma caixa (a mais comum no anel de 3 px), na imagem dada
  function fundo(img, c) {
    const conta = new Map(); let melhor = null, mx = 0;
    const soma = (x, y) => { const p = px(img, x, y); if (!p) return; const k = p.map((v) => Math.round(v / 8)).join(","); const n = (conta.get(k) || 0) + 1; conta.set(k, n); if (n > mx) { mx = n; melhor = p; } };
    for (let d = 1; d <= 3; d++) {
      for (let x = c.x - d; x <= c.x + c.w - 1 + d; x++) { soma(x, c.y - d); soma(x, c.y + c.h - 1 + d); }
      for (let y = c.y - d; y <= c.y + c.h - 1 + d; y++) { soma(c.x - d, y); soma(c.x + c.w - 1 + d, y); }
    }
    return melhor || [255, 255, 255];
  }
  // o que há de "conteúdo" (diferente do fundo) dentro da caixa numa imagem
  function conteudo(img, c, bg, limiar = PADRAO.limiar) {
    let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1, n = 0;
    for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) {
      const p = px(img, x, y); if (!p) continue;
      if (dist(p, bg) > limiar) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    return { fracao: n / (c.w * c.h), caixa: n ? { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } : null };
  }
  // as duas caixas mostram a mesma coisa? (amostra 16×16 em tons de cinza)
  function parecido(a, ca, b, cb, max = PADRAO.parecidoMax) {
    if (Math.abs(ca.w - cb.w) > Math.max(3, ca.w * 0.08) || Math.abs(ca.h - cb.h) > Math.max(3, ca.h * 0.08)) return false;
    let soma = 0, n = 0;
    for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
      const pa = px(a, Math.round(ca.x + (i + 0.5) * ca.w / 16 - 0.5), Math.round(ca.y + (j + 0.5) * ca.h / 16 - 0.5));
      const pb = px(b, Math.round(cb.x + (i + 0.5) * cb.w / 16 - 0.5), Math.round(cb.y + (j + 0.5) * cb.h / 16 - 0.5));
      if (!pa || !pb) return false;
      soma += Math.abs((pa[0] + pa[1] + pa[2]) - (pb[0] + pb[1] + pb[2])) / 3; n++;
    }
    return soma / n <= max;
  }
  const uniao = (p, q) => { if (!p) return q; if (!q) return p; const x = Math.min(p.x, q.x), y = Math.min(p.y, q.y); return { x, y, w: Math.max(p.x + p.w, q.x + q.w) - x, h: Math.max(p.y + p.h, q.y + q.h) - y }; };
  const area = (c) => (c ? c.w * c.h : 0);
  function sobreposicao(p, q) { // interseção / menor área
    if (!p || !q) return 0;
    const w = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x), h = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y);
    return w > 0 && h > 0 ? (w * h) / Math.min(area(p), area(q)) : 0;
  }

  // compara a atual (a) com a proposta (b) e classifica cada região
  function compararImagens(a, b, opcoes = {}) {
    const o = { ...PADRAO, ...opcoes };
    const msk = mascara(a, b, o), regs = regioes(msk, o), lista = [];
    for (const r of regs) {
      const bgA = fundo(a, r), bgB = fundo(b, r);
      const ca = conteudo(a, r, bgA, o.limiar), cb = conteudo(b, r, bgB, o.limiar);
      const temA = ca.fracao > o.fundoMax, temB = cb.fracao > o.fundoMax;
      let item;
      if (!temA && temB) item = { tipo: "adicionado", antes: null, depois: cb.caixa };
      else if (temA && !temB) item = { tipo: "removido", antes: ca.caixa, depois: null };
      else if (temA && temB && (ca.caixa.x !== cb.caixa.x || ca.caixa.y !== cb.caixa.y) && parecido(a, ca.caixa, b, cb.caixa, o.parecidoMax))
        item = { tipo: "deslocado", antes: ca.caixa, depois: cb.caixa }; // deslocamento curto (as duas posições na mesma região)
      else item = { tipo: "alterado", antes: ca.caixa || r, depois: cb.caixa || r };
      item.regiao = { x: r.x, y: r.y, w: r.w, h: r.h }; item.pixels = r.pixels;
      lista.push(item);
    }
    // deslocamento longo: um "removido" e um "adicionado" com o mesmo conteúdo viram um "deslocado"
    for (const rem of lista.filter((x) => x.tipo === "removido")) {
      const centro = (c) => [c.x + c.w / 2, c.y + c.h / 2], [rx, ry] = centro(rem.antes);
      const par = lista.filter((x) => x.tipo === "adicionado" && !x.usado && parecido(a, rem.antes, b, x.depois, o.parecidoMax))
        .sort((p, q) => Math.hypot(...centro(p.depois).map((v, i) => v - [rx, ry][i])) - Math.hypot(...centro(q.depois).map((v, i) => v - [rx, ry][i])))[0]; // o mais perto
      if (par) { par.usado = true; rem.tipo = "deslocado"; rem.depois = par.depois; rem.regiao = uniao(rem.regiao, par.regiao); rem.pixels += par.pixels; }
    }
    // partes de um mesmo bloco que andaram juntas (mesmo deslocamento, vizinhas) viram uma alteração só
    const desl = lista.filter((x) => x.tipo === "deslocado" && !x.usado);
    for (let i = 0; i < desl.length; i++) for (let j = i + 1; j < desl.length; j++) {
      const p = desl[i], q = desl[j]; if (p.usado || q.usado) continue;
      const mesmo = Math.abs((p.depois.x - p.antes.x) - (q.depois.x - q.antes.x)) <= 2 && Math.abs((p.depois.y - p.antes.y) - (q.depois.y - q.antes.y)) <= 2;
      const perto = sobreposicao({ x: p.antes.x - 24, y: p.antes.y - 24, w: p.antes.w + 48, h: p.antes.h + 48 }, q.antes) > 0;
      if (mesmo && perto) { q.usado = true; p.antes = uniao(p.antes, q.antes); p.depois = uniao(p.depois, q.depois); p.pixels += q.pixels; j = i; } // recomeça: o bloco cresceu
    }
    const final = lista.filter((x) => !x.usado).map((x) => {
      const caixa = uniao(x.antes, x.depois);
      const desl = x.tipo === "deslocado" ? { dx: x.depois.x - x.antes.x, dy: x.depois.y - x.antes.y } : null;
      return { tipo: x.tipo, caixa, antes: x.antes, depois: x.depois, deslocamento: desl, pixels: x.pixels };
    });
    final.sort((p, q) => (Math.abs(p.caixa.y - q.caixa.y) > 12 ? p.caixa.y - q.caixa.y : p.caixa.x - q.caixa.x)); // ordem de leitura
    final.forEach((x, i) => (x.id = "A" + (i + 1)));
    return { largura: msk.w, altura: msk.h, alteradoPct: +(100 * msk.n / (msk.w * msk.h)).toFixed(2), alteracoes: final };
  }

  // ======================= 2. decisões e histórico =======================
  function criarComparacao(semente) {
    const s = copia(semente);
    if (!s.id || !s.titulo) throw new Recusa(400, "comparação sem id ou título");
    if (!s.atual || !s.atual.hash) throw new Recusa(400, "versão atual sem hash");
    s.formato = FORMATO; s.publicacao_autorizada = false;
    s.participantes = s.participantes || {}; s.rodadas = s.rodadas || []; s.comentarios = s.comentarios || []; s.registro = s.registro || [];
    // comparações antigas (etapa 5, cadeia FNV de 8 dígitos) continuam abrindo; as novas são SHA-256 com sal
    if (!s.cadeia) s.cadeia = s.registro.length && /^[0-9a-f]{8}$/.test(String(s.registro[0].hash)) ? "fnv" : "sha256";
    if (s.cadeia === "sha256" && !s.registro.length && !s.sal) s.sal = salAleatorio();
    const ZERO = s.cadeia === "fnv" ? "0".repeat(8) : "0".repeat(64);
    const elo = (ant, ev) => { const t = ant + JSON.stringify([ev.n, ev.por, ev.tipo, ev.dados, ev.em]); return s.cadeia === "fnv" ? fnv(t) : sha(t); };
    let relogio = s.relogio ? Date.parse(s.relogio) : null;
    const agora = () => { if (relogio == null) return new Date().toISOString(); relogio += 1000; return new Date(relogio).toISOString(); };
    let seq = s.registro.length + s.comentarios.length + 1;

    function registrar(por, tipo, dados) {
      const ant = s.registro.length ? s.registro[s.registro.length - 1].hash : ZERO;
      const ev = { n: s.registro.length + 1, por, tipo, dados, em: agora(), anterior: ant };
      ev.hash = elo(ant, ev);
      s.registro.push(ev); return ev;
    }
    function conferirCadeia() {
      let ant = ZERO;
      for (const ev of s.registro) {
        if (!ev || ev.anterior !== ant || ev.hash !== elo(ant, ev)) return { ok: false, quebra: ev ? ev.n : "?" };
        ant = ev.hash;
      }
      const r = conferirEstado();
      if (!r.ok) return { ok: false, quebra: r.quebra, motivo: r.motivo, algoritmo: s.cadeia };
      return { ok: true, eventos: s.registro.length, algoritmo: s.cadeia };
    }
    // o estado guardado tem de ser exatamente o que os eventos do registro contam (quem troca só o estado, ou cola o
    // registro de uma comparação gêmea, é pego aqui)
    function conferirEstado() {
      const R = s.registro, falha = (quebra, motivo) => ({ ok: false, quebra, motivo });
      if (!R.length) return { ok: true };
      const c0 = R[0];
      if (c0.tipo !== "comparacao_criada" || !c0.dados || c0.dados.id !== s.id || c0.dados.atual !== s.atual.hash) return falha(1, "o 1º evento não é a criação desta comparação");
      if (s.cadeia === "sha256" && (!s.sal || c0.dados.sal !== s.sal)) return falha(1, "o sal da comparação não confere com o 1º evento (registro de outra comparação)");
      const rods = R.filter((e) => e.tipo === "rodada");
      if (rods.length !== s.rodadas.length) return falha("rodadas", "número de rodadas diferente do registro");
      for (let i = 0; i < rods.length; i++) {
        const r = s.rodadas[i], e = rods[i].dados;
        if (r.n !== i + 1 || e.n !== r.n || e.proposta !== r.proposta.hash) return falha(rods[i].n, "rodada " + (i + 1) + " não confere com o registro");
      }
      const dec = R.filter((e) => e.tipo === "decidiu");
      const contadas = new Set();
      for (const r of s.rodadas) for (const a of r.alteracoes) {
        const evs = dec.filter((e) => e.dados.rodada === r.n && e.dados.id === a.id);
        evs.forEach((e) => contadas.add(e.n));
        if (evs.length !== (a.decisoes || []).length) return falha("R" + r.n + "/" + a.id, "decisões de " + a.id + " diferentes do registro");
        for (let k = 0; k < evs.length; k++) {
          const d = a.decisoes[k], e = evs[k];
          if (d.por !== e.por || d.decisao !== e.dados.decisao || (d.nota || "") !== (e.dados.nota || "") || d.rodada !== r.n) return falha(e.n, "decisão de " + a.id + " diferente do registro");
        }
        const ult = evs[evs.length - 1];
        const esperado = ult ? (ult.dados.decisao === "aprovar" ? "aprovada" : "ajuste") : null;
        if (esperado && a.estado !== esperado) return falha("R" + r.n + "/" + a.id, "estado de " + a.id + " diferente da última decisão registrada");
        if (!esperado && a.estado !== "pendente") {
          const ant = a.herdada && s.rodadas.find((x) => x.n === a.herdada.rodada), velha = ant && ant.alteracoes.find((x) => x.id === a.herdada.id);
          if (!(a.estado === "aprovada" && velha && velha.estado === "aprovada" && a.herdada.rodada === r.n - 1)) return falha("R" + r.n + "/" + a.id, a.id + " aprovada sem decisão nem herança válida");
        }
      }
      if (contadas.size !== dec.length) return falha("decisões", "há decisões no registro que não estão no estado");
      const com = R.filter((e) => e.tipo === "comentou");
      if (com.length !== s.comentarios.length || s.comentarios.some((c, i) => c.id !== com[i].dados.id || c.autor !== com[i].por || c.rodada !== com[i].dados.rodada))
        return falha("comentários", "comentários diferentes do registro");
      const apo = R.filter((e) => e.tipo === "apontou"), apEst = s.rodadas.flatMap((r) => r.alteracoes.filter((a) => a.tipo === "apontada").map((a) => r.n + ":" + a.id));
      if (apo.map((e) => e.dados.rodada + ":" + e.dados.id).join() !== apEst.join()) return falha("apontadas", "regiões apontadas diferentes do registro");
      return { ok: true };
    }
    function exigir(u, acao) {
      const papel = s.participantes[u];
      if (!papel || !(PODE[acao] || []).includes(papel)) {
        registrar(u || "desconhecido", "recusa", { acao, papel: papel || null });
        throw new Recusa(403, `${u || "?"} (${papel || "sem papel"}) não pode ${acao.replace("_", " ")}`);
      }
    }
    const rodada = () => s.rodadas[s.rodadas.length - 1] || null;
    function caixaValida(c) {
      const r = rodada(), W = r ? r.largura : s.atual.largura, H = r ? r.altura : s.atual.altura;
      if (!c || ![c.x, c.y, c.w, c.h].every(ehNum) || c.w < 4 || c.h < 4) throw new Recusa(400, "região inválida (mínimo 4×4)");
      if (c.x < 0 || c.y < 0 || c.x + c.w > W || c.y + c.h > H) throw new Recusa(400, "região fora da tela");
      return { x: Math.round(c.x), y: Math.round(c.y), w: Math.round(c.w), h: Math.round(c.h) };
    }

    // nova rodada: atual × nova proposta. "entrePropostas" = alterações entre a proposta anterior e esta (para o histórico).
    function novaRodada(u, { proposta, comparacao, entrePropostas = null }) {
      exigir(u, "nova_rodada");
      if (!proposta || !proposta.hash) throw new Recusa(400, "proposta sem hash");
      if (!comparacao || !Array.isArray(comparacao.alteracoes)) throw new Recusa(400, "comparação ausente");
      const ant = rodada();
      if (ant && ant.proposta.hash === proposta.hash) throw new Recusa(409, "é a mesma proposta da rodada " + ant.n);
      if (ant && !entrePropostas) throw new Recusa(400, "falta comparar com a proposta anterior");
      const n = s.rodadas.length + 1;
      const mudouEntre = (c) => (entrePropostas ? entrePropostas.alteracoes.some((e) => sobreposicao(e.caixa, c) > 0.2) : true);
      const alteracoes = comparacao.alteracoes.map((x) => ({ ...copia(x), estado: "pendente", decisoes: [], herdada: null }));
      const correcoes = [];
      if (ant) {
        for (const nova of alteracoes) {
          const velha = ant.alteracoes.find((v) => v.tipo !== "apontada" && sobreposicao(v.caixa, nova.caixa) > 0.3);
          if (!velha) continue;
          nova.anterior = velha.id;
          // aprovada e não mexida na nova proposta: continua aprovada (com origem)
          if (velha.estado === "aprovada" && !mudouEntre(nova.caixa)) { nova.estado = "aprovada"; nova.herdada = { rodada: ant.n, id: velha.id }; }
        }
        for (const velha of ant.alteracoes.filter((v) => v.estado === "ajuste")) {
          const nova = alteracoes.find((x) => x.anterior === velha.id);
          const situacao = !nova ? "desfeita" : mudouEntre(nova.caixa) ? "corrigida_conferir" : "sem_mudanca";
          correcoes.push({ id_anterior: velha.id, id_novo: nova ? nova.id : null, caixa: velha.caixa, pedido: velha.decisoes.filter((d) => d.decisao === "ajustar").pop()?.nota || "", situacao });
        }
      }
      const r = { n, proposta: copia(proposta), largura: comparacao.largura, altura: comparacao.altura, alteradoPct: comparacao.alteradoPct, alteracoes, correcoes, por: u, em: agora() };
      s.rodadas.push(r);
      registrar(u, "rodada", { n, proposta: proposta.hash, alteracoes: alteracoes.length, correcoes: correcoes.map((c) => c.id_anterior + ":" + c.situacao) });
      return r;
    }
    // a decisão fica presa à versão analisada: hash da atual e da proposta que a pessoa estava vendo
    function decidir(u, id, decisao, { nota = "", rodada: nr, versao } = {}) {
      exigir(u, "decidir");
      const r = rodada(); if (!r) throw new Recusa(409, "sem rodada");
      if (nr && nr !== r.n) throw new Recusa(409, "a rodada " + nr + " já foi substituída; decida na rodada " + r.n);
      if (!versao || !versao.atual || !versao.proposta) throw new Recusa(400, "decisão sem a versão analisada (hash da atual e da proposta)");
      if (versao.atual !== s.atual.hash || versao.proposta !== r.proposta.hash) throw new Recusa(409, "a versão analisada não é a desta rodada: recarregue a comparação");
      const a = r.alteracoes.find((x) => x.id === id); if (!a) throw new Recusa(404, "alteração inexistente: " + id);
      if (!["aprovar", "ajustar"].includes(decisao)) throw new Recusa(400, "decisão inválida: " + decisao);
      nota = String(nota || "").trim();
      if (decisao === "ajustar" && !nota) throw new Recusa(400, "diga o ajuste que precisa");
      a.estado = decisao === "aprovar" ? "aprovada" : "ajuste"; a.herdada = null;
      const d = { por: u, decisao, nota, em: agora(), rodada: r.n, versao: { atual: s.atual.hash, proposta: r.proposta.hash, projeto: s.projeto || "", versao_projeto: s.versao || "" }, publicacao_autorizada: false };
      a.decisoes.push(d);
      registrar(u, "decidiu", { rodada: r.n, id, decisao, nota, atual: s.atual.hash, proposta: r.proposta.hash });
      return d;
    }
    function comentar(u, { texto, caixa, alteracao = null }) {
      exigir(u, "comentar");
      const r = rodada(); if (!r) throw new Recusa(409, "sem rodada");
      texto = String(texto || "").trim(); if (!texto) throw new Recusa(400, "comentário vazio");
      if (texto.length > 2000) throw new Recusa(400, "comentário longo demais (máx. 2000)");
      const c = caixaValida(caixa);
      if (alteracao && !r.alteracoes.some((x) => x.id === alteracao)) throw new Recusa(404, "alteração inexistente: " + alteracao);
      const vinc = alteracao || (r.alteracoes.find((x) => sobreposicao(x.caixa, c) > 0.5) || {}).id || null;
      const cm = { id: "C" + seq++, rodada: r.n, autor: u, texto, caixa: c, alteracao: vinc, em: agora() };
      s.comentarios.push(cm);
      registrar(u, "comentou", { id: cm.id, rodada: r.n, caixa: c, alteracao: vinc });
      return cm;
    }
    // quando a detecção automática não pegou algo, a pessoa aponta a região
    function apontar(u, { caixa, nota = "" }) {
      exigir(u, "apontar");
      const r = rodada(); if (!r) throw new Recusa(409, "sem rodada");
      const c = caixaValida(caixa), id = "M" + (r.alteracoes.filter((x) => x.tipo === "apontada").length + 1);
      const a = { id, tipo: "apontada", caixa: c, antes: c, depois: c, deslocamento: null, pixels: 0, estado: "pendente", decisoes: [], herdada: null, nota: String(nota).trim(), por: u };
      r.alteracoes.push(a);
      registrar(u, "apontou", { rodada: r.n, id, caixa: c });
      return a;
    }
    function resumo(nr) {
      const r = nr ? s.rodadas.find((x) => x.n === nr) : rodada(); if (!r) return null;
      const t = { rodada: r.n, total: r.alteracoes.length, pendente: 0, aprovada: 0, ajuste: 0, por_tipo: {} };
      for (const a of r.alteracoes) { t[a.estado]++; t.por_tipo[a.tipo] = (t.por_tipo[a.tipo] || 0) + 1; }
      t.tudo_decidido = t.total > 0 && t.pendente === 0; t.tudo_aprovado = t.total > 0 && t.aprovada === t.total;
      return t;
    }
    function relatorio() {
      return { formato: FORMATO, tipo: "relatorio_antes_depois", id: s.id, titulo: s.titulo, projeto: s.projeto || "", versao: s.versao || "", modo: s.modo || "real",
        atual: copia(s.atual), rodadas: copia(s.rodadas), comentarios: copia(s.comentarios), resumo: resumo(), cadeia: conferirCadeia(),
        ultimo_evento: s.registro.length ? s.registro[s.registro.length - 1].hash : null, publicacao_autorizada: false };
    }
    function publicar() { throw new Recusa(423, "aprovação visual não autoriza publicação"); }
    if (!s.registro.length) registrar(s.criado_por || "sistema", "comparacao_criada", s.cadeia === "sha256" ? { id: s.id, atual: s.atual.hash, sal: s.sal } : { id: s.id, atual: s.atual.hash });
    return {
      get estado() { return s; }, rodada, resumo, relatorio, novaRodada, decidir, comentar, apontar, publicar, conferirCadeia,
      pode: (u, acao) => !!s.participantes[u] && (PODE[acao] || []).includes(s.participantes[u]),
      exportar: () => copia(s),
    };
  }
  function abrirComparacao(salva) {
    const c = criarComparacao(salva), k = c.conferirCadeia();
    if (!k.ok) throw new Recusa(422, "registro adulterado no evento " + k.quebra + (k.motivo ? ": " + k.motivo : ""));
    return c;
  }

  // ======================= 3. relatório em HTML (para imprimir ou salvar) =======================
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const imgSegura = (u) => (typeof u === "string" && /^data:image\/(png|jpeg|webp|svg\+xml)[;,]/.test(u) ? u : "");
  // imagens: { atual, rodadas: { [n]: { proposta, recortes: { [id]: { antes, depois } } } } } (data URLs)
  function relatorioHtml(rel, imagens = {}, { nomes = {} } = {}) {
    const nome = (u) => esc(nomes[u] || u);
    const quando = (t) => esc(String(t || "").replace("T", " ").slice(0, 16));
    const ult = rel.rodadas[rel.rodadas.length - 1];
    const fig = (src, leg) => (imgSegura(src) ? `<figure><img src="${imgSegura(src)}" alt="${esc(leg)}"><figcaption>${esc(leg)}</figcaption></figure>` : `<figure class="vazio"><div>—</div><figcaption>${esc(leg)}</figcaption></figure>`);
    let h = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Relatório antes e depois · ${esc(rel.titulo)}</title>
<style>body{font:14px/1.5 "Segoe UI",Inter,Arial,sans-serif;color:#0f1b33;margin:0;background:#eef2f8}header{background:linear-gradient(90deg,#061433,#0a2a6b 55%,#0d4bd1);color:#fff;padding:18px 24px}
header h1{margin:0;font-size:20px}header p{margin:4px 0 0;opacity:.85}main{max-width:1100px;margin:0 auto;padding:18px}section{background:#fff;border:1px solid #dbe3f2;border-radius:16px;padding:16px;margin:0 0 14px;break-inside:avoid}
h2{font-size:16px;margin:0 0 10px}.par{display:grid;grid-template-columns:1fr 1fr;gap:12px}figure{margin:0}figure img{width:100%;border:1px solid #dbe3f2;border-radius:10px;background:#f4f7fd}figure.vazio div{height:80px;display:grid;place-items:center;border:1px dashed #dbe3f2;border-radius:10px;color:#8a97b2}
figcaption{font-size:12px;color:#5a6b8c;margin-top:4px}.selo{display:inline-block;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:700}.aprovada{background:#e3f7ec;color:#11894b}.ajuste{background:#fff3dd;color:#a35c00}.pendente{background:#eef2f8;color:#5a6b8c}
.tipo{background:#e4edff;color:#2f6bff}.hash{font:11px/1.4 Consolas,monospace;color:#5a6b8c;word-break:break-all}.aviso{background:#fff3dd;color:#6b4300;border-radius:12px;padding:10px 12px}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:6px 8px;border-bottom:1px solid #eef2f8;font-size:13px}
@media print{body{background:#fff}section{border-color:#ccc}header{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body>
<header><h1>Relatório antes e depois · ${esc(rel.titulo)}</h1><p>${esc(rel.projeto)}${rel.versao ? " v" + esc(rel.versao) : ""} · ${esc(rel.id)} · rodada ${ult ? ult.n : 0}${rel.modo === "demonstracao" ? " · demonstração com dados fictícios" : ""}</p></header><main>
<section><p class="aviso"><b>Aprovação visual não autoriza publicação.</b> Publicar continua sendo decisão do Renato, fora desta tela. publicacao_autorizada: false.</p>`;
    h += `<p class="hash">Atual: ${esc(rel.atual.rotulo)} · ${esc(rel.atual.hash)}${ult ? `<br>Proposta da rodada ${ult.n}: ${esc(ult.proposta.rotulo)} · ${esc(ult.proposta.hash)}` : ""}</p>`;
    if (rel.resumo) h += `<table><tr><th>Alterações</th><th>Aprovadas</th><th>Ajustes pedidos</th><th>Pendentes</th><th>Registro</th></tr><tr><td>${rel.resumo.total}</td><td>${rel.resumo.aprovada}</td><td>${rel.resumo.ajuste}</td><td>${rel.resumo.pendente}</td><td>${rel.cadeia.ok ? "íntegro (" + rel.cadeia.eventos + " eventos)" : "ADULTERADO no evento " + esc(rel.cadeia.quebra)}</td></tr></table>`;
    h += `</section>`;
    if (ult) {
      const im = (imagens.rodadas || {})[ult.n] || {};
      h += `<section><h2>Tela inteira · ${esc(rel.atual.rotulo)} → ${esc(ult.proposta.rotulo)}</h2><div class="par">${fig(imagens.atual, "Antes · " + rel.atual.rotulo)}${fig(im.proposta, "Depois · " + ult.proposta.rotulo)}</div></section>`;
      for (const a of ult.alteracoes) {
        const rc = (im.recortes || {})[a.id] || {}, dec = a.decisoes[a.decisoes.length - 1];
        const coms = rel.comentarios.filter((c) => c.rodada === ult.n && c.alteracao === a.id);
        h += `<section><h2>${esc(a.id)} · <span class="selo tipo">${esc(ROTULO_TIPO[a.tipo] || a.tipo)}</span> <span class="selo ${esc(a.estado)}">${esc(ROTULO_ESTADO[a.estado])}</span></h2>
<div class="par">${fig(rc.antes, "Antes")}${fig(rc.depois, "Depois")}</div>`;
        if (a.deslocamento) h += `<p>Deslocado ${esc(a.deslocamento.dx)} px na horizontal e ${esc(a.deslocamento.dy)} px na vertical.</p>`;
        if (a.nota) h += `<p>Nota: ${esc(a.nota)}</p>`;
        if (dec) h += `<p>Decisão: <b>${dec.decisao === "aprovar" ? "aprovada" : "ajuste pedido"}</b> por ${nome(dec.por)} em ${quando(dec.em)}${dec.nota ? " · “" + esc(dec.nota) + "”" : ""}</p>` +
          (dec.versao ? `<p class="hash">Versão analisada: atual ${esc(dec.versao.atual)} · proposta ${esc(dec.versao.proposta)}</p>` : "");
        else if (a.herdada) h += `<p>Aprovada na rodada ${esc(a.herdada.rodada)} (${esc(a.herdada.id)}) e não mudou depois.</p>`;
        for (const c of coms) h += `<p>💬 ${nome(c.autor)}: ${esc(c.texto)}</p>`;
        h += `</section>`;
      }
      const soltos = rel.comentarios.filter((c) => c.rodada === ult.n && !c.alteracao);
      if (soltos.length) h += `<section><h2>Comentários em outras regiões</h2>${soltos.map((c) => `<p>💬 ${nome(c.autor)} (região ${c.caixa.x},${c.caixa.y} · ${c.caixa.w}×${c.caixa.h}): ${esc(c.texto)}</p>`).join("")}</section>`;
    }
    if (rel.rodadas.length > 1 || rel.rodadas.some((r) => r.correcoes.length)) {
      h += `<section><h2>Histórico das correções</h2><table><tr><th>Rodada</th><th>Proposta</th><th>Alterações</th><th>Correções conferidas</th></tr>`;
      for (const r of rel.rodadas) h += `<tr><td>${r.n}</td><td>${esc(r.proposta.rotulo)}</td><td>${r.alteracoes.length}</td><td>${r.correcoes.map((c) => `${esc(c.id_anterior)}: ${esc(ROTULO_CORRECAO[c.situacao])}${c.pedido ? " (pedido: “" + esc(c.pedido) + "”)" : ""}`).join("<br>") || "—"}</td></tr>`;
      h += `</table></section>`;
    }
    return h + `</main></body></html>`;
  }

  const api = { FORMATO, TIPOS, ROTULO_TIPO, ESTADOS, ROTULO_ESTADO, ROTULO_CORRECAO, PODE, PADRAO, PUBLICACAO_LIGADA: false, Recusa,
    mascara, regioes, fundo, conteudo, parecido, sobreposicao, uniao, compararImagens, criarComparacao, abrirComparacao, relatorioHtml };
  if (typeof module === "object" && module.exports) module.exports = api; else raiz.ComparacaoCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
