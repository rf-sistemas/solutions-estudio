# Indicadores M1–M4 e teste comparativo antes × depois (D1 e D4) · D8 · 21/12/2026

Pedido da coordenação: indicadores separados, comparação antes × depois das alterações do D1 e do D4, verificação da tela, da confirmação tardia, das chamadas redundantes e das duplicidades, e a resposta final no menor tempo tecnicamente possível. **Confirmação de recebimento não conta como resposta definitiva.** Sem despesa e sem implantação. O HML foi só lido.

## 1. Definições (todas contadas a partir de t0 = mensagem do Renato gravada no canal)

| Indicador | Fim da contagem | Fonte |
|---|---|---|
| **M1 entrega do evento** (meta ≤ 15 s) | t2: o ChatGPT aceitou o webhook do D1 | `prova_eventos.envios.entregue_em` |
| **M2 primeira ação da Joana** | t3: 1ª ferramenta dela depois da entrega (`estudio_mensagem`) | `prova_eventos.registro` (tools/call) |
| **M3 resposta definitiva** | t4d: a resposta que encerra a mensagem | `estudio_joana.eventos` (`resposta_joana`) |
| **M4 resposta na tela** | 1ª leitura da conversa pela tela depois de t4d | logs da função `estudio-joana` (GET 200) |

**Como o M3 escolhe a definitiva:** (1) a resposta com `dados.responde_a` = esta mensagem (v5.2 do D4); (2) senão, a **última** resposta da Joana antes da próxima mensagem do Renato, desde que não esteja marcada como parcial (`dados.parcial` ou `dados.natureza = 'recebimento'`, convenção proposta). As anteriores contam como intermediárias, por exemplo "recebido, estou analisando". Contraprova: com o M3 apontando para a primeira resposta, o caso X2 falha.

## 2. Linha de base (os 2 testes reais de 21/12, antes de qualquer alteração)

| Indicador | mín. | média | máx. |
|---|---|---|---|
| M1 entrega do evento | 38,6 | 43,8 | 48,9 |
| M2 primeira ação da Joana | 64,3 | 66,8 | 69,3 |
| M3 resposta definitiva | 94,5 | ≈ 99 | 103,6 |
| M4 resposta na tela | 100,7 | 190,5 | 280,3 |
| tela depois da resposta (M4 − M3) | 6,1 | 91,4 | 176,7 |
| confirmação depois da definitiva | 21,1 | 57,3 | 93,4 |

M1 dentro de 15 s: 0 de 2. Não houve resposta intermediária: nos dois testes a 1ª resposta já foi a definitiva. Arquivos: `saidas/desempenho/antes-indicadores-hml-20261221.json`, `antes-logs-hml-20261221.json` e `INDICADORES-LINHA-DE-BASE.md`.

## 3. Verificações pedidas

| Verificação | Resultado nos testes reais | Causa | Dono da melhoria |
|---|---|---|---|
| **Atualização da tela** | Teste B: a resposta apareceu 6,1 s depois de gravada. Teste A: só 176,7 s depois, porque a tela ficou 250,9 s sem consultar. | `paineis/estudio-joana.js`: consulta **a cada 20 s** e só com a tela visível na vista "conversa". Cada consulta relê a conversa inteira (`?desde=0`), uma chamada por conversa aberta. | D7 (com o cliente do D4) |
| **Confirmação tardia** | 93,4 s e 21,1 s depois da definitiva | A Joana chama `estudio_confirmar` por último, depois de reler o pedido. Não atrasa o M3, mas prende a execução seguinte. | instrução da Joana / D1 |
| **Chamadas redundantes** | Teste A: 4 leituras do pedido (1 depois de responder). Teste B: 2 leituras + 1 `central_janela`. | O texto já vem no `estudio_mensagem`; a conferência depois de responder é dispensável. | instrução da Joana |
| **Custo HTTP do MCP** | 24 HTTP para 5 ferramentas (A); 16 para 4 (B). Mais lento: 3,8 s. | Cada ferramenta do `mcp-estudio` abre sessão nova: 400 → initialize → notificação → chamada. | D1 (mcp-estudio) |
| **Duplicidades** | Nenhuma: 1 evento, 1 tentativa, 1 resposta e 1 confirmação por mensagem | — | — |

## 4. Achado sobre a v5.2 do D4 (`df6805c`, não aplicada), provado com o SQL real dela em laboratório

1. **Um "recebido" com `responde_a` bloqueia a resposta definitiva.** A segunda resposta à mesma mensagem volta `200 ja_respondida` e **não é gravada** (X4). Na v4 as duas são gravadas.
2. **Mesmo sem `responde_a`, a v5.2 marca a mensagem como respondida pela 1ª resposta.** O gatilho `_recebimento_evento` grava `respondido_em` com a hora do "recebido". Assim, `recebimento_tempos` mede a confirmação, não a definitiva (X2).
3. Isso contraria a regra "confirmação de recebimento não é resposta definitiva". Para não duplicar o D4, a proposta é que **ele** decida entre duas saídas: uma natureza "recebimento" que não marque `respondida`, ou não mandar "recebido" pelo `estudio_responder` (a confirmação do D1, `estudio_confirmar`, já existe e não aparece na tela). O instrumento do D8 já reconhece `dados.parcial` / `dados.natureza = 'recebimento'`.

## 5. Menor tempo tecnicamente possível (estimado com as médias medidas)

| Trecho | Hoje | Com as melhorias | Como |
|---|---|---|---|
| E1 espera da agenda | 41,0 | ≈ 0 | D1: despacho na gravação (gatilho + pg_net), com o ciclo de 1 min só para novas tentativas |
| E2 despacho | 2,7 | 2,7 | plataforma (resposta do ChatGPT ao webhook) |
| E3 ChatGPT acordar | 23,0 | 23,0 | plataforma (não depende do HML) |
| E4 leitura e contexto | 0,8 | ≈ 0,5 | 1 leitura só; MCP sem a abertura de sessão a cada ferramenta |
| E5 análise e redação | 31,6 | ≈ 10 (hipótese) | resposta definitiva direta, sem releituras |
| Tela (M4 − M3) | 6,1 a 176,7 | ≈ 1,5 | D7: consulta curta (ex.: 3 s) enquanto há mensagem sem resposta, e `desde` incremental |

Resultado esperado: **M1 ≈ 3 s** (dentro dos 15 s), **M2 ≈ 26 s**, **M3 ≈ 36 s** e **M4 ≈ 38 s**. Isso é cerca de 2,7 vezes mais rápido que hoje no M3, e o M4 deixa de variar até 280 s. O piso de M2 e M3 é a plataforma (E2 + E3 ≈ 26 s).

## 6. Teste comparativo antes × depois (pronto para executar)

**Quando:** depois de cada alteração aplicada (D1 primeiro, depois a do D4). Cada rodada compara com a linha de base da seção 2.
1. Galaxy Tab com a **conversa aberta e visível** (senão o M4 mede a tela parada, não a melhoria).
2. Renato envia **1 pedido novo** e, depois da resposta, **1 mensagem na mesma conversa**. É o mesmo par dos testes de antes.
3. Se a Joana usar "recebido", ele precisa vir marcado como parcial (ou pelo caminho que o D4 definir). O M3 só conta a definitiva.
4. Coleta, só leitura: `indicadores.sql` com `d8.desde` = início da rodada → `depois-banco.json`; `logs-indicadores.sql` na mesma janela → `depois-logs.json`.
5. `node indicadores.mjs --banco ../../../../saidas/desempenho/antes-indicadores-hml-20261221.json --logs ../../../../saidas/desempenho/antes-logs-hml-20261221.json --depois-banco depois-banco.json --depois-logs depois-logs.json --saida COMPARATIVO.md`. Sai mínimo, média e máximo de M1–M4, antes e depois, com Δ da média, M1 dentro de 15 s e os achados por mensagem.
6. Duplicidades: `acompanhar.sql` na mesma janela.

## 7. Ensaio dos instrumentos (Postgres 16 descartável, dados fictícios; SQL real do D1 e do D4)

| Caso | v4 (HML) | v5.2 |
|---|---|---|
| X0 preparação | PASS | PASS |
| X1 resposta única: M1 ≤ M2 ≤ M3, sem intermediária | PASS | PASS |
| X2 "recebido" + definitiva: M3 = definitiva (na v5.2, `respondido_em` = "recebido") | PASS | PASS |
| X3 resposta parcial marcada não vira definitiva | PASS | PASS |
| X4 `responde_a`: na v5.2 a definitiva é recusada (`ja_respondida`); na v4 grava as duas | PASS | PASS |
| X5 resposta repetida, confirmação tardia e leitura redundante viram achados | PASS | PASS |
| X6 M4 e tela pelos logs (`desde=0`, tela parada, 4 HTTP por ferramenta) | PASS | PASS |
| X7 instrumentos só leitura | PASS | PASS |
| **Total** | **8/8** | **8/8** |
| Contraprova (M3 = 1ª resposta) | X2 falha | — |

Limite conhecido: o custo do MCP e as chamadas são contados na janela t2 … t4d + 2 s. Duas mensagens tratadas ao mesmo tempo dividem essa janela.
