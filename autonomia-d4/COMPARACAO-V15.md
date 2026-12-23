# D4 · DEV102 (terceira missão) · itens 1 e 2 — 8abf33b (D4) × 51e61a1 (D1, mcp-estudio v15 candidata 3/3)

O `51e61a1` muda 7 arquivos do D1 (index.ts, janela-leitura.ts, roteamento.ts, protecao-dados.ts e protecao-atividade.ts do D3
verbatim, `pts_hml_v15_leitura_mcp.sql` e a volta). O `8abf33b` não toca em nenhum deles: tudo do D4 está em `autonomia-d4/`.
Não há conflito de arquivo. As sobreposições são de **regra**.

## Sobreposições
| # | Tema | D1 (51e61a1) | D4 (8abf33b) | Consolidação v16 |
|---|---|---|---|---|
| S-1 | Duplicidade antes de emitir | M-4 `conferirDuplicata` no MCP, chave agente+tarefa, exceção `ordens_abertas_conhecidas` | `emitir_unico` no banco, chave agente+tarefa+**finalidade**, trava por chave | M-4 do D1 **fica intacto** e passa a ler `abertas_chave`; a exceção `conhecidas` segue até o banco (P16-5, P16-6) |
| S-2 | Leitura de ordens abertas | `pts_central_leitura('abertas')` | `pts_central_fila` / categorias | `abertas_chave` devolve o **mesmo formato** de `abertas` ({total, chave, ordens[]}) |
| S-3 | Leitura da janela | `pts_central_leitura('janela')` (mesma consulta de `acionar_checar`) | `aguarda` do classificador (janela, escopo, canal, bloqueio) | as duas coexistem; a do D1 responde "posso acionar agora?", a do D4 "por que esta ordem não anda?" (P16-8) |
| S-4 | Painel para a Joana | `central_atividade` com a projeção do D3 (O-M1-1) | `central_fila` e `central_proximo_passo` sobre o painel | v16 classifica sobre o painel **protegido**; resultado igual ao do painel cru (P16-7) |

## Incompatibilidades (todas resolvidas na v16 sem mudar arquivo do D1)
| # | Incompatibilidade | Efeito se ligar as duas como estão | Solução |
|---|---|---|---|
| I-1 | Chave sem finalidade (D1) | a correção-1 ao D1 e a auditoria ao D3 na mesma tarefa colidem; ordens simultâneas legítimas (prioridade 2) são recusadas | o M-4 do D1 recebe a lista por chave com finalidade (`abertas_chave`) |
| I-2 | `abertas` conta superada e legado sem validade (vencida **não** conta: `expira_em > now()`, correção do parecer D5 1e2cc2d) | ordens superadas/antigas do D3 travam emissão nova (o D1 já anotou o risco; X-2 do D5) | `abertas_chave` só conta **vivas** (pendente válida, em andamento, duplicada, impedida, legado) |
| I-3 | M-4 é conferência no MCP, não trava | duas emissões concorrentes passam as duas (X-1: 201 201) | `emitir_unico` com trava por chave no banco (X-2: 201 409) |
| I-4 | Ordem ao D3 bloqueado | `avaliar` impede na hora e `minhas` esconde do D3 (C-1) | `emitir_unico` não pede acionamento a agente bloqueado; a ordem fica pendente e visível |
| I-5 | Saída de `resumoJanela` mudou para o contrato do D3 | o `central-fila.ts` de 8abf33b não usa mais essa saída | v16 entrega a `situacao` crua ao classificador; `resumoJanela` do D1 segue igual |
| I-6 | `reacionar` (retomada automática da Central) × `acionar_retomada` | as duas poderiam acionar a mesma ordem | `acionar_retomada` recusa ordem marcada `reacionar` (R-2) |

## O que o D4 NÃO substitui
Roteamento (R-1/R-2), proteção de dados do D3, contrato M-2/P-4, leitura M-3/B-2/P-6 e a volta do D1 ficam como estão (P16-4: byte a byte).
