/* Linha do tempo FICTÍCIA de um acionamento sem recebimento, com os textos que a Central do HML grava (central_ciclo e pts_central, 25/12). Nenhum dado real.
   cenario(min, opções) devolve a mesma situação nas duas leituras: { central } (completa) e { doc } (JOANA-OPERACIONAL/2), `min` minutos depois do 1º acionamento. */
(function (raiz) {
  const F = typeof module === "object" && module.exports ? require("./exemplo-operacional.js") : raiz.OPERACIONAL_FICTICIO;
  const T0 = Date.parse(F.AGORA), iso = (m) => new Date(T0 + m * 60000).toISOString();
  const COD = "ORD-FICT-ESP", TAR = "TSK-20270110-FICT01", AG = "dev1-claude", EST = { emitida: "pendente", acionamento: "acionada", retomada: "pendente", impedimento: "impedida", recebida: "recebida", sessao_iniciada: "recebida", execucao: "em_execucao", conclusao: "concluida" };
  const FASES = { emitida: [-0.1, "emitida", "joana", "assinada por joana (MCP)"], acionada: [0, "acionamento", "central", "canal claude_code_api chamado pela função (acionamento 1)"],
    falha503: [0.03, "acionamento_falhou", "central", "canal respondeu 503: serviço indisponível"], retomada: [20, "retomada", "central", "sem sessão em 20 min: reacionamento automático 1 de 1"],
    redisparo: [21, "acionamento", "central", "canal claude_code_api chamado pela função (acionamento 2, retomada)"], desistiu: [41, "impedimento", "central", "sem sessão depois do reacionamento automático; precisa do Renato"] };
  /** CENTRAL-LIMITES/1 com os números que o HML usava em 25/12 (exemplo: o painel não os conhece) */
  const limitesHml = (min) => ({ v: "CENTRAL-LIMITES/1", lido_em: iso(min), ciclo: { periodo_s: 120, acionamento_apos_s: 65 }, agentes: [[AG, 20, 25], ["desenvolvedor-2", 20, 25], ["desenvolvedor-3", 45, 60]]
    .map(([agente, prazo_sessao_min, validade_min_min]) => ({ agente, prazo_sessao_min, retomadas_max: 1, validade_min_min })) });
  const nome = (k) => (Array.isArray(k) ? k : FASES[k]);
  /** fases: nomes acima ou [min, fase, por, detalhe, sessao]; só entram as que já aconteceram em `min` */
  function cenario(min, { fases = ["emitida", "acionada", "retomada", "redisparo", "desistiu"], pode = true, validade = 480, desde = -Infinity, ultimo = "aceito", outras = [], limites = limitesHml(min) } = {}) {
    const todas = [{ codigo: COD, fases, validade }, ...outras].map((x, k) => ({ ...x, lista: x.fases.map(nome).filter((f) => f[0] <= min).map((f, i) => ({ id: 500 + k * 50 + i, fase: f[1], em: iso(f[0]), por: f[2], detalhe: f[3] || "", sessao: f[4] || null })) }));
    const linhas = todas.filter((x) => x.lista.length).map((x) => { const e = [...x.lista].reverse().find((a) => EST[a.fase]); return { ...x, estado: EST[e.fase], ult: x.lista[x.lista.length - 1], venc: x.validade <= min }; });
    const c = { ...(limites ? { limites } : {}), alertas: [], canais: F.central().canais, ordens: linhas.map((x) => ({ codigo: x.codigo, para: AG, tipo: "executar", estado: x.estado, tarefa: TAR, texto: "Pedido fictício", criada_em: x.lista[0].em, atualizada_em: x.ult.em, expira_em: iso(x.validade),
      atividade: x.lista.map(({ id, ...a }) => a) })) };
    const curso = linhas.filter((x) => ["acionada", "recebida", "em_execucao"].includes(x.estado)).map((x) => x.codigo), livre = pode && !curso.length;
    const d = F.doc(); d.lido_em = iso(min); d.cursor = "JO2~" + (900 + Math.round(min)) + "~1~~~~~0~~~~0"; d.tarefas = []; if (limites) d.limites = limites; d.agentes = [{ ...d.agentes.find((a) => a.agente === AG), pode_emitir_agora: livre, motivo: curso.length ? "agente com ordem em curso: " + curso.join(", ") : livre ? "livre" : "ordem em recuperação automática",
      em_curso: curso.length ? curso : null, acionamentos: { ultimo_em: (linhas.flatMap((x) => x.lista).filter((a) => a.fase === "acionamento").at(-1) || {}).em || null, ultimo_resultado: ultimo, intervalo_livre_em: null } }];
    const ab = linhas.filter((x) => x.estado !== "concluida").map((x) => ({ codigo: x.codigo, para: AG, tarefa: TAR, tipo: "executar", finalidade: null, estado: x.estado, criada_em: x.lista[0].em, expira_em: iso(x.validade), vencida: x.venc, ultima_fase: { fase: x.ult.fase, em: x.ult.em, por: x.ult.por } }));
    d.ordens_abertas = [...ab.filter((x) => !x.vencida), ...ab.filter((x) => x.vencida)]; d.ordens_abertas_resumo = { total: ab.length, exibidas: ab.length, ha_mais: false };
    d.novidades = { eventos: [], entregas_confirmadas: [], fases: linhas.flatMap((x) => x.lista.filter((a) => a.em > (desde === -Infinity ? "" : iso(desde))).map((a) => ({ id: a.id, codigo: x.codigo, para: AG, tarefa: TAR, fase: a.fase, por: a.por, em: a.em,
      detalhe: ["emitida", "retomada"].includes(a.fase) ? null : a.detalhe }))) };   // como na função real: retomada vem sem detalhe, e a sessão não vem
    return { agora: iso(min), central: c, doc: d };
  }
  const X = { cenario, limitesHml, iso, COD, TAR, AG, F };
  if (typeof module === "object" && module.exports) module.exports = X; else raiz.ESPERA_FICTICIA = X;
})(typeof self !== "undefined" ? self : this);
