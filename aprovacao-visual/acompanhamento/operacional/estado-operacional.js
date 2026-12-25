/*
 * estado_operacional (D1, contrato real e8b99c1, JOANA-OPERACIONAL/2) no acompanhamento D1–D8 (D6, 25/12/2026) — junção sem dependências.
 *
 * O documento é uma leitura consolidada da Central com cursor: traz o que mudou desde a leitura anterior. Aqui ele é somado à última leitura
 * completa (GET /pts/v1/painel/central), para o painel não repetir as leituras grandes a cada atualização. Nada é deduzido: se o documento não
 * basta para saber o que houve, `rever` diz por quê e a ponte faz UMA leitura completa.
 *
 * O cursor é opaco (JO2~…): volta exatamente como veio, e só depois de a página ter sido somada. ha_mais = há outra página. Linha repetida sai pelo id.
 *
 * Uso: EstadoOperacional.juntar(central, doc, anterior, cursorEnviado) → { central, rever: [motivos] }
 */
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica();
  else raiz.EstadoOperacional = fabrica();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const FORMATO = "JOANA-OPERACIONAL/2";
  const ABERTAS = new Set(["pendente", "acionada", "recebida", "em_execucao", "impedida"]);
  const ms = (t) => { const n = Date.parse(t); return Number.isFinite(n) ? n : null; };
  const lista = (v) => (Array.isArray(v) ? v : []);

  function valido(doc) { return !!doc && doc.v === FORMATO && Array.isArray(doc.agentes) && Array.isArray(doc.ordens_abertas) && ms(doc.lido_em) != null; }

  /** até 5 tarefas (limite do contrato) das ordens impedidas mais recentes: na mesma leitura a Central diz quais finalidades estão ocupadas */
  function tarefasImpedidas(central) {
    const imp = lista(central && central.ordens).filter((o) => o.estado === "impedida" && /^TSK-\d{8}-[A-Z0-9]{5,8}$/.test(o.tarefa || "")).sort((a, b) => ms(b.criada_em) - ms(a.criada_em));
    return [...new Set(imp.map((o) => o.tarefa))].slice(0, 5);
  }

  const seg = (t) => Math.floor(ms(t) / 1000);   // as duas leituras podem trazer a hora com precisão diferente
  const chaveFase = (a) => a.fase + "|" + seg(a.em) + "|" + (a.por || "");
  const chaveAlerta = (a) => a.tipo + "|" + seg(a.em) + "|" + (a.agente || "");

  /** soma o documento à leitura completa; `pedido` é o cursor enviado (serve para notar cursor que não anda) */
  function juntar(central, doc, anterior, pedido) {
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
      const id = a.id == null ? null : String(a.id);   // com id, repetição é o mesmo id; duas fases no mesmo segundo continuam duas
      const igual = (id && o.atividade.find((b) => b.id === id)) || o.atividade.find((b) => chaveFase(b) === chaveFase(a) && (!id || !b.id));
      if (igual) { if (id) o.atividade[o.atividade.indexOf(igual)] = { ...igual, id }; return id ? o.atividade.find((b) => b.id === id) : igual; }
      const nova = { fase: a.fase, em: a.em, por: a.por, detalhe: a.detalhe || "", ...(id ? { id } : {}) };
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
      const c = o.atividade.find((a) => a.fase === "conclusao" && seg(a.em) === seg(e.em));
      if (c && e.entrega && !/ENTREGA:\s*repo=/.test(c.detalhe || ""))   // o detalhe vem limpo e cortado em 300: a linha de entrega vem à parte
        c.detalhe = ((c.detalhe || "") + " ENTREGA: repo=" + e.entrega.repo + " ramo=" + e.entrega.ramo + " commit=" + e.entrega.commit).trim();
    }
    // ordens que estavam abertas e saíram da lista. Com novidades por ler, a fase de encerramento ainda pode chegar. As abertas vêm em páginas (no prazo
    // primeiro, depois as vencidas, sempre da mais antiga): numa página incompleta só dá para afirmar o que é anterior à última linha, já entre as vencidas
    const parcial = !!(doc.ordens_abertas_resumo && doc.ordens_abertas_resumo.ha_mais), fim = doc.ordens_abertas[doc.ordens_abertas.length - 1];
    const ate = !parcial ? ms(doc.lido_em) : fim && fim.vencida === true ? ms(fim.criada_em) : null;
    if (ate != null && doc.ha_mais !== true) for (const o of ordens) {
      if (o.tipo === "controle" || !ABERTAS.has(o.estado) || abertas.has(o.codigo)) continue;
      if (ms(o.criada_em) == null || ms(o.criada_em) > ate) continue;
      const u = o.atividade[o.atividade.length - 1];
      if (u && u.fase === "conclusao") o.estado = "concluida";
      else if (u && u.fase === "cancelada") o.estado = "cancelada";
      else rever.push("a ordem " + o.codigo + " saiu da lista de abertas sem fase de encerramento");
    }
    if (lista(doc.continuidade && doc.continuidade.avisos).some((a) => a && a.tipo === "cursor_futuro")) rever.push("a Central recomeçou a leitura (o cursor estava à frente do banco)");
    if (doc.ha_mais && pedido && doc.cursor === pedido) rever.push("o cursor não avançou");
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

  return { FORMATO, valido, tarefasImpedidas, juntar };
});
