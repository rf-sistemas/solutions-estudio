/*
 * Sessões manuais (D6, 21/12/2026) — registro de início, andamento e conclusão do trabalho feito FORA do Maestro.
 * Contrato SESSAO-MANUAL/1 (ver CONTRATO-SESSOES-MANUAIS.md): quem grava é o D1 (Central/MCP) e o D4 (canal de conversa);
 * o painel só lê. Sem dependências; funciona no navegador (window.SessoesManuais) e no Node (require).
 *
 * Evento: { formato?, sessao_id, dev:"D1".."D8", tipo, em, texto?, demanda?, ordem?, proximo_sinal_min?, entrega?, disponivel?, por? }
 *   tipo: inicio | andamento | conclusao | impedimento | aguardando
 * Regras: impedimento e aguardando exigem o motivo em `texto`; nada é deduzido da falta de eventos
 * (sessão sem andamento continua "em andamento", com alerta de "sem atualização", nunca "parada").
 */
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica();
  else raiz.SessoesManuais = fabrica();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const FORMATO = "SESSAO-MANUAL/1";
  const TIPOS = ["inicio", "andamento", "conclusao", "impedimento", "aguardando"];
  const EXIGE_MOTIVO = new Set(["impedimento", "aguardando"]);
  const ESTADO_DO_TIPO = { inicio: "em_andamento", andamento: "em_andamento", impedimento: "impedida", aguardando: "aguardando", conclusao: "concluida" };
  const ROTULO = { em_andamento: "em andamento", impedida: "impedida", aguardando: "aguardando", concluida: "concluída" };
  const ms = (t) => { const n = Date.parse(t); return Number.isFinite(n) ? n : null; };
  const txt = (t, max) => { let s = String(t == null ? "" : t).replace(/[A-Za-z0-9+/_-]{48,}={0,2}/g, "[…]").replace(/\s+/g, " ").trim(); return s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s; };

  /** normaliza a identificação: "D6", "d6", "6", "desenvolvedor-6" → "D6" */
  function lerDev(v) {
    const m = /^(?:d|dev|desenvolvedor[-\s]?)?\s*([1-8])$/i.exec(String(v == null ? "" : v).trim());
    return m ? "D" + m[1] : null;
  }

  /** confere e normaliza um evento. Devolve { ok, erros[], evento } — o painel ignora o que não passar. */
  function validar(e) {
    const erros = [];
    if (!e || typeof e !== "object") return { ok: false, erros: ["evento vazio"], evento: null };
    if (e.formato != null && e.formato !== FORMATO) erros.push("formato diferente de " + FORMATO);
    const dev = lerDev(e.dev);
    if (!dev) erros.push("dev precisa ser D1 a D8");
    const tipo = String(e.tipo || "").toLowerCase();
    if (!TIPOS.includes(tipo)) erros.push("tipo precisa ser " + TIPOS.join(", "));
    const sessao_id = String(e.sessao_id || "").trim();
    if (!/^[A-Za-z0-9._:-]{4,80}$/.test(sessao_id)) erros.push("sessao_id inválido (4 a 80 letras, números, . _ : -)");
    const em = ms(e.em);
    if (em == null) erros.push("em precisa ser data ISO 8601");
    const texto = txt(e.texto, 500);
    if (EXIGE_MOTIVO.has(tipo) && !texto) erros.push(tipo + " exige o motivo em texto");
    let demanda = e.demanda == null || e.demanda === "" ? null : e.demanda;
    if (demanda != null) { if (/^\d{1,6}$/.test(String(demanda))) demanda = Number(demanda); else if (!/^[A-Za-z0-9._:/-]{1,40}$/.test(String(demanda))) erros.push("demanda inválida"); }
    const ordem = e.ordem == null || e.ordem === "" ? null : String(e.ordem);
    if (ordem != null && !/^[A-Za-z0-9._:-]{1,60}$/.test(ordem)) erros.push("ordem inválida");
    let sinal = e.proximo_sinal_min == null || e.proximo_sinal_min === "" ? null : Number(e.proximo_sinal_min);
    if (sinal != null && !(Number.isInteger(sinal) && sinal >= 5 && sinal <= 1440)) erros.push("proximo_sinal_min entre 5 e 1440");
    let entrega = null;
    if (e.entrega != null) {
      const en = e.entrega;
      if (tipo !== "conclusao") erros.push("entrega só na conclusão");
      else if (!en || !/^[\w.-]+\/[\w.-]+$/.test(String(en.repo || "")) || !/^[\w./-]{1,120}$/.test(String(en.ramo || "")) || !/^[0-9a-f]{7,40}$/i.test(String(en.commit || ""))) erros.push("entrega precisa de repo dono/nome, ramo e commit (7 a 40 hex)");
      else entrega = { repo: String(en.repo), ramo: String(en.ramo), commit: String(en.commit).toLowerCase() };
    }
    let disponivel = null;
    if (e.disponivel != null) { if (tipo !== "conclusao") erros.push("disponivel só na conclusão"); else if (typeof e.disponivel !== "boolean") erros.push("disponivel precisa ser true/false"); else disponivel = e.disponivel; }
    const por = e.por == null ? dev : txt(e.por, 60);
    if (erros.length) return { ok: false, erros, evento: null };
    return { ok: true, erros: [], evento: { formato: FORMATO, sessao_id, dev, tipo, em: new Date(em).toISOString(), texto: texto || null, demanda, ordem,
      proximo_sinal_min: sinal, entrega, disponivel, por } };
  }

  /**
   * Linha de texto para o canal de conversa (D4) e para quem registra à mão:
   *   SESSÃO: inicio dev=D6 demanda=20 sinal=30 | Monitoramento D1–D8
   *   SESSÃO: andamento dev=D6 | núcleo pronto, faltam os testes
   *   SESSÃO: aguardando dev=D6 | aprovação do Renato
   *   SESSÃO: conclusao dev=D6 entrega=rf-sistemas/solutions-estudio@claude/d6-x@abc1234 disponivel=sim | entregue
   * sessao= é opcional: sem ele, o início cria "manual-<dev>-<AAAAMMDDhhmm>" e os demais eventos vão para a sessão aberta do dev.
   */
  function lerLinha(linha, opc) {
    const o = opc || {};
    const m = /^\s*SESS[ÃA]O\s*:\s*([A-Za-zÀ-ÿ_]+)\s*([^|]*?)\s*(?:\|\s*([\s\S]*))?$/i.exec(String(linha || ""));
    if (!m) return { ok: false, erros: ["linha não começa com SESSÃO:"], evento: null };
    const campos = {};
    for (const p of m[2].split(/\s+/).filter(Boolean)) { const k = /^([a-z_]+)=(.*)$/i.exec(p); if (k) campos[k[1].toLowerCase()] = k[2]; else return { ok: false, erros: ["campo sem '=': " + p], evento: null }; }
    const tipo = m[1].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/^conclus(ao|ão)$/, "conclusao");
    const em = o.agora || new Date().toISOString();
    const dev = lerDev(campos.dev);
    let sessao_id = campos.sessao || null;
    if (!sessao_id && dev && tipo === "inicio") sessao_id = "manual-" + dev.toLowerCase() + "-" + em.replace(/[-:T]/g, "").slice(0, 12);
    const ev = { formato: FORMATO, sessao_id: sessao_id || "atual", dev: campos.dev, tipo, em, texto: m[3] || null,
      demanda: campos.demanda, ordem: campos.ordem, proximo_sinal_min: campos.sinal, por: o.por || undefined };
    if (campos.entrega) { const [repo, ramo, commit] = campos.entrega.split("@"); ev.entrega = { repo, ramo, commit }; }
    if (campos.disponivel) ev.disponivel = /^(sim|s|true|1)$/i.test(campos.disponivel) ? true : /^(nao|não|n|false|0)$/i.test(campos.disponivel) ? false : campos.disponivel;
    return validar(ev);
  }

  /**
   * Agrupa eventos válidos em sessões por desenvolvedor.
   * → { porDev: { D6: { sessoes[], aberta, ultimaConcluida } }, invalidos[], ignorados[] }
   * sessao_id "atual" = a sessão aberta mais recente do mesmo dev (sem sessão aberta, o evento é ignorado com o motivo).
   */
  function agrupar(eventos) {
    const invalidos = [], ignorados = [], vistos = new Set();
    const validos = [];
    for (const e of Array.isArray(eventos) ? eventos : []) {
      const v = validar(e);
      if (!v.ok) { invalidos.push({ evento: e, erros: v.erros }); continue; }
      const chave = v.evento.sessao_id + "|" + v.evento.tipo + "|" + v.evento.em + "|" + v.evento.dev;
      if (vistos.has(chave)) continue;   // reenvio do mesmo evento: idempotente
      vistos.add(chave); validos.push(v.evento);
    }
    validos.sort((a, b) => ms(a.em) - ms(b.em));
    const sessoes = new Map();
    const abertaDe = (dev) => [...sessoes.values()].filter((s) => s.dev === dev && s.estado !== "concluida").sort((a, b) => ms(b.ultima) - ms(a.ultima))[0] || null;
    for (const e of validos) {
      let s = e.sessao_id === "atual" ? abertaDe(e.dev) : sessoes.get(e.sessao_id);
      if (!s && e.sessao_id === "atual") { ignorados.push({ evento: e, motivo: "não há sessão aberta de " + e.dev + " para receber o evento" }); continue; }
      if (s && s.dev !== e.dev) { ignorados.push({ evento: e, motivo: "sessão " + s.sessao_id + " é de " + s.dev }); continue; }
      if (s && s.estado === "concluida") { ignorados.push({ evento: e, motivo: "sessão " + s.sessao_id + " já concluída" }); continue; }
      if (!s) {
        s = { sessao_id: e.sessao_id, dev: e.dev, inicio: e.em, semInicio: e.tipo !== "inicio", ultima: e.em, estado: null, texto: null, titulo: null, motivo: null,
          demanda: null, ordem: null, proximo_sinal_min: null, entrega: null, disponivel: null, concluidaEm: null, eventos: [] };
        sessoes.set(e.sessao_id, s);
      } else if (e.tipo === "inicio") { ignorados.push({ evento: e, motivo: "início repetido da sessão " + s.sessao_id }); continue; }
      s.eventos.push(e);
      s.ultima = e.em; s.estado = ESTADO_DO_TIPO[e.tipo];
      if (e.tipo === "inicio" && e.texto) s.titulo = e.texto;
      if (!s.titulo && e.texto && e.tipo !== "impedimento" && e.tipo !== "aguardando") s.titulo = e.texto;
      if (e.texto) s.texto = e.texto;
      s.motivo = e.tipo === "impedimento" || e.tipo === "aguardando" ? e.texto : null;
      if (e.demanda != null) s.demanda = e.demanda;
      if (e.ordem) s.ordem = e.ordem;
      if (e.proximo_sinal_min) s.proximo_sinal_min = e.proximo_sinal_min;
      if (e.tipo === "conclusao") { s.entrega = e.entrega; s.disponivel = e.disponivel; s.concluidaEm = e.em; }
    }
    const porDev = {};
    for (const s of sessoes.values()) {
      s.rotulo = ROTULO[s.estado];
      const d = (porDev[s.dev] = porDev[s.dev] || { sessoes: [], aberta: null, ultimaConcluida: null });
      d.sessoes.push(s);
    }
    for (const d of Object.values(porDev)) {
      d.sessoes.sort((a, b) => ms(b.ultima) - ms(a.ultima));
      d.aberta = d.sessoes.find((s) => s.estado !== "concluida") || null;
      d.ultimaConcluida = d.sessoes.find((s) => s.estado === "concluida") || null;
    }
    return { porDev, invalidos, ignorados };
  }

  return { FORMATO, TIPOS, ROTULO, validar, lerLinha, agrupar, lerDev };
});
