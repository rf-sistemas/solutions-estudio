/*
 * Mudanças de estado dos desenvolvedores D1–D8 → eventos para a Joana (D6, 21/12/2026). Sem dependências além do núcleo.
 *
 * Pedido da Joana: integração automática do Resumo, sem o Renato copiar e encaminhar. Este módulo NÃO cria canal novo:
 * os eventos têm chave determinística e vão para o que já existe — pts_hml.alertas (chave única) → central_avisos (MCP, D1 B9)
 * e, se o Renato ligar, o MCP Events v0.2 do D1. Ver CONTRATO-RESUMO-AUTOMATICO.md.
 *
 * Evento ACOMPANHAMENTO-EVENTO/1:
 *   { formato, chave, tipo: inicio|conclusao|impedimento|disponivel, dev, em, fonte, ref, demanda, ordem, resumo, entrega,
 *     alertar, validoAte?, geraOrdem: false }
 * A chave vem SÓ da evidência (dev + tipo + fonte + referência + horário da evidência). Ler os mesmos dados de novo dá a mesma chave:
 * reprocessar nunca duplica. Travas (item 5 do pedido):
 *   T1 leitura antiga (geradoEm além de maxLeituraMin) ou fonte principal com falha → nenhum evento;
 *   T2 dados simulados ou fictícios (Maestro simulado não decide; origem ≠ "real") → nenhum evento;
 *   T3 evidência anterior ao cursor ou fora da janela → vai para "historico" (não alerta);
 *   T4 evidência no futuro (mais de 5 min) → descartada;
 *   T5 chave repetida no mesmo lote → uma vez só (e o banco tem chave única);
 *   T6 evento nunca é ordem: geraOrdem=false; "disponivel" vale só até validoAte (10 min, a mesma regra DS-A6 do Maestro).
 */
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica();
  else raiz.AcompanhamentoMudancas = fabrica();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const FORMATO = "ACOMPANHAMENTO-EVENTO/1";
  const TIPOS = ["inicio", "conclusao", "impedimento", "disponivel"];
  const ms = (t) => { const n = Date.parse(t); return Number.isFinite(n) ? n : null; };
  const iso = (n) => new Date(n).toISOString();
  const PADRAO = { maxLeituraMin: 10, janelaMin: 120, validadeDisponivelMin: 10, futuroMin: 5, recuoMin: 30 };
  const ROTULO = { inicio: "começou", conclusao: "concluiu", impedimento: "ficou impedido", disponivel: "está disponível" };
  const FONTE_CHAVE = { "Central": "central", "sessão manual": "sessao", "Central (registrado pelo agente)": "central" };
  const curto = (t, n = 140) => { const s = String(t == null ? "" : t).replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s; };

  /** chave determinística: só a evidência entra (nada de hora da leitura nem contador) */
  function chave(dev, tipo, fonte, ref, em) {
    return ["acomp", dev, tipo, FONTE_CHAVE[fonte] || String(fonte).toLowerCase().replace(/[^a-z0-9]+/g, "_"), String(ref || "-").replace(/[^A-Za-z0-9._:-]/g, "_").slice(0, 80), iso(ms(em))].join(":");
  }

  /** o que a evidência de cada desenvolvedor diz, sem comparar com leitura anterior (por isso reprocessar é seguro) */
  function evidencias(d) {
    const m = d.monitor, out = [];
    if (!m) return out;
    if (m.atual && m.situacao.chave === "trabalhando")
      out.push({ tipo: "inicio", em: m.atual.inicio, fonte: m.atual.fonte, ref: m.atual.sessao || m.atual.ordem, ordem: m.atual.ordem || null, demanda: m.atual.demanda ?? null, resumo: curto(m.atual.texto) });
    // todas as conclusões registradas pelo próprio dev (Central e sessão manual); a janela e o cursor decidem o que é novo
    for (const c of m.conclusoes || []) out.push({ tipo: "conclusao", em: c.em, fonte: c.fonte, ref: c.sessao || c.ordem, ordem: c.ordem, demanda: c.demanda, resumo: curto(c.texto), entrega: c.entrega });
    if (m.situacao.chave === "impedido" && m.motivo)
      out.push({ tipo: "impedimento", em: m.motivo.em, fonte: m.motivo.fonte, ref: m.sessaoAberta && m.motivo.fonte === "sessão manual" ? m.sessaoAberta.sessao_id : (d.impedimentos[0] || {}).codigo, ordem: (d.impedimentos[0] || {}).codigo || null, demanda: null, resumo: curto(m.motivo.texto) });
    if (m.situacao.chave === "disponivel")
      out.push({ tipo: "disponivel", em: m.situacao.provaEm, fonte: (m.situacao.provas[0] || "").split(":")[0].replace(/^sessão manual .*/, "sessão manual") || "fonte", ref: "disponivel", ordem: null, demanda: null, resumo: curto(m.situacao.provas[0]) });
    return out.filter((e) => e.em && ms(e.em) != null);
  }
  /**
   * detectar(painel, opc) → { estado, eventos[], historico[], descartados[], cursor }
   *   opc: { agora, cursor (ISO: o último instante já processado), origem: "real"|"simulacao"|"ficticio", maxLeituraMin, janelaMin }
   */
  function detectar(painel, opc) {
    const o = Object.assign({}, PADRAO, Object.fromEntries(Object.entries(opc || {}).filter(([, v]) => v != null)));
    const agora = ms(o.agora) ?? Date.now();
    const res = { formato: "ACOMPANHAMENTO-MUDANCAS/1", estado: "ok", motivo: null, eventos: [], historico: [], descartados: [], cursor: o.cursor || null, lidoEm: painel && painel.geradoEm };
    if (!painel || !Array.isArray(painel.desenvolvedores)) return Object.assign(res, { estado: "sem_leitura", motivo: "nenhuma leitura" });
    if (o.origem !== "real") return Object.assign(res, { estado: "simulacao", motivo: "dados simulados ou fictícios não geram eventos" });
    const idade = agora - ms(painel.geradoEm);
    if (!(idade <= o.maxLeituraMin * 60000)) return Object.assign(res, { estado: "leitura_antiga", motivo: "leitura de " + Math.round(idade / 60000) + " min (limite " + o.maxLeituraMin + " min): nada é gerado com dado velho" });
    const falha = (painel.fontes || []).find((f) => /^(Central|Registro do PTS)/.test(f.nome || "") && f.situacao === "falha");
    if (falha) return Object.assign(res, { estado: "fonte_com_falha", motivo: falha.nome + ": " + (falha.detalhe || "falha") });
    // recuo: evidência que chega atrasada (sessão registrada depois que o cursor andou) ainda entra; a chave única impede duplicar
    const desde = Math.max(agora - o.janelaMin * 60000, o.cursor ? ms(o.cursor) - o.recuoMin * 60000 : -Infinity);
    const vistos = new Set();
    for (const d of painel.desenvolvedores) for (const e of evidencias(d)) {
      const t = ms(e.em);
      const ev = { formato: FORMATO, chave: chave(d.apelido, e.tipo, e.fonte, e.ref, e.em), tipo: e.tipo, dev: d.apelido, em: iso(t), fonte: e.fonte, ref: e.ref || null,
        demanda: e.demanda, ordem: e.ordem, resumo: e.resumo, entrega: e.entrega || null, texto: d.apelido + " " + ROTULO[e.tipo] + (e.resumo ? ": " + e.resumo : ""),
        alertar: e.tipo === "conclusao", geraOrdem: false };
      if (e.tipo === "disponivel") ev.validoAte = iso(Math.min(agora, ms(painel.geradoEm)) + o.validadeDisponivelMin * 60000);
      if (vistos.has(ev.chave)) continue;
      vistos.add(ev.chave);
      if (t > agora + o.futuroMin * 60000) { res.descartados.push({ chave: ev.chave, motivo: "evidência no futuro" }); continue; }
      if (t <= desde) { res.historico.push(Object.assign(ev, { alertar: false })); continue; }
      res.eventos.push(ev);
    }
    res.eventos.sort((a, b) => ms(a.em) - ms(b.em));
    res.cursor = iso(Math.max(ms(o.cursor) || 0, ...res.eventos.map((e) => ms(e.em)), Math.min(agora, ms(painel.geradoEm)) - 0));
    return res;
  }

  /** transições de situação entre duas leituras (informativo: "D3 passou de 🟡 para 🟢") */
  function transicoes(anterior, atual) {
    const a = Object.fromEntries(((anterior && anterior.desenvolvedores) || []).map((d) => [d.apelido, d.monitor.situacao.chave]));
    return ((atual && atual.desenvolvedores) || []).filter((d) => a[d.apelido] && a[d.apelido] !== d.monitor.situacao.chave)
      .map((d) => ({ dev: d.apelido, de: a[d.apelido], para: d.monitor.situacao.chave }));
  }

  /** linha do pts_hml.alertas (o que o D1 grava; agente só se for um dos ids da Central, detalhe em JSON curto, sem texto livre longo) */
  const TIPO_ALERTA = { inicio: "dev_iniciou", conclusao: "dev_concluiu", impedimento: "dev_impedido", disponivel: "dev_disponivel" };
  function paraAlerta(ev) {
    return { chave: ev.chave, tipo: TIPO_ALERTA[ev.tipo], dev: ev.dev, ordem_codigo: ev.ordem, em: ev.em,
      detalhe: JSON.stringify({ formato: FORMATO, dev: ev.dev, tipo: ev.tipo, fonte: ev.fonte, ref: ev.ref, demanda: ev.demanda, ordem: ev.ordem, em: ev.em,
        entrega: ev.entrega, validoAte: ev.validoAte || null, geraOrdem: false }) };
  }

  return { FORMATO, TIPOS, PADRAO, TIPO_ALERTA, chave, detectar, transicoes, paraAlerta, evidencias };
});
