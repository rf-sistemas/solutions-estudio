# Desempenho Renato ↔ Joana · antes × depois da melhoria do D1

Meta: resposta na conversa em até **15 s** depois da mensagem gravada (t0 → t4). A tela ainda soma o intervalo de atualização dela.

| etapa | n | mín. | média | máx. |
|---|---|---|---|---|
| E1 espera da agenda (mensagem → evento criado) | 2 | 36,1 | 41,0 | 45,9 |
| E2 despacho (evento criado → ChatGPT aceitou) | 2 | 2,5 | 2,7 | 2,9 |
| E3 ChatGPT acordar (entregue → 1ª ferramenta) | 2 | 20,4 | 23,0 | 25,7 |
| E4 leitura e contexto | 2 | 0,7 | 0,8 | 0,8 |
| E5 análise e redação (contexto → resposta gravada) | 2 | 24,6 | 31,6 | 38,5 |
| TOTAL mensagem → resposta na conversa | 2 | 94,5 | 99,0 | 103,6 |
| E6 confirmação (fora do caminho visível) | 2 | 21,1 | 57,3 | 93,4 |

Tempos em segundos.

Dentro da meta: antes 0/2

Gargalos (antes), pela média: E1 41,0 s > E5 31,6 s > E3 23,0 s > E2 2,7 s > E4 0,8 s


Origem:
- antes: estudio-integrado/saidas/desempenho/antes-d1-hml-20261221.json (sha256 0c2dc2666358f6729a386540af5676aed76548ca50413150a6bfde7209b96174)
