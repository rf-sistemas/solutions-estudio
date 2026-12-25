/* Exemplo FICTÍCIO do estado_operacional (JOANA-OPERACIONAL/2), com os mesmos campos da função do D1 (e8b99c1). Nenhum dado real. */
(function (raiz) {
  const AGORA = "2027-01-10T15:00:00.000Z";
  const H = (h) => new Date(Date.parse(AGORA) - h * 3600000).toISOString();
  const ordem = (codigo, para, estado, h, fases, tarefa = "TSK-FICT-ALFA") => ({ codigo, para, tipo: "executar", estado, tarefa, texto: "Pedido fictício " + codigo, criada_em: H(h),
    atividade: [{ fase: "emitida", em: H(h), por: "joana", detalhe: "" }, ...fases.map(([fase, em, por, detalhe]) => ({ fase, em: H(em), por, detalhe: detalhe || "" }))] });
  const aberta = (codigo, para, estado, h, vencida, [fase, em, por], finalidade = null, tarefa = "TSK-FICT-ALFA") => ({ codigo, para, tarefa, tipo: "executar", finalidade, estado, criada_em: H(h), expira_em: H(vencida ? h - 2 : -8), vencida,
    ultima_fase: { fase, em: H(em), por } });
  const canais = () => [{ agente: "dev1-claude", tipo: "claude_code_api", ativo: true }, { agente: "desenvolvedor-2", tipo: "claude_code_api", ativo: false }, { agente: "desenvolvedor-3", tipo: "claude_code_api", ativo: true }];
  const central = () => ({ alertas: [], canais: canais(), ordens: [   // a leitura completa, feita ANTES da ordem OP1
    ordem("ORD-FICT-OP2", "desenvolvedor-2", "impedida", 100, [["impedimento", 100, "central", "central: agente bloqueado pela política: decisão fictícia"]]),
    ordem("ORD-FICT-OP3", "desenvolvedor-3", "pendente", 90, []),
    ordem("ORD-FICT-OP4", "desenvolvedor-3", "concluida", 4, [["recebida", 3.9, "d3-hml"], ["conclusao", 3, "d3-hml", "parecer fictício"]]),
  ] });
  const resumo = () => ({ agentes: [{ id: "dev1-claude", ativo: true, situacao: "disponivel" }, { id: "desenvolvedor-2", ativo: true, situacao: "disponivel" }, { id: "desenvolvedor-3", ativo: false, situacao: "disponivel" }], tarefas: [], decisoes: [] });
  const agente = (id, pode, motivo, ativo, bloqueado, usados, qtd, ult, curso) => ({ agente: id, pode_emitir_agora: pode, motivo, canal: { ativo, tipo: "claude_code_api", intervalo_min: 10, limite_dia: 12 },
    saldo: { bloqueado, max_janela: 12, teto_24h: 24, usados_24h: usados, janela: "ORD-FICT-JAN", quantidade_janela: qtd, usados_janela: usados, saldo: qtd - usados },
    acionamentos: { ultimo_em: ult, ultimo_resultado: ult && "aceito", intervalo_livre_em: ult }, em_curso: curso });
  const doc = () => ({ v: "JOANA-OPERACIONAL/2", lido_em: AGORA, cursor: "JO2~900~1799593200000000~~~~~0~~~~0", ha_mais: false,
    continuidade: { inicio_de_varredura: true, restam: { fases: 0, eventos: 0 }, avisos: [] }, janela: { ordem: "ORD-FICT-JAN", inicio: H(5), fim: H(-8), minutos_restantes: 480, agentes: {}, tarefas_no_escopo: 1 }, ritmo_pos_piloto: "ligado",
    agentes: [agente("desenvolvedor-2", false, "agente bloqueado pela política: decisão fictícia", false, true, 0, 0, null, null),
      agente("desenvolvedor-3", true, "livre: a última sessão terminou com conclusão comprovada", true, false, 1, 6, H(4), null),
      agente("dev1-claude", false, "agente com ordem em curso: ORD-FICT-OP1", true, false, 4, 12, H(0.2), ["ORD-FICT-OP1"])],
    ordens_abertas: [aberta("ORD-FICT-OP1", "dev1-claude", "em_execucao", 0.21, false, ["execucao", 0.1, "dev1-claude"], "tela-nova-ficticia"),   // no prazo primeiro, depois as vencidas
      aberta("ORD-FICT-OP2", "desenvolvedor-2", "impedida", 100, true, ["impedimento", 100, "central"]), aberta("ORD-FICT-OP3", "desenvolvedor-3", "pendente", 90, true, ["emitida", 90, "joana"])],
    ordens_abertas_resumo: { total: 3, vencidas: 2, impedidas: 1, mais_antiga_em: H(100), exibidas: 3, ha_mais: false, abertas_apos: null },
    novidades: { fases: [["emitida", 0.21, "joana"], ["acionamento", 0.2, "central"], ["recebida", 0.15, "dev1-claude"], ["execucao", 0.1, "dev1-claude"]]
      .map(([fase, h, por], i) => ({ id: 101 + i, codigo: "ORD-FICT-OP1", para: "dev1-claude", tarefa: "TSK-FICT-ALFA", fase, por, em: H(h), detalhe: null })), eventos: [], entregas_confirmadas: [] },
    tarefas: [{ id: "TSK-FICT-ALFA", chaves_ocupadas: [{ codigo: "ORD-FICT-OP2", para: "desenvolvedor-2", finalidade: "executar", situacao: "impedida" }, { codigo: "ORD-FICT-OP1", para: "dev1-claude", finalidade: "tela-nova-ficticia", situacao: "em_andamento" }] }],
    decisoes_pendentes: [], alertas_24h: [], alertas_24h_total: 0, protecoes: [] });
  const F = { AGORA, H, ordem, aberta, central, resumo, doc };
  if (typeof module === "object" && module.exports) module.exports = F; else raiz.OPERACIONAL_FICTICIO = F;
})(typeof self !== "undefined" ? self : this);
