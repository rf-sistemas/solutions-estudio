/*
 * estado_operacional (D1, d4497e6) no acompanhamento D1–D8 (D6, 25/12/2026) — junção sem dependências.
 *
 * O documento JOANA-OPERACIONAL/1 é uma leitura consolidada da Central com cursor: traz o que mudou desde a leitura anterior.
 * Aqui ele é somado à última leitura completa (GET /pts/v1/painel/central), para o painel não repetir as leituras grandes a cada
 * atualização. Nada é deduzido: se o documento não basta para saber o que houve, `rever` diz por quê e a ponte faz UMA leitura completa.
 *
 * Uso: EstadoOperacional.juntar(central, doc, anterior) → { central, rever: [motivos] }
 */
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica();
  else raiz.EstadoOperacional = fabrica();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const FORMATO = "JOANA-OPERACIONAL/1";
  const LIMITE = { fases: 80, abertas: 40, entregas: 30 };   // tetos da função do D1: chegar neles pode ser corte
  const ABERTAS = new Set(["pendente", "acionada", "recebida", "em_execucao", "impedida"]);
  const DIAS7 = 7 * 864e5;
  const ms = (t) => { const n = Date.parse(t); return Number.isFinite(n) ? n : null; };
  const lista = (v) => (Array.isArray(v) ? v : []);

  function valido(doc) { return !!doc && doc.v === FORMATO && Array.isArray(doc.agentes) && Array.isArray(doc.ordens_abertas) && ms(doc.lido_em) != null; }

  /** próximo `desde`: o cursor menos uma folga, porque uma fase pode ser gravada com horário um pouco anterior à leitura */
  function proximoDesde(doc, folgaS = 60) { const c = ms(doc && (doc.cursor || doc.lido_em)); return c == null ? null : new Date(c - folgaS * 1000).toISOString(); }

  const chaveFase = (a) => a.fase + "|" + ms(a.em) + "|" + (a.por || "");
  const chaveAlerta = (a) => a.tipo + "|" + ms(a.em) + "|" + (a.agente || "");

  function juntar(central, doc, anterior) {
    if (!valido(doc)) throw new Error("formato não reconhecido (esperado " + FORMATO + ")");
    const base = central || {}, nov = doc.novidades || {}, rever = [];
    const ordens = lista(base.ordens).map((o) => ({ ...o, atividade: lista(o.atividade).slice() }));
    const por = new Map(ordens.map((o) => [o.codigo, o]));
    const abertas = new Map(doc.ordens_abertas.map((a) => [a.codigo, a]));
    const texto = (x) => (x.finalidade ? "finalidade: " + String(x.finalidade).replace(/-/g, " ") : "");   // o texto da ordem não sai da Central
    const obter = (x) => {
      let o = por.get(x.codigo);
      if (!o) { o = { codigo: x.codigo, para: x.para, tipo: x.tipo || null, estado: x.estado || "pendente", tarefa: x.tarefa || null, texto: "", criada_em: x.criada_em || x.em, atividade: [] }; por.set(x.codigo, o); ordens.push(o); }
      if (!o.texto) o.texto = texto(x);
      if (!o.tipo && x.tipo) o.tipo = x.tipo;
      return o;
    };
    const fase = (o, a) => {
      const igual = o.atividade.find((b) => chaveFase(b) === chaveFase(a));
      if (igual) return igual;
      const nova = { fase: a.fase, em: a.em, por: a.por, detalhe: a.detalhe || "" };
      o.atividade.push(nova); o.atividade.sort((x, y) => ms(x.em) - ms(y.em));
      if (!o.atualizada_em || ms(a.em) > ms(o.atualizada_em)) o.atualizada_em = a.em;
      return nova;
    };
    for (const a of doc.ordens_abertas) {
      const o = obter(a); o.estado = a.estado;
      if (a.ultima_fase) fase(o, a.ultima_fase);
    }
    for (const a of lista(nov.fases)) { const f = fase(obter(a), a); if (!f.detalhe && a.detalhe) f.detalhe = a.detalhe; }
    for (const e of lista(nov.entregas_confirmadas)) {
      const o = obter(e); o.estado = "concluida";
      const c = o.atividade.find((a) => a.fase === "conclusao" && ms(a.em) === ms(e.em));
      if (c && e.entrega && !/ENTREGA:\s*repo=/.test(c.detalhe || ""))   // o detalhe vem cortado em 300: a linha de entrega vem à parte
        c.detalhe = ((c.detalhe || "") + " ENTREGA: repo=" + e.entrega.repo + " ramo=" + e.entrega.ramo + " commit=" + e.entrega.commit).trim();
    }
    // ordens que estavam abertas e saíram da lista (a lista cobre 7 dias; cheia, não prova que saiu)
    if (doc.ordens_abertas.length < LIMITE.abertas) for (const o of ordens) {
      if (o.tipo === "controle" || !ABERTAS.has(o.estado) || abertas.has(o.codigo)) continue;
      if (ms(o.criada_em) == null || ms(o.criada_em) <= ms(doc.lido_em) - DIAS7 || ms(o.criada_em) > ms(doc.lido_em)) continue;
      const u = o.atividade[o.atividade.length - 1];
      if (u && u.fase === "conclusao") o.estado = "concluida";
      else if (u && u.fase === "cancelada") o.estado = "cancelada";
      else rever.push("a ordem " + o.codigo + " saiu da lista de abertas sem fase de encerramento");
    }
    if (lista(nov.fases).length >= LIMITE.fases || lista(nov.entregas_confirmadas).length >= LIMITE.entregas) rever.push("novidades no teto da função: pode haver corte");
    if (anterior) {
      const ids = (d) => lista(d.decisoes_pendentes).map((x) => x.id).sort((a, b) => a - b).join(",");
      if (ids(anterior) !== ids(doc)) rever.push("as decisões pendentes mudaram");
    }
    const canais = lista(base.canais).map((c) => ({ ...c }));
    for (const a of doc.agentes) {
      const c = canais.find((x) => x.agente === a.agente), k = a.canal || {};
      if (c) { if (typeof k.ativo === "boolean") c.ativo = k.ativo; }
      else canais.push({ agente: a.agente, tipo: k.tipo || null, ativo: k.ativo === true, limite_dia: k.limite_dia });
    }
    const alertas = lista(base.alertas).slice(), vistos = new Set(alertas.map(chaveAlerta));
    for (const a of lista(doc.alertas_24h)) if (!vistos.has(chaveAlerta(a))) { vistos.add(chaveAlerta(a)); alertas.push(a); }
    return { central: { ...base, ordens, canais, alertas }, rever };
  }

  return { FORMATO, LIMITE, valido, proximoDesde, juntar };
});
