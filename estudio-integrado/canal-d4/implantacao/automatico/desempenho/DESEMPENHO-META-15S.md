# Desempenho Renato ↔ Joana · medição da meta de 15 s · D8 · 21/12/2026

**Base:** os dois testes reais pelo recebimento automático do D1 (assinatura `sub_a9639fe5…` às 03:35:40 UTC; agenda `eventos-estudio` ligada antes das 03:59). Tudo lido do HML **só por leitura**: `estudio_joana.eventos`, `prova_eventos.envios`/`registro`, `public.mcp_log` e os logs das funções (`function_edge_logs`). Nenhum teste novo foi feito.

## 1. Os dois testes reais (sem duplicidade)

| Teste | Mensagem | Eventos | Tentativas | Respostas | Confirmações | Resposta depois do evento | Pelo conector |
|---|---|---|---|---|---|---|---|
| A · 03:58:24 | `mensagem_solicitante` em DEM-20261221-DQTF2EB2 (seq 7) | 1 | 1 | 1 | 1 | sim | sim |
| B · 04:03:14 | `pedido` novo DEM-20261221-1PH1VRYS (seq 9) | 1 | 1 | 1 | 1 | sim | sim |

Os 6 cenários estão `ok` nos dois testes, e o veredito do teste automático é **APROVADO**. As mensagens das 03:00 a 03:29 são anteriores à assinatura e ficam fora.

## 2. Linha do tempo medida (segundos a partir da mensagem gravada, t0)

| Marco | A | B | Fonte |
|---|---|---|---|
| t1 evento criado pelo ciclo | 36,1 | 45,9 | `prova_eventos.envios.criado_em` |
| t2 ChatGPT aceitou o webhook | 38,6 | 48,9 | `entregue_em` (o `POST /despachar` levou 1,8 s e 2,9 s) |
| t3 1ª ferramenta da Joana (`estudio_mensagem`) | 64,3 | 69,3 | `prova_eventos.registro` + `POST mcp-eventos-prova 200` |
| t3b contexto (`estudio_pedido`) | 65,1 | 70,0 | `mcp_log` |
| t4 resposta gravada (`estudio_responder`) | **103,6** | **94,5** | `estudio_joana.eventos` |
| tela do Renato com a resposta | não medido (*) | 100,7 | `GET …/pedidos/DEM-…?desde=0 200` |
| t5 confirmação (`estudio_confirmar`) | 197,0 | 115,6 | `confirmado_em` |

(*) No teste A, a tela não consultou a função entre 03:58:53 e 04:02:57 (aparelho provavelmente em segundo plano). No teste B, a resposta apareceu na consulta seguinte, 6,1 s depois de gravada.

## 3. Por etapa: mínimo, média e máximo (linha de base "antes")

| Etapa | mín. | média | máx. | Quem controla |
|---|---|---|---|---|
| E1 espera da agenda (t0 → t1) | 36,1 | **41,0** | 45,9 | D1 (pg_cron de 1 min: espera de 0 a 60 s) |
| E2 despacho (t1 → t2) | 2,5 | 2,7 | 2,9 | ChatGPT respondendo ao webhook (1,8–2,9 s) + pg_net |
| E3 ChatGPT acordar (t2 → t3) | 20,4 | **23,0** | 25,7 | plataforma do ChatGPT |
| E4 leitura e contexto (t3 → t3b) | 0,7 | 0,8 | 0,8 | MCP (D1/D4) |
| E5 análise e redação (t3b → t4) | 24,6 | **31,6** | 38,5 | o modelo da Joana (instruções e tamanho da resposta) |
| **TOTAL (t0 → t4)** | **94,5** | **99,0** | **103,6** | — |
| E6 confirmação (t4 → t5) | 21,1 | 57,3 | 93,4 | fora do caminho que o Renato vê |

Meta de 15 s: **0 de 2**. Gargalos pela média: **E1 agenda 41,0 s > E5 análise e redação 31,6 s > E3 ChatGPT acordar 23,0 s** > E2 2,7 s > E4 0,8 s.

## 4. Gargalos achados nos logs

1. **Agenda de 1 minuto (E1):** é o maior trecho, e é só espera. Uma mensagem às :24 sai às :00 do minuto seguinte. Melhoria natural do D1: despachar na hora em que a mensagem é gravada (gatilho + pg_net, por exemplo), mantendo o ciclo como reserva para novas tentativas.
2. **ChatGPT acordar (E3, 20–26 s):** é o tempo entre o ChatGPT aceitar o webhook e a 1ª chamada de ferramenta. Não depende do HML.
3. **Análise e redação (E5, 25–39 s):** no teste A houve mais duas leituras de `estudio_pedido` e 30 s de pausa antes do `estudio_responder`.
4. **Cada chamada ao `mcp-estudio` custa 4 pedidos HTTP:** 400, initialize, notificação 202 e a chamada. São de 0,4 a 0,9 s por ferramenta, e houve um caso de 3,8 s às 04:00:06. É pouco perto dos outros trechos, mas se repete a cada ferramenta.
5. **Atualização da tela:** de 5 a 20 s entre consultas quando a tela está aberta, e nenhuma consulta em segundo plano.
6. **Confirmação tardia (E6):** não atrasa o que o Renato vê, mas prende a execução da Joana. Se chegarem duas mensagens seguidas, a segunda pode esperar por isso.

## 5. O que a meta de 15 s permite, com os números medidos

| Cenário | Total estimado (média) |
|---|---|
| Hoje | 99 s |
| D1 tira a espera da agenda (E1 ≈ 0) | ≈ 58 s (2,7 + 23,0 + 0,8 + 31,6) |
| + resposta curta e direta da Joana (E5 ≈ 5 s, hipótese) | ≈ 32 s |
| Piso medido da plataforma (E2 + E3, sem E1, E4 e E5) | ≈ 26 s |

**Conclusão:** os 15 s da mensagem até a resposta na conversa não cabem nos tempos medidos. Só o ChatGPT acordar (E3) já leva de 20 a 26 s. A meta é alcançável para a **entrega do evento à Joana** (t0 → t2): hoje ela é de 38,6 a 48,9 s e, sem a espera da agenda, ficaria em ≈ 3 s. Proposta de metas medidas separadamente:
- **M1 entrega** ≤ 15 s (depende só do D1).
- **M2 1ª ação da Joana** (t0 → t3). Hoje é 64–69 s; o piso medido é ≈ 26 s.
- **M3 resposta na conversa** (t0 → t4). Hoje é 94–104 s.

Uma resposta curta imediata ("recebido, estou analisando") reduziria a M3 percebida. Mas a v5.2 do D4 (`df6805c`, não aplicada) passa a aceitar **uma resposta por mensagem** (`responde_a`), e isso precisa ser combinado com o D4 antes.

## 6. Comparação antes × depois da melhoria do D1

1. Depois da mudança do D1, o Renato envia 2 mensagens pela tela: 1 pedido novo e 1 resposta na mesma conversa. Os testes de antes também foram 2, então a comparação fica equivalente.
2. Rodar `tempos-etapas.sql` com `d8.desde` = hora da mudança. Salvar a saída como `depois.json`.
3. `node comparar.mjs --antes ../../../../saidas/desempenho/antes-d1-hml-20261221.json --depois depois.json --saida COMPARACAO.md`. Sai a tabela de mínimo, média e máximo de cada etapa, antes e depois, com o Δ da média e a contagem dentro da meta.
4. Duplicidade: `acompanhar.sql` na mesma janela (1 evento, 1 resposta e 1 confirmação por mensagem).

Arquivos: `tempos-etapas.sql` (só leitura), `comparar.mjs` e `comparar.test.mjs` (3/3 com a linha de base real), linha de base em `saidas/desempenho/`.
