# Indicadores M1–M4 · Renato ↔ Joana · linha de base

M3 = resposta **definitiva** (confirmação de recebimento não conta). M4 = 1ª leitura da tela da conversa depois de M3 (logs da função estudio-joana).

| indicador | n | mín. | média | máx. |
|---|---|---|---|---|
| M1 entrega do evento (meta ≤ 15 s) | 2 | 38,6 | 43,8 | 48,9 |
| M2 primeira ação da Joana | 2 | 64,3 | 66,8 | 69,3 |
| M3 resposta definitiva | 2 | 94,5 | 99,1 | 103,6 |
| M4 resposta na tela | 2 | 100,7 | 190,5 | 280,3 |
| tela depois da resposta (M4 − M3) | 2 | 6,1 | 91,4 | 176,7 |
| confirmação depois da definitiva | 2 | 21,1 | 57,3 | 93,4 |

Segundos a partir da mensagem gravada (t0).

M1 dentro de 15 s: antes 0/2

## Por mensagem (antes)

| protocolo | seq | M1 | M2 | M3 | M4 | tela: leituras / maior intervalo | MCP: HTTP / ferramentas | leituras do pedido | intermediárias | duplicidades | achados |
|---|---|---|---|---|---|---|---|---|---|---|---|
| DEM-20261221-DQTF2EB2 | 7 | 38,6 | 64,3 | 103,6 | 280,3 | 3 / 250,9 | 24 / 5 | 4 | 0 | nenhuma | M1-ACIMA-15S, CONFIRMACAO-TARDIA, LEITURA-REDUNDANTE, TELA-ATRASOU, TELA-PAROU, TELA-RELE-TUDO(desde=0), MCP-4-HTTP-POR-CHAMADA |
| DEM-20261221-1PH1VRYS | 9 | 48,9 | 69,3 | 94,5 | 100,7 | 5 / 34,2 | 16 / 4 | 2 | 0 | nenhuma | M1-ACIMA-15S, LEITURA-REDUNDANTE, TELA-PAROU, TELA-RELE-TUDO(desde=0), MCP-4-HTTP-POR-CHAMADA |

Origem:
- banco: saidas/desempenho/antes-indicadores-hml-20261221.json (sha256 a7978a750bab8f1a5bf2615442dc9be1cb07d678b448f495df1524bb69a65368)
- logs: saidas/desempenho/antes-logs-hml-20261221.json (sha256 edfb757c6f10004f1ed7fae54720def05b0f65d1c48afa2a0d08cf566e15ad76)
