# D4 · DEV102 (terceira missão) · item 7 — Impedimentos restantes para a autonomia noturna

| # | Impedimento | Tipo | Quem resolve | Contorno hoje |
|---|---|---|---|---|
| 1 | Não há quem rode o laço da Joana à noite: a Joana responde quando chamada; falta um disparador periódico com a chave de assinatura só no servidor | técnico + decisão | Renato decide; D1 implementa | nenhum |
| 2 | Política do D3 bloqueada (nota 385) e não existe liberação "só durante a janela" | decisão | Renato | rotina externa do D3 (N-2), que precisa de alguém disparando |
| 3 | Cada janela pede passkey do Renato e dura no máximo 24 h | decisão (por desenho) | Renato, 1 vez por noite | abrir antes de dormir |
| 4 | SQL do D4 e MCP v16 não aplicados (duplicidade concorrente, retomada, ordem ao D3 bloqueado) | implantação | Renato autoriza; D1 aplica | nenhum: sem eles a ordem ao D3 vira impedimento (C-1) |
| 5 | `pts_hml_joana_v2.sql` fora do ORDEM.txt (O-1) | técnico | D1 | aplicar à mão |
| 6 | Sem vigia de sessão parada na Central (recebida/em execução sem fase) | técnico | D1 | o laço do D4 detecta e pede decisão (R-3) |
| 7 | Conclusão de ordem não entra em `pts_novidades` (L-2) | técnico | D1 | o laço lê o painel |
| 8 | D1 sem delegação para ordenar o D3 | decisão | Renato | a Joana reencaminha (é o que o laço faz) |
| 9 | Intervalo de 10 min por agente adia a 2ª ordem simultânea | por desenho | — | `emitir_unico` adia sem impedir; o laço retoma |
| 10 | Validade de 48 h para o legado sem validade é só proposta | decisão | Renato | categoria separada (`sem_validade_legado`) |
| 11 | `_fase` não protege o estado `recusada` (O-2) | técnico | D1 | — |
| 12 | Convenção `PARECER: APROVADO/CORRIGIR` no início da conclusão do D3 | combinado | Joana → D3 | parecer ilegível vai à decisão |

Mínimo para a 1ª noite: 1 (disparador), 4 (aplicar) e, para o D3 entrar sem ninguém, 2. Os demais têm contorno no laço.
