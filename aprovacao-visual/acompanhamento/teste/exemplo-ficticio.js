/* Exemplo FICTÍCIO (testes e demonstração offline). Nenhum dado real: códigos, textos e datas inventados. */
(function (raiz) {
  const H = (h) => new Date(Date.parse("2027-01-10T15:00:00Z") - h * 3600000).toISOString();
  const ord = (codigo, para, estado, tarefa, texto, fases, tipo = "executar") => ({ codigo, para, tipo, estado, prioridade: "normal", origem: "joana_mcp", tarefa, texto,
    criada_em: fases[0] ? fases[0][1] : H(1), atualizada_em: fases.length ? fases[fases.length - 1][1] : H(1),
    atividade: fases.map(([fase, em, por, detalhe]) => ({ fase, em, por, detalhe: detalhe || "" })) });
  const entrada = {
    agora: "2027-01-10T15:00:00Z",
    central: {
      ordens: [
        ord("ORD-FICT-A1", "dev1-claude", "em_execucao", "TSK-FICT-ALFA", "DESTINATÁRIO: DESENVOLVEDOR 1 — Montar a tela fictícia de cadastro", [["emitida", H(5), "joana"], ["acionamento", H(4.9), "central"], ["recebida", H(4.5), "dev1-claude"], ["sessao_iniciada", H(4.4), "dev1-claude"], ["execucao", H(4), "dev1-claude"]]),
        ord("ORD-FICT-A2", "dev1-claude", "concluida", "TSK-FICT-ALFA", "Primeira parte da tela fictícia", [["emitida", H(30), "joana"], ["recebida", H(29), "dev1-claude"], ["conclusao", H(26), "dev1-claude", "entregue no ramo fictício. ENTREGA: repo=exemplo/ficticio ramo=claude/d1-exemplo commit=abcdef1234"]]),
        ord("ORD-FICT-A3", "dev1-claude", "cancelada", "TSK-FICT-ALFA", "Pedido repetido", [["emitida", H(31), "joana"], ["cancelada", H(30.5), "joana"]]),
        ord("ORD-FICT-A4", "dev1-claude", "concluida", "TSK-FICT-ALFA", "Ajuste de texto", [["emitida", H(20), "joana"], ["recebida", H(19), "dev1-claude"], ["conclusao", H(18), "dev1-claude"]]),
        ord("ORD-FICT-B1", "desenvolvedor-2", "impedida", "TSK-FICT-BETA", "[nota convertida] DESTINATÁRIO — D2 · Conferir a fila fictícia", [["emitida", H(50), "joana"], ["impedimento", H(49), "central", "central: agente bloqueado pela política: exemplo fictício de bloqueio {\"cifra\":\"x\"}"]], "informar"),
        ord("ORD-FICT-C1", "desenvolvedor-3", "pendente", "TSK-FICT-GAMA", "Auditar a entrega fictícia", [["emitida", H(40), "joana"]], "auditar"),
        ord("ORD-FICT-C2", "desenvolvedor-3", "concluida", "TSK-FICT-GAMA", "Parecer fictício", [["emitida", H(60), "joana"], ["recebida", H(59), "d3-hml"], ["execucao", H(58.5), "d3-hml"], ["conclusao", H(58), "d3-hml", "parecer 0000000"]], "auditar"),
        ord("ORD-FICT-C3", "desenvolvedor-3", "impedida", "TSK-FICT-GAMA", "Pedido fictício anterior ao parecer", [["emitida", H(62), "joana"], ["impedimento", H(61.9), "central", "intervalo mínimo do canal (30 min) desde o último acionamento"]], "auditar"),
        ord("ORD-FICT-X", "dev1-claude", "concluida", null, "controle da janela", [["emitida", H(2), "central"]], "controle"),
      ],
      alertas: [{ tipo: "ordem_impedida", agente: "desenvolvedor-2", em: H(49), detalhe: "ordem ORD-FICT-B1 impedida pela central (bloqueado)" }],
      canais: [{ agente: "dev1-claude", tipo: "claude_code_api", ativo: true, limite_dia: 12 }, { agente: "desenvolvedor-2", tipo: "claude_code_api", ativo: true, limite_dia: 12 }, { agente: "desenvolvedor-3", tipo: "github_dispatch", ativo: false, limite_dia: 6 }],
    },
    resumo: {
      agentes: [
        { id: "dev1-claude", ativo: true, modo: "manual", situacao: "disponivel", ultimo_batimento: H(0.2), prazo_execucao_min: 120 },
        { id: "desenvolvedor-2", ativo: true, modo: "manual", situacao: "disponivel", ultimo_batimento: H(0.1), prazo_execucao_min: 240 },
        { id: "desenvolvedor-3", ativo: true, modo: "github_dispatch", situacao: "parado", ultimo_batimento: null, prazo_execucao_min: 240 },
      ],
      tarefas: [
        { id: "TSK-FICT-ALFA", estado: "atribuida", executor: "dev1-claude", titulo: "Tela fictícia" },
        { id: "TSK-FICT-ENTREGA", estado: "aguardando_aprovacao", executor: "dev1-claude", titulo: "Entrega fictícia para aprovar", atualizado_em: H(3) },
        { id: "TSK-FICT-TESTE", estado: "aguardando_aprovacao", executor: "dev1-claude", titulo: "Teste técnico antigo", atualizado_em: H(300) },
      ],
      decisoes: [{ id: 901, tarefa: "TSK-FICT-TESTE", motivo: "aprovacao", criado_em: H(300) }, { id: 902, tarefa: "TSK-FICT-ENTREGA", motivo: "aprovacao", criado_em: H(3) }],
    },
    classes: [{ decisao: 901, classe: "teste_tecnico", id: 1 }],
    demandas: [
      { id: 101, titulo: "Demanda fictícia em teste", status: "em_teste", projeto: "teste", atualizado_em: H(10) },
      { id: 102, titulo: "Demanda fictícia concluída", status: "concluida", projeto: "teste", atualizado_em: H(0.5) },
      { id: 103, titulo: "Demanda fictícia com status desconhecido", status: "outro", projeto: null, atualizado_em: H(5) },
    ],
    repositorio: [
      { repo: "exemplo/ficticio", ramo: "claude/d4-exemplo", sha: "aaaaaaa", em: H(1), titulo: "D4 · Demanda 101: passo fictício" },
      { repo: "exemplo/ficticio", ramo: "claude/d4-outro", sha: "bbbbbbb", em: H(30), titulo: "D4 · passo antigo" },
      { repo: "exemplo/ficticio", ramo: "claude/d7-exemplo", sha: "ccccccc", em: H(20), titulo: "D7 · Demanda nº 101: integração fictícia" },
      { repo: "exemplo/ficticio", ramo: "claude/d1-exemplo", sha: "eeeeeee", em: H(10), titulo: "D1 · passo fictício mais antigo que a fase da Central" },
      { repo: "exemplo/ficticio", ramo: "outro-ramo", sha: "ddddddd", em: H(0.5), titulo: "sem dono" },
    ],
    registro: [{ id: "dev1-claude", apelido: "D1", papel: "executor", situacao: "ativo" }, { id: "desenvolvedor-7", apelido: "D7", papel: "infraestrutura", situacao: "proposto" }],
    maestro: { versao: "MAESTRO-DISTRIBUICAO/1", em: H(0.1), simulado: true,
      agentes: [
        { id: "dev1-claude", apelido: "D1", areas: ["backend", "mcp"], estado: "livre", motivos: ["acionável pelo canal ponte-v2", "carga 24 h: 1/12"] },
        { id: "desenvolvedor-2", apelido: "D2", areas: ["ia"], estado: "indisponivel", motivos: ["Registro: situação suspenso"] },
        { id: "desenvolvedor-4", apelido: "D4", areas: ["coordenacao", "canal"], estado: "fora_do_registro", motivos: ["não está no Registro de Agentes"] },
        { id: "desenvolvedor-6", apelido: "D6", areas: ["visual"], estado: "a_confirmar", motivos: ["canal com estado desconhecido"] },
      ],
      sugestoes: [{ agente: "dev1-claude", apelido: "D1", demanda: "DM-FICT-1", titulo: "Demanda fictícia sugerida", tipo: "executar", motivo: ["prioridade 4", "especialidade principal (mcp)"] }],
      impedimentos: [{ tipo: "fora_do_registro", quem: "D4, D8", motivo: "não está no Registro de Agentes — cadastrar (D7) e autorizar (Renato)", para: "joana" }] },
    /* sessões manuais fictícias (SESSAO-MANUAL/1): trabalho fora do Maestro registrado pelo próprio desenvolvedor */
    sessoes: [
      { formato: "SESSAO-MANUAL/1", sessao_id: "manual-d4-ficticia", dev: "D4", tipo: "inicio", em: H(2), demanda: 101, proximo_sinal_min: 30, texto: "Integrar o canal fictício ao painel" },
      { formato: "SESSAO-MANUAL/1", sessao_id: "manual-d4-ficticia", dev: "D4", tipo: "andamento", em: H(0.3), texto: "canal respondendo; faltam os testes" },
      { formato: "SESSAO-MANUAL/1", sessao_id: "manual-d5-ficticia", dev: "D5", tipo: "inicio", em: H(6), demanda: 101, texto: "Revisar a demanda fictícia 101" },
      { formato: "SESSAO-MANUAL/1", sessao_id: "manual-d5-ficticia", dev: "D5", tipo: "aguardando", em: H(1), texto: "aguardando a entrega do D4 para revisar" },
      { formato: "SESSAO-MANUAL/1", sessao_id: "manual-d6-ficticia", dev: "D6", tipo: "inicio", em: H(5), demanda: 102, texto: "Ajustar a tela fictícia" },
      { formato: "SESSAO-MANUAL/1", sessao_id: "manual-d6-ficticia", dev: "D6", tipo: "conclusao", em: H(0.5), texto: "tela fictícia entregue", disponivel: true,
        entrega: { repo: "exemplo/ficticio", ramo: "claude/d6-exemplo", commit: "1234abc" } },
      { formato: "SESSAO-MANUAL/1", sessao_id: "manual-d8-ficticia", dev: "D8", tipo: "inicio", em: H(9), texto: "Validação ponta a ponta fictícia" },
      { formato: "SESSAO-MANUAL/1", sessao_id: "manual-d8-ficticia", dev: "D8", tipo: "impedimento", em: H(8), texto: "ambiente de homologação fictício fora do ar" },
      { formato: "SESSAO-MANUAL/1", sessao_id: "manual-d9-invalida", dev: "D9", tipo: "inicio", em: H(1), texto: "evento inválido (não existe D9)" },
      { formato: "SESSAO-MANUAL/1", sessao_id: "atual", dev: "D7", tipo: "andamento", em: H(1), texto: "sem sessão aberta: ignorado" },
    ],
    fontes: [{ nome: "Exemplo fictício", situacao: "ok", detalhe: "dados inventados para teste" }],
  };
  if (typeof module === "object" && module.exports) module.exports = entrada; else raiz.ACOMP_FICTICIO = entrada;
})(typeof self !== "undefined" ? self : this);
