# D4 · DEV102 (terceira missão) · item 7 — Impedimentos restantes para a autonomia noturna

| # | Impedimento | Tipo | Quem resolve | Contorno hoje |
|---|---|---|---|---|
| 1 | Não há quem rode o laço da Joana à noite: a Joana responde quando chamada; falta um disparador periódico com a chave de assinatura só no servidor | técnico + decisão | Renato decide; D1 implementa (especificação: `DISPARADOR-JOANA.md`) | nenhum |
| 2 | Política do D3 bloqueada (nota 385) e não existe liberação "só durante a janela" | decisão | Renato | rotina externa do D3 (N-2), que precisa de alguém disparando |
| 3 | Cada janela pede passkey do Renato e dura no máximo 24 h | decisão (por desenho) | Renato, 1 vez por noite | abrir antes de dormir |
| 4 | SQL do D4 e MCP v16 não aplicados (duplicidade concorrente, retomada, ordem ao D3 bloqueado) | implantação | Renato autoriza; D1 aplica | nenhum: sem eles a ordem ao D3 vira impedimento (C-1) |
| 5 | `pts_hml_joana_v2.sql` fora do ORDEM.txt (O-1) | técnico | D1 | aplicar à mão |
| 6 | Sem vigia de sessão parada na Central (recebida/em execução sem fase) | técnico | D1 | o laço do D4 detecta e pede decisão (R-3) |
| 7 | Conclusão de ordem não entra em `pts_novidades` (L-2) | técnico | D1 | o laço lê o painel |
| 8 | D1 sem delegação para ordenar o D3 | decisão | Renato | a Joana reencaminha (é o que o laço faz) |
| 9 | Intervalo de 10 min por agente adia a 2ª ordem simultânea | por desenho | — | `emitir_unico` adia sem impedir; o laço retoma |
| 10 | Validade de 48 h para o legado: NÃO adotada (decisão da 4ª missão); só rótulo informativo | — | — | categoria `sem_validade_legado` |
| 11 | `_fase` não protege o estado `recusada` (O-2) | técnico | D1 | — |
| 12 | Convenção de vínculo V-1 (ENTREGA do D1) e V-3 (cabeçalho do parecer do D3) | combinado | Joana → D1, D3 | sem vínculo vai à decisão |
| 13 | V-5: parecer só vale pelo canal direto Ed25519; no HML o canal direto está em T0/T2 (`so_ed25519=false`) | implantação + decisão | Renato (T1–T3), D1 | modo de transição explícito: APROVADO e CORRIGIR com vínculo; APROVADO só ao Renato |
| 14 | V-6: lista de identidades/sessões do D3 para a porta de autoria | decisão | Renato | sem a porta, o laço pede decisão antes de encaminhar ao D3 |
| 15 | H-5: ensaio no HML sem fixture | autorização | Renato | roteiro em `MATRIZ-PARECER-D3.md` |

Mínimo para a 1ª noite: 1 (disparador), 4 (aplicar), 15 (ensaio) e, para o D3 entrar sem ninguém, 2. Para CORRIGIR andar no modo estrito, 13. Os demais têm contorno no laço.
