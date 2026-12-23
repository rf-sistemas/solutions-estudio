/*
 * Solutions Estúdio · Prévia e aprovação visual (D6, Demanda nº 20)
 * Núcleo das regras: versões imutáveis, marcações com desfazer/refazer, comentários,
 * decisões (aprovar / solicitar ajustes / rejeitar), envio da imagem marcada,
 * volta à versão anterior e registro encadeado (autoria e histórico).
 *
 * Funciona no navegador (script clássico, abre por file://) e no Node (module.exports).
 * Sem dependências, sem rede, sem banco. Só dados fictícios.
 *
 * REGRA: aprovação visual NÃO autoriza publicação. PUBLICACAO_LIGADA é sempre false
 * e todo pacote de integração sai com publicacao_autorizada: false.
 */
(function (raiz) {
  "use strict";

  const VERSAO_FORMATO = "sol.aprovacao-visual/1";
  const PUBLICACAO_LIGADA = false;
  const TIPOS = ["caneta", "seta", "retangulo", "circulo", "texto", "destacador"];   // destacador: faixa transparente (SOL20-BOTAO-01)
  const ESPESSURA_MIN = 1, ESPESSURA_MAX = 48;
  const ANOTACAO_MAX_TEXTO = 2000;
  const AUDIO_DATAURL = /^data:audio\/[a-z0-9.+-]+(;[a-z0-9.+-]+=[a-z0-9.+-]+)*;base64,[A-Za-z0-9+/]*={0,2}$/i;
  // contrato de anexos da etapa 6 (SHA-256 dos bytes, tipo pelo conteúdo, arquivo inteiro): no navegador vem de anexos/integridade-anexos.js
  const integridade = () => raiz.IntegridadeAnexosD6 || (typeof require === "function" ? (() => { try { return require("../anexos/integridade-anexos.js"); } catch (_) { return null; } })() : null);
  const ESTADOS = ["em_revisao", "aprovada", "ajustes_solicitados", "rejeitada"];
  const DECISAO_PARA_ESTADO = { aprovar: "aprovada", solicitar_ajustes: "ajustes_solicitados", rejeitar: "rejeitada" };
  const ROTULO_ESTADO = { em_revisao: "Em revisão", aprovada: "Aprovada (visual)", ajustes_solicitados: "Ajustes solicitados", rejeitada: "Rejeitada" };
  const PAPEIS = ["revisor", "desenvolvedor", "leitura"];
  const PODE = {
    marcar:        ["revisor", "desenvolvedor"],
    comentar:      ["revisor", "desenvolvedor"],
    importar:      ["revisor", "desenvolvedor"],
    voltar_versao: ["revisor", "desenvolvedor"],
    decidir:       ["revisor"],
    enviar:        ["revisor", "desenvolvedor"],
  };

  class Recusa extends Error {
    constructor(codigo, motivo) { super(motivo); this.codigo = codigo; this.motivo = motivo; }
  }

  // FNV-1a 32 bits: cadeia leve do protótipo (a versão real usa SHA-256, como o pts_hml).
  function fnv(txt) {
    let h = 0x811c9dc5;
    for (let i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, "0");
  }
  const copia = (o) => JSON.parse(JSON.stringify(o));
  // ---- leitura das marcações (SOL20-BOTAO-01): estado.leituras[versão] = { estado: "lida" | "lendo" | "pendente", marcas, modo, em_aberto }.
  // Vale só enquanto "marcas" for a assinatura do que está desenhado e respondido AGORA: marca nova, ajuste ou resposta vencem a leitura na hora.
  const MUDA_LEITURA = ["marcou", "ajustou", "apagou", "desfez", "refez", "esclareceu", "anotou_marcacao", "descartou_anotacoes"];
  function assinaturaLeitura(s, vid) {
    const da = (l) => (l || []).filter((x) => x.versao === vid);
    return fnv(JSON.stringify([((s.marcacoes || {})[vid] || []).map((f) => [f.id, f.tipo, f.pontos, f.texto || "", f.espessura || 0]), da(s.anotacoes).map((a) => [a.marcacao, a.texto || ""]),
      da(s.esclarecimentos).map((e) => [e.chave, e.resposta]), (s.leitura_print || {})[vid] || null, (s.leitura_cantos || {})[vid] || null]));
  }
  function leituraVencida(s, vid, estado = "pendente", modo) {
    s.leituras = s.leituras || {}; const antes = s.leituras[vid] || {}, ids = ((s.marcacoes || {})[vid] || []).map((f) => f.id);
    s.leituras[vid] = { estado, marcas: null, modo: modo || antes.modo || null, em_aberto: ids.length ? [{ pergunta: "As marcações desta tela mudaram e ainda não foram lidas de novo.", marcacoes: ids }] : [] };
  }
  function leituraFeita(s, vid, { modo, em_aberto, avisos = [] }) {
    s.leituras = s.leituras || {}; s.leituras[vid] = { estado: "lida", marcas: assinaturaLeitura(s, vid), modo, em_aberto: em_aberto.map((c) => ({ pergunta: c.pergunta, marcacoes: c.marcacoes })), ...(avisos.length ? { avisos } : {}) };
  }
  /** O que impede de seguir com estas marcações (ids): sem leitura registrada e atual, ou com dúvida aberta. null = pode seguir. */
  function leituraPendente(s, vid, ids) {
    if (!ids.length) return null; const l = (s.leituras || {})[vid];
    if (!l || l.estado !== "lida" || l.marcas !== assinaturaLeitura(s, vid)) return { motivo: "sem_leitura", modo: (l && l.modo) || null, pergunta: "As marcações desta tela ainda não têm leitura registrada e atualizada." };
    const d = l.em_aberto.find((c) => !c.marcacoes.length || c.marcacoes.some((m) => ids.includes(m)));
    return d ? { motivo: "duvida", modo: l.modo || null, pergunta: d.pergunta } : null;
  }
  const congelar = (o) => { if (o && typeof o === "object") { Object.values(o).forEach(congelar); Object.freeze(o); } return o; };
  const ehCor = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
  const ehNum = (n) => typeof n === "number" && Number.isFinite(n);

  // ---------- geometria (borracha) ----------
  function distSeg(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }
  function caixa(f) {
    const xs = f.pontos.map((p) => p[0]), ys = f.pontos.map((p) => p[1]);
    if (f.tipo === "texto") {
      const [x, y] = f.pontos[0], tam = f.tamanho || 24;
      return { x0: x, y0: y - tam, x1: x + Math.max(1, (f.texto || "").length) * tam * 0.6, y1: y + tam * 0.3 };
    }
    const g = f.tipo === "destacador" ? (f.espessura || 1) / 2 : 0;   // a faixa vale pela altura inteira, não só pelo eixo
    return { x0: Math.min(...xs), y0: Math.min(...ys) - g, x1: Math.max(...xs), y1: Math.max(...ys) + g };
  }
  function tocaForma(f, x, y, raio) {
    const tol = raio + (f.espessura || 1) / 2;
    if (f.tipo === "caneta" || f.tipo === "seta" || f.tipo === "destacador") {
      const p = f.pontos;
      if (p.length === 1) return Math.hypot(x - p[0][0], y - p[0][1]) <= tol;
      for (let i = 1; i < p.length; i++) if (distSeg(x, y, p[i - 1][0], p[i - 1][1], p[i][0], p[i][1]) <= tol) return true;
      return false;
    }
    const c = caixa(f);
    if (f.tipo === "texto") return x >= c.x0 - raio && x <= c.x1 + raio && y >= c.y0 - raio && y <= c.y1 + raio;
    if (f.tipo === "retangulo") {
      const L = [[c.x0, c.y0, c.x1, c.y0], [c.x1, c.y0, c.x1, c.y1], [c.x1, c.y1, c.x0, c.y1], [c.x0, c.y1, c.x0, c.y0]];
      return L.some(([a, b, d, e]) => distSeg(x, y, a, b, d, e) <= tol);
    }
    if (f.tipo === "circulo") { // elipse inscrita na caixa: contorno amostrado
      const cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2, rx = (c.x1 - c.x0) / 2, ry = (c.y1 - c.y0) / 2, N = 64;
      for (let i = 0; i < N; i++) {
        const a1 = (i / N) * 2 * Math.PI, a2 = ((i + 1) / N) * 2 * Math.PI;
        if (distSeg(x, y, cx + rx * Math.cos(a1), cy + ry * Math.sin(a1), cx + rx * Math.cos(a2), cy + ry * Math.sin(a2)) <= tol) return true;
      }
      return false;
    }
    return false;
  }

  // ---------- desenho (canvas 2D; usado na tela e no "Enviar imagem marcada") ----------
  function desenharForma(ctx, f) {
    ctx.save();
    ctx.strokeStyle = f.cor; ctx.fillStyle = f.cor; ctx.lineWidth = f.espessura;
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    const p = f.pontos;
    if (f.tipo === "caneta") {
      if (p.length === 1) { ctx.beginPath(); ctx.arc(p[0][0], p[0][1], f.espessura / 2, 0, 7); ctx.fill(); }
      for (let i = 1; i < p.length; i++) { // pressão da S Pen muda a largura de cada trecho
        const pr = p[i][2] == null ? 0.5 : p[i][2];
        ctx.lineWidth = f.espessura * (0.35 + 1.3 * pr);
        ctx.beginPath(); ctx.moveTo(p[i - 1][0], p[i - 1][1]); ctx.lineTo(p[i][0], p[i][1]); ctx.stroke();
      }
    } else if (f.tipo === "seta") {
      const [a, b] = [p[0], p[p.length - 1]];
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), cab = Math.max(12, f.espessura * 4);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0] - Math.cos(ang) * cab * 0.6, b[1] - Math.sin(ang) * cab * 0.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(b[0], b[1]);
      ctx.lineTo(b[0] - cab * Math.cos(ang - 0.45), b[1] - cab * Math.sin(ang - 0.45));
      ctx.lineTo(b[0] - cab * Math.cos(ang + 0.45), b[1] - cab * Math.sin(ang + 0.45));
      ctx.closePath(); ctx.fill();
    } else if (f.tipo === "destacador") {   // transparente e por multiplicação: o texto de baixo continua legível
      ctx.globalAlpha *= 0.4; ctx.globalCompositeOperation = "multiply"; ctx.lineCap = "butt";
      ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]); ctx.stroke();
    } else if (f.tipo === "retangulo") {
      const c = caixa(f); ctx.strokeRect(c.x0, c.y0, c.x1 - c.x0, c.y1 - c.y0);
    } else if (f.tipo === "circulo") {
      const c = caixa(f);
      ctx.beginPath(); ctx.ellipse((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, Math.max(1, (c.x1 - c.x0) / 2), Math.max(1, (c.y1 - c.y0) / 2), 0, 0, 2 * Math.PI); ctx.stroke();
    } else if (f.tipo === "texto") {
      const tam = f.tamanho || 24;
      ctx.font = `700 ${tam}px "Segoe UI", Inter, Arial, sans-serif`; ctx.textBaseline = "alphabetic";
      ctx.lineWidth = Math.max(3, tam / 6); ctx.strokeStyle = "rgba(255,255,255,.92)";
      ctx.strokeText(f.texto, p[0][0], p[0][1]); ctx.fillText(f.texto, p[0][0], p[0][1]);
    }
    ctx.restore();
  }

  // ---------- revisão ----------
  function criarRevisao(semente) {
    const s = copia(semente);
    if (!s.id || !s.titulo) throw new Recusa(400, "revisão sem id ou título");
    s.versoes = s.versoes || [];
    s.marcacoes = s.marcacoes || {};        // versaoId -> [forma]
    s.pilhas = s.pilhas || {};              // versaoId -> { desfazer: [cmd], refazer: [cmd] }
    s.comentarios = s.comentarios || [];
    s.decisoes = s.decisoes || [];
    s.envios = s.envios || [];
    s.mensagens = s.mensagens || [];      // conversa: texto, imagem marcada (envio) e/ou áudio
    s.anotacoes = s.anotacoes || [];      // etapa 7: comentário e/ou áudio presos a UMA marcação (revisões antigas abrem sem)
    s.esclarecimentos = s.esclarecimentos || [];   // SOL20-BOTAO-01: respostas da pessoa às dúvidas de leitura (revisões antigas abrem sem)
    s.registro = s.registro || [];
    s.propostas = s.propostas || [];        // ids das propostas, da mais antiga para a mais nova
    s.estado = s.estado || "em_revisao";
    s.relogio = s.relogio || "2026-12-20T13:00:00-03:00";
    s.seq = s.seq || 0;
    s.participantes = s.participantes || {}; // usuario -> papel
    s.versoes.forEach(congelar);

    const agora = () => s.relogio;
    const novoId = (pre) => `${pre}-${String(++s.seq).padStart(4, "0")}`;
    const versao = (id) => s.versoes.find((v) => v.id === id);
    const marcas = (vid) => (s.marcacoes[vid] = s.marcacoes[vid] || []);
    const pilha = (vid) => (s.pilhas[vid] = s.pilhas[vid] || { desfazer: [], refazer: [] });

    function registrar(por, tipo, dados) {
      const ant = s.registro.length ? s.registro[s.registro.length - 1].hash : "0".repeat(8);
      const ev = { n: s.registro.length + 1, em: agora(), por, tipo, dados };
      ev.anterior = ant;
      ev.hash = fnv(ant + JSON.stringify([ev.n, ev.em, por, tipo, dados]));
      s.registro.push(ev);
      if (MUDA_LEITURA.includes(tipo) && dados && dados.versao) leituraVencida(s, dados.versao);
      return ev;
    }
    function conferirCadeia() {
      let ant = "0".repeat(8);
      for (const ev of s.registro) {
        const h = fnv(ant + JSON.stringify([ev.n, ev.em, ev.por, ev.tipo, ev.dados]));
        if (ev.anterior !== ant || ev.hash !== h) return { ok: false, quebra: ev.n };
        ant = ev.hash;
      }
      return { ok: true, eventos: s.registro.length };
    }
    function exigir(u, acao) {
      if (!u) throw new Recusa(401, "sem autor: toda ação precisa de autoria");
      const papel = s.participantes[u];
      if (!papel) { registrar(u, "recusa", { acao, motivo: "não participa desta revisão" }); throw new Recusa(403, "não participa desta revisão"); }
      if (!(PODE[acao] || []).includes(papel)) { registrar(u, "recusa", { acao, motivo: "papel " + papel }); throw new Recusa(403, `o papel ${papel} não pode ${acao.replace(/_/g, " ")}`); }
      return papel;
    }
    function exigirVersao(vid) { const v = versao(vid); if (!v) throw new Recusa(404, "versão inexistente: " + vid); return v; }

    // Versões: a imagem original nunca é alterada. Marcações ficam em camada separada.
    function importarVersao(u, { rotulo, papel, imagem, hash, largura, altura, origem }) {
      exigir(u, "importar");
      if (!["atual", "proposta"].includes(papel)) throw new Recusa(400, "papel da versão deve ser atual ou proposta");
      if (typeof imagem !== "string" || !imagem) throw new Recusa(400, "versão sem imagem");
      if (!hash) throw new Recusa(400, "versão sem hash da imagem original");
      const v = congelar({ id: novoId("V"), rotulo: rotulo || (papel === "atual" ? "Versão atual" : "Proposta"), papel, imagem, hash,
        largura: largura || null, altura: altura || null, origem: origem || "importada", autor: u, criado_em: agora() });
      s.versoes.push(v);
      if (papel === "atual") s.atual = v.id;
      else { s.propostas.push(v.id); s.proposta = v.id; if (s.estado !== "em_revisao") s.estado = "em_revisao"; }
      registrar(u, "versao_importada", { versao: v.id, papel, rotulo: v.rotulo, hash, origem: v.origem });
      return v;
    }
    function voltarVersaoAnterior(u) {
      exigir(u, "voltar_versao");
      const i = s.propostas.indexOf(s.proposta);
      if (i <= 0) throw new Recusa(409, "não há versão anterior a esta proposta");
      const de = s.proposta; s.proposta = s.propostas[i - 1];
      s.estado = "em_revisao";
      registrar(u, "voltou_versao", { de, para: s.proposta });
      return versao(s.proposta);
    }
    function avancarVersao(u) {
      exigir(u, "voltar_versao");
      const i = s.propostas.indexOf(s.proposta);
      if (i < 0 || i >= s.propostas.length - 1) throw new Recusa(409, "esta já é a proposta mais nova");
      const de = s.proposta; s.proposta = s.propostas[i + 1]; s.estado = "em_revisao";
      registrar(u, "avancou_versao", { de, para: s.proposta });
      return versao(s.proposta);
    }

    // Marcações (comandos com desfazer/refazer por versão)
    function validarForma(f) {
      if (!TIPOS.includes(f.tipo)) throw new Recusa(400, "tipo de marcação inválido: " + f.tipo);
      if (!ehCor(f.cor)) throw new Recusa(400, "cor inválida");
      if (!ehNum(f.espessura) || f.espessura < ESPESSURA_MIN || f.espessura > ESPESSURA_MAX) throw new Recusa(400, "espessura fora do limite");
      if (!Array.isArray(f.pontos) || !f.pontos.length || !f.pontos.every((p) => Array.isArray(p) && ehNum(p[0]) && ehNum(p[1]))) throw new Recusa(400, "pontos inválidos");
      if (f.tipo !== "caneta" && f.tipo !== "texto" && f.pontos.length < 2) throw new Recusa(400, "forma precisa de início e fim");
      if (f.tipo === "texto" && !(typeof f.texto === "string" && f.texto.trim())) throw new Recusa(400, "texto vazio");
    }
    function aplicar(vid, cmd, sentido) { // sentido 1 = fazer, -1 = desfazer
      const L = marcas(vid);
      if (cmd.op === "ajuste") { const para = sentido === 1 ? cmd.depois : cmd.antes, i = L.findIndex((x) => x.id === cmd.formas[0].id); if (i >= 0) L[i] = { ...L[i], pontos: copia(para) }; return; }
      const add = (fs) => fs.forEach((f) => { if (!L.some((x) => x.id === f.id)) L.push(f); });
      const del = (fs) => fs.forEach((f) => { const i = L.findIndex((x) => x.id === f.id); if (i >= 0) L.splice(i, 1); });
      if ((cmd.op === "add") === (sentido === 1)) add(cmd.formas); else del(cmd.formas);
      L.sort((a, b) => a.ordem - b.ordem);
    }
    function marcar(u, vid, forma) {
      exigir(u, "marcar"); exigirVersao(vid);
      const f = copia(forma); validarForma(f);
      if (f.tipo === "texto") f.texto = f.texto.trim().slice(0, 280);
      f.id = novoId("M"); f.ordem = s.seq; f.autor = u; f.criado_em = agora(); f.versao = vid;
      const cmd = { op: "add", formas: [f], por: u };
      aplicar(vid, cmd, 1); pilha(vid).desfazer.push(cmd); pilha(vid).refazer = [];
      registrar(u, "marcou", { versao: vid, id: f.id, tipo: f.tipo, cor: f.cor, espessura: f.espessura });
      limparOrfas(u, vid);
      return f;
    }
    // Ajuste fino (SOL20-BOTAO-01): muda os pontos de UMA marcação sem trocar o id (anotações e número ficam). juntar: toques seguidos viram um só passo de desfazer.
    function ajustar(u, vid, id, pontos, { juntar = false } = {}) {
      exigir(u, "marcar"); exigirVersao(vid);
      const f = marcas(vid).find((x) => x.id === id); if (!f) throw new Recusa(404, "marcação inexistente nesta versão: " + id);
      const novo = copia(pontos); validarForma({ ...f, pontos: novo });
      const D = pilha(vid).desfazer, ult = D[D.length - 1], antes = copia(f.pontos);
      if (juntar && ult && ult.op === "ajuste" && ult.por === u && ult.formas[0].id === id) { ult.depois = copia(novo); aplicar(vid, ult, 1); }
      else { const cmd = { op: "ajuste", formas: [copia(f)], antes, depois: copia(novo), por: u }; aplicar(vid, cmd, 1); D.push(cmd); }
      pilha(vid).refazer = [];
      registrar(u, "ajustou", { versao: vid, id, tipo: f.tipo, de: antes, para: copia(novo) });
      limparOrfas(u, vid);
      return marcas(vid).find((x) => x.id === id);
    }
    // Esclarecimento: a resposta fica com autoria no registro; a chave leva a posição das marcas, então mexer nelas faz a pergunta voltar.
    function esclarecer(u, vid, { chave, tipo, pergunta, resposta, rotulo } = {}) {
      exigir(u, "comentar"); exigirVersao(vid);
      if (![chave, pergunta, resposta].every((t) => typeof t === "string" && t.trim())) throw new Recusa(400, "esclarecimento sem pergunta ou resposta");
      const e = { id: novoId("Q"), versao: vid, chave, tipo: tipo || null, pergunta, resposta, rotulo: rotulo || resposta, por: u, em: agora() };
      s.esclarecimentos = s.esclarecimentos.filter((x) => !(x.versao === vid && x.chave === chave)); s.esclarecimentos.push(e);
      registrar(u, "esclareceu", { id: e.id, versao: vid, tipo: e.tipo, pergunta, resposta, rotulo: e.rotulo });
      return e;
    }
    function apagar(u, vid, ids) {
      exigir(u, "marcar"); exigirVersao(vid);
      const formas = marcas(vid).filter((f) => ids.includes(f.id));
      if (!formas.length) return [];
      const cmd = { op: "del", formas: copia(formas), por: u };
      aplicar(vid, cmd, 1); pilha(vid).desfazer.push(cmd); pilha(vid).refazer = [];
      registrar(u, "apagou", { versao: vid, ids: formas.map((f) => f.id), autores: [...new Set(formas.map((f) => f.autor))] });
      limparOrfas(u, vid);
      return formas;
    }
    function apagarNoPonto(u, vid, x, y, raio) {
      const alvo = marcas(vid).filter((f) => tocaForma(f, x, y, raio)).map((f) => f.id);
      return alvo.length ? apagar(u, vid, alvo) : [];
    }
    function limpar(u, vid) { return apagar(u, vid, marcas(vid).map((f) => f.id)); }
    function desfazer(u, vid) {
      exigir(u, "marcar");
      const cmd = pilha(vid).desfazer.pop(); if (!cmd) return null;
      aplicar(vid, cmd, -1); pilha(vid).refazer.push(cmd);
      registrar(u, "desfez", { versao: vid, op: cmd.op, ids: cmd.formas.map((f) => f.id) });
      return cmd;
    }
    function refazer(u, vid) {
      exigir(u, "marcar");
      const cmd = pilha(vid).refazer.pop(); if (!cmd) return null;
      aplicar(vid, cmd, 1); pilha(vid).desfazer.push(cmd);
      registrar(u, "refez", { versao: vid, op: cmd.op, ids: cmd.formas.map((f) => f.id) });
      return cmd;
    }

    function comentar(u, texto, ancora = {}) {
      exigir(u, "comentar");
      const t = String(texto || "").trim();
      if (!t) throw new Recusa(400, "comentário vazio");
      if (ancora.versao) exigirVersao(ancora.versao);
      const c = { id: novoId("C"), autor: u, texto: t.slice(0, 2000), versao: ancora.versao || s.proposta || null,
        x: ehNum(ancora.x) ? ancora.x : null, y: ehNum(ancora.y) ? ancora.y : null, criado_em: agora() };
      s.comentarios.push(c);
      registrar(u, "comentou", { id: c.id, versao: c.versao });
      return c;
    }

    // Etapa 7: observações numeradas. O número é a ordem da marcação na versão (1, 2, 3…), refeito quando uma sai;
    // a anotação fica presa ao id da marcação (não ao número), então desfazer/refazer não a perde.
    function anotarMarcacao(u, vid, marcacao, { texto, audio } = {}) {
      exigir(u, "comentar"); exigirVersao(vid);
      if (!marcas(vid).some((f) => f.id === marcacao)) throw new Recusa(404, "marcação inexistente nesta versão: " + marcacao);
      // E7-8 (parecer D5 4761702): nada é cortado em silêncio; acima do limite a anotação é recusada com o tamanho
      const t = String(texto || "").trim();
      if (t.length > ANOTACAO_MAX_TEXTO) throw new Recusa(400, `texto da anotação com ${t.length} caracteres: o limite é ${ANOTACAO_MAX_TEXTO}. Nada foi gravado nem cortado.`);
      let a = null;
      if (audio) a = conferirAudio(audio);
      if (!t && !a) throw new Recusa(400, "anotação vazia: escreva ou grave um áudio");
      const n = { id: novoId("N"), versao: vid, marcacao, autor: u, texto: t || null, audio: a, criado_em: agora() };
      s.anotacoes.push(n);
      registrar(u, "anotou_marcacao", { id: n.id, versao: vid, marcacao, audio: a ? a.hash : null, tamanho: a ? a.tamanho : null });
      return n;
    }
    // E7-3 (parecer D5 4761702): o áudio da anotação passa pelo contrato da etapa 6 — data URL base64 limpo, conteúdo que é
    // mesmo áudio (pelos bytes), estrutura inteira (não cortada) e SHA-256 dos BYTES igual ao informado.
    function conferirAudio(audio) {
      if (!audio || typeof audio.dados !== "string" || !/^data:audio\//.test(audio.dados)) throw new Recusa(400, "áudio inválido");
      if (!ehNum(audio.duracao) || audio.duracao <= 0 || audio.duracao > AUDIO_MAX_SEG) throw new Recusa(400, "áudio deve ter de 1 s a 5 min");
      if (audio.dados.length > AUDIO_MAX_BYTES * 1.37) throw new Recusa(413, "áudio grande demais");
      if (!AUDIO_DATAURL.test(audio.dados)) throw new Recusa(400, "áudio fora do formato (data URL base64 sem outros caracteres)");
      const h = String(audio.hash || "").replace(/^sha256:/, "").toLowerCase();
      if (!/^[0-9a-f]{64}$/.test(h)) throw new Recusa(400, "áudio da anotação sem hash SHA-256");
      const I = integridade(); if (!I) throw new Recusa(503, "conferência de áudio indisponível (anexos/integridade-anexos.js não carregado): nada foi gravado");
      let b; try { b = I.lerDataUrl(audio.dados).bytes; } catch (e) { throw new Recusa(400, "áudio ilegível: " + (e.motivo || e.message)); }
      if (b.length > AUDIO_MAX_BYTES) throw new Recusa(413, "áudio grande demais");
      const real = I.farejar(b);
      if (!real || !real.startsWith("audio/")) throw new Recusa(415, `o conteúdo não é áudio (${real || "desconhecido"})`);
      if (I.cortado(real, b)) throw new Recusa(422, "áudio corrompido ou cortado antes do fim");
      if (I.sha256Js(b) !== h) throw new Recusa(409, "o SHA-256 informado não confere com os bytes do áudio");
      return { dados: audio.dados, hash: "sha256:" + h, duracao: Math.round(audio.duracao * 10) / 10, tipo: real, tamanho: b.length };
    }
    // E7-9 (parecer D5 4761702): anotação de marcação que não pode mais voltar (nem por desfazer/refazer) é descartada, com registro;
    // a que ainda pode voltar fica guardada, mas fora da lista, do pacote e do relatório enquanto a marcação não estiver na tela.
    const podeVoltar = (vid, mid) => ["desfazer", "refazer"].some((k) => pilha(vid)[k].some((c) => c.formas.some((f) => f.id === mid)));
    const anotacaoViva = (n) => marcas(n.versao).some((f) => f.id === n.marcacao);
    function limparOrfas(u, vid) {
      const fora = s.anotacoes.filter((n) => n.versao === vid && !anotacaoViva(n) && !podeVoltar(vid, n.marcacao));
      if (!fora.length) return;
      s.anotacoes = s.anotacoes.filter((n) => !fora.includes(n));
      registrar(u, "descartou_anotacoes", { versao: vid, ids: fora.map((n) => n.id), marcacoes: [...new Set(fora.map((n) => n.marcacao))] });
    }
    function observacoes(vid) {
      return marcas(vid).map((f, i) => ({ n: i + 1, marcacao: f.id, tipo: f.tipo, cor: f.cor, caixa: caixa(f), texto: f.texto || null,
        anotacoes: s.anotacoes.filter((a) => a.versao === vid && a.marcacao === f.id) }));
    }

    // Decisão: só sobre a proposta em revisão; ajustes e rejeição exigem motivo. Nunca publica.
    function decidir(u, decisao, { nota } = {}) {
      exigir(u, "decidir");
      const para = DECISAO_PARA_ESTADO[decisao];
      if (!para) throw new Recusa(400, "decisão inválida: " + decisao);
      if (!s.proposta) throw new Recusa(409, "não há proposta para decidir");
      if (s.estado !== "em_revisao") throw new Recusa(409, `a proposta já está "${ROTULO_ESTADO[s.estado]}"; importe nova versão ou volte à anterior`);
      const motivo = String(nota || "").trim();
      if (decisao !== "aprovar" && !motivo) throw new Recusa(400, "diga o que ajustar ou por que rejeitar");
      const d = { id: novoId("D"), decisao, estado: para, versao: s.proposta, hash_versao: versao(s.proposta).hash,
        marcacoes: marcas(s.proposta).map((f) => f.id), marcacoes_atual: s.atual ? marcas(s.atual).map((f) => f.id) : [], nota: motivo || null, por: u, em: agora(), publicacao_autorizada: false };
      s.decisoes.push(d); s.estado = para;
      registrar(u, "decidiu", { id: d.id, decisao, versao: d.versao, hash_versao: d.hash_versao, publicacao_autorizada: false });
      return d;
    }
    function publicar() { throw new Recusa(423, "aprovação visual não autoriza publicação (PUBLICACAO_LIGADA = false)"); }

    // "Enviar imagem marcada": guarda a imagem achatada (original + camada) sem tocar no original.
    function registrarEnvio(u, { versao: vid, imagem, hash, destino = "d8-fluxo" }) {
      exigir(u, "enviar"); exigirVersao(vid);
      if (!hash || typeof imagem !== "string") throw new Recusa(400, "envio sem imagem ou hash");
      const e = { id: novoId("E"), versao: vid, hash_original: versao(vid).hash, hash_marcada: hash, imagem, destino,
        marcacoes: marcas(vid).map((f) => f.id), por: u, em: agora(), entregue: false };
      s.envios.push(e);
      registrar(u, "enviou_imagem_marcada", { id: e.id, versao: vid, hash_marcada: hash, destino });
      return e;
    }

    // Conversa: mensagem com texto e/ou áudio, podendo levar uma imagem marcada já registrada (envio).
    const AUDIO_MAX_SEG = 300, AUDIO_MAX_BYTES = 8 * 1024 * 1024;
    function enviarMensagem(u, { texto, envio, audio } = {}) {
      exigir(u, "comentar");
      const t = String(texto || "").trim().slice(0, 4000);
      let e = null, a = null;
      if (envio) { e = s.envios.find((x) => x.id === envio); if (!e) throw new Recusa(404, "imagem marcada inexistente: " + envio); }
      if (audio) {
        if (typeof audio.dados !== "string" || !/^data:audio\//.test(audio.dados)) throw new Recusa(400, "áudio inválido");
        if (!audio.hash) throw new Recusa(400, "áudio sem hash");
        if (!ehNum(audio.duracao) || audio.duracao <= 0 || audio.duracao > AUDIO_MAX_SEG) throw new Recusa(400, "áudio deve ter de 1 s a 5 min");
        if (audio.dados.length > AUDIO_MAX_BYTES * 1.37) throw new Recusa(413, "áudio grande demais");
        a = { dados: audio.dados, hash: audio.hash, duracao: Math.round(audio.duracao * 10) / 10, tipo: audio.dados.slice(5, audio.dados.indexOf(";")) };
      }
      if (!t && !a && !e) throw new Recusa(400, "mensagem vazia: escreva, grave um áudio ou anexe a imagem marcada");
      const m = { id: novoId("G"), autor: u, texto: t || null, envio: e ? e.id : null, versao: e ? e.versao : (s.proposta || null), audio: a, criado_em: agora() };
      s.mensagens.push(m);
      if (e) e.mensagem = m.id;
      registrar(u, "mensagem", { id: m.id, envio: m.envio, audio: a ? { hash: a.hash, duracao: a.duracao } : null, texto: !!t });
      return m;
    }

    // Pacote para D7/D8 (sem imagens embutidas por padrão; só referências e hashes).
    function pacoteIntegracao({ comImagens = false } = {}) {
      const vs = s.versoes.map((v) => { const o = { ...v }; if (!comImagens) o.imagem = `ref:${v.id}`; return o; });
      return {
        formato: VERSAO_FORMATO, revisao: s.id, titulo: s.titulo, projeto: s.projeto || null,
        estado: s.estado, versao_atual: s.atual || null, proposta: s.proposta || null, versoes: vs,
        marcacoes: copia(s.marcacoes), comentarios: copia(s.comentarios), decisoes: copia(s.decisoes),
        envios: s.envios.map((e) => ({ ...e, imagem: comImagens ? e.imagem : `ref:${e.id}` })),
        mensagens: s.mensagens.map((m) => ({ ...m, audio: m.audio ? { ...m.audio, dados: comImagens ? m.audio.dados : `ref:${m.id}` } : null })),
        esclarecimentos: copia(s.esclarecimentos),
        anotacoes: s.anotacoes.filter(anotacaoViva).map((n) => ({ ...n, audio: n.audio ? { ...n.audio, dados: comImagens ? n.audio.dados : `ref:${n.id}` } : null })),
        registro: copia(s.registro), cadeia: conferirCadeia(), publicacao_autorizada: false, gerado_em: agora(),
      };
    }

    const avancarRelogio = (min) => { const d = new Date(s.relogio); d.setMinutes(d.getMinutes() + min); s.relogio = d.toISOString(); };
    if (!s.registro.length) registrar(s.criado_por || "sistema", "revisao_criada", { id: s.id, titulo: s.titulo });

    return {
      get estado() { return s; }, versao, marcas: (vid) => marcas(vid).slice(),
      podeDesfazer: (vid) => pilha(vid).desfazer.length > 0, podeRefazer: (vid) => pilha(vid).refazer.length > 0,
      pode: (u, acao) => !!s.participantes[u] && (PODE[acao] || []).includes(s.participantes[u]),
      temAnterior: () => s.propostas.indexOf(s.proposta) > 0, temSeguinte: () => { const i = s.propostas.indexOf(s.proposta); return i >= 0 && i < s.propostas.length - 1; },
      importarVersao, voltarVersaoAnterior, avancarVersao, marcar, ajustar, esclarecer, apagar, apagarNoPonto, limpar, desfazer, refazer,
      comentar, enviarMensagem, anotarMarcacao, observacoes, decidir, publicar, registrarEnvio, pacoteIntegracao, conferirCadeia, avancarRelogio,
      exportar: () => copia(s),
    };
  }

  // Reabre uma revisão salva e recusa se a cadeia tiver sido mexida.
  function abrirRevisao(salva) {
    const r = criarRevisao(salva);
    const c = r.conferirCadeia();
    if (!c.ok) throw new Recusa(422, "registro adulterado no evento " + c.quebra);
    return r;
  }

  const api = { VERSAO_FORMATO, PUBLICACAO_LIGADA, TIPOS, ESTADOS, ROTULO_ESTADO, PAPEIS, PODE, ESPESSURA_MIN, ESPESSURA_MAX,
    ANOTACAO_MAX_TEXTO, Recusa, fnv, assinaturaLeitura, leituraVencida, leituraFeita, leituraPendente, distSeg, caixa, tocaForma, desenharForma, criarRevisao, abrirRevisao };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else raiz.AprovacaoCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
