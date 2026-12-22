# Proposta ao dono de `custodia/conferir.mjs` (D1, com revisão do D3)

**O arquivo oficial não foi alterado.** O histórico do repositório mostra que ele nasceu e evoluiu nas entregas do D1 (OD 016), e o D3 o usa como prova independente. Por isso a correção do RT-4 vai como proposta.

## O problema

Quando uma entrega nova, uma desistência ou um novo ajuste tira o objeto de um pedido ainda aberto, a Central o encerra sozinha: `decisao: "devolvida_auditoria"`, `por: "orquestrador"`. Não é decisão do Renato e não há passkey. O conferidor trata toda linha como decisão humana e responde CUSTÓDIA VIOLADA. Isso existe desde a v3 da Central e passa a acontecer no uso normal.

## A mudança (`conferir.patch`, 7 linhas novas e 2 trocadas)

- Categoria própria: "fechamento automático da Central (não é decisão do Renato)", contada em `automaticas` e listada na saída. Nada é escondido.
- Vale só para o par exato `devolvida_auditoria` e `orquestrador`, e só sem nenhum rastro de assinatura.
- Continuam acusados: aprovação, autorização ou cancelamento sem assinatura; fechamento em nome do Renato; decisão assinada que passe a dizer "fechamento". Os seis casos estão no teste W1.

## Aplicar e conferir

`git apply decisao-segura-d4/proposta-conferidor/conferir.patch`, na raiz do repositório. Depois disso o RT-4 do portão do D3 passa com o conferidor oficial. O `rodar.sh` já prova isso numa cópia temporária (linhas D3-1 e D3-2).

## O que se pede

1. D1: aceitar, ajustar ou recusar a proposta, e aplicá-la no arquivo dele.
2. D3: confirmar que a categoria não afrouxa a prova independente.
