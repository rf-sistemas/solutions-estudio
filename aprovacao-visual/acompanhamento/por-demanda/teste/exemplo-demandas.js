/* Exemplo FICTÍCIO do acompanhamento por demanda (testes e demonstração offline). Nenhum dado real.
 * Parte do exemplo do painel D1–D8 (teste/exemplo-ficticio.js) e acrescenta demandas, histórico, ordens e commits que citam as demandas. */
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica(require("../../teste/exemplo-ficticio.js"));
  else raiz.ACOMP_DEMANDAS_FICTICIO = fabrica(raiz.ACOMP_FICTICIO);
})(typeof self !== "undefined" ? self : this, function (base) {
  const E = JSON.parse(JSON.stringify(base));
  const H = (h) => new Date(Date.parse("2027-01-10T15:00:00Z") - h * 3600000).toISOString();
  const ev = (h, por, texto) => ({ quando: H(h), por, texto });
  const ord = (codigo, para, estado, texto, fases, tipo = "executar") => ({ codigo, para, tipo, estado, prioridade: "normal", origem: "joana_mcp", tarefa: null, texto,
    criada_em: fases[0][1], atualizada_em: fases[fases.length - 1][1], atividade: fases.map(([fase, em, por, detalhe]) => ({ fase, em, por, detalhe: detalhe || "" })) });
  E.central.ordens.push(
    ord("ORD-FICT-D104", "dev1-claude", "em_execucao", "Demanda nº 104 — relatório fictício de vendas", [["emitida", H(5.5), "joana"], ["recebida", H(5.2), "dev1-claude"], ["execucao", H(5), "dev1-claude"], ["andamento", H(1.5), "dev1-claude", "metade pronta"]]),
    ord("ORD-FICT-B107", "desenvolvedor-2", "impedida", "Demanda 107 · ajuste fictício da fila", [["emitida", H(20), "joana"], ["recebida", H(19.5), "desenvolvedor-2"], ["impedimento", H(19), "desenvolvedor-2", "aguardando credencial fictícia de homologação"]]),
    ord("ORD-FICT-C106", "desenvolvedor-3", "concluida", "Demanda 106 · auditar a entrega fictícia", [["emitida", H(30), "joana"], ["recebida", H(29), "d3-hml"], ["conclusao", H(27), "d3-hml", "parecer: APTO, sem apontamentos"]], "auditar"),
  );
  E.demandas = [
    { id: 101, titulo: "Demanda fictícia em teste", status: "em_teste", projeto: "teste", criado_em: H(80), atualizado_em: H(10),
      eventos: [ev(80, "joana", "Demanda registrada pela Joana."), ev(10, "joana", "Em teste com o D5; aguardando a entrega do D4 para revisar.")] },
    { id: 102, titulo: "Demanda fictícia concluída", status: "concluida", projeto: "teste", criado_em: H(30), atualizado_em: H(0.5), eventos: [ev(30, "joana", "Demanda registrada pela Joana.")] },
    { id: 103, titulo: "Demanda fictícia com status desconhecido", status: "outro", projeto: null, criado_em: H(9), atualizado_em: H(5), eventos: [] },
    { id: 104, titulo: "Relatório fictício de vendas", status: "em_desenvolvimento", projeto: "teste", criado_em: H(6), atualizado_em: H(5.5),
      eventos: [ev(6, "joana", "Demanda registrada pela Joana. Ordem emitida ao D1.")] },
    { id: 105, titulo: "Demanda fictícia esquecida", status: "registrada", projeto: "teste", criado_em: H(240), atualizado_em: H(240),
      eventos: [ev(240, "joana", "Demanda registrada pela Joana.")] },
    { id: 106, titulo: "Tela fictícia para aprovar", status: "aguardando_validacao", projeto: "teste", criado_em: H(50), atualizado_em: H(26),
      eventos: [ev(50, "joana", "Demanda registrada pela Joana."), ev(26, "joana", "Entrega conferida; aguardando aprovação do Renato.")] },
    { id: 107, titulo: "Fila fictícia com apontamentos", status: "em_desenvolvimento", projeto: "teste", criado_em: H(40), atualizado_em: H(20),
      eventos: [ev(40, "joana", "Demanda registrada pela Joana."), ev(18, "joana", "D5 reprovou a primeira entrega; D8 precisa corrigir.")] },
    { id: 108, titulo: "Demanda fictícia distribuída sem início", status: "registrada", projeto: "teste", criado_em: H(30), atualizado_em: H(29),
      eventos: [ev(30, "joana", "Demanda registrada pela Joana."), ev(29, "joana", "Distribuição: D2 implementa; D3 audita depois.")] },
    { id: 109, titulo: "Pergunta fictícia pelo Estúdio", status: "registrada", projeto: "teste", origem: "estudio", criado_em: H(3), atualizado_em: H(3),
      eventos: [ev(3, "estudio", "Pedido DEM-FICT registrado pelo Solutions Estúdio. Solicitante: operador fictício."), ev(2.5, "joana:estudio", "Recebi o pedido fictício."), ev(1, "estudio:Operador", "Mensagem fictícia do operador.")] },
    { id: 110, titulo: "Demanda fictícia com prazo vencido", status: "em_desenvolvimento", projeto: "teste", criado_em: H(48), atualizado_em: H(4), prazo: H(2),
      eventos: [ev(48, "joana", "Demanda registrada pela Joana. Prazo combinado com o solicitante.")] },
  ];
  E.repositorio.push(
    { repo: "exemplo/ficticio", ramo: "claude/d6-tela-106", sha: "f106f10", em: H(28), titulo: "D6 · Demanda 106 · tela fictícia entregue para aprovação" },
    { repo: "exemplo/ficticio", ramo: "claude/d8-fila-107", sha: "a107a10", em: H(24), titulo: "D8 · Demanda 107 · fila fictícia (1ª entrega)" },
    { repo: "exemplo/ficticio", ramo: "claude/d5-auditoria-107", sha: "d5107d5", em: H(18.5), titulo: "D5 · Demanda 107 · NÃO APTO: 2 apontamentos na fila fictícia" },
    { repo: "exemplo/ficticio", ramo: "claude/d6-prazo-110", sha: "e110e11", em: H(4), titulo: "D6 · Demanda 110 · primeira parte fictícia" },
  );
  return E;
});
