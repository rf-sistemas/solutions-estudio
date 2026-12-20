# Simulação de consumo de IA · 1, 5 e 10 funcionários simultâneos

Dia útil fictício 2027-01-11 (09h–17h, Bahia), 24 tarefas por funcionário, semente 20, câmbio de referência US$ 1 = R$ 5,70. Nada foi chamado: tokens sorteados abaixo do pior caso. Projeção mensal = dia × 22 dias úteis.

Limites usados: G-DIA R$ 60/dia, G-MES R$ 1000/mes, F-DIA R$ 15/dia, P-MES R$ 400/mes, C-MES R$ 500/mes, D-TOT R$ 12/total, O-TOT R$ 10/total, IA-SONNET-DIA R$ 45/dia.

| Variante | Func. | Tarefas | IA própria | Paga | Impedidas | API (R$/dia) | Energia+infra (R$/dia) | Total (R$/dia) | Total (R$/mês) | Economia estimada (R$/dia) | Economia comprovada | Espera local máx. (s) | Alertas | Bloqueios | Estouros | Painel |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Z_so_sonnet | 1 | 24 | 0 | 23 | 1 | 3,53 | 0,00 | 3,53 | 77,76 | 0,00 | 0,00 | 0 | 0 | 0 | 0 | ok |
| Z_so_sonnet | 5 | 120 | 0 | 112 | 8 | 19,63 | 0,00 | 19,63 | 431,93 | 0,00 | 0,00 | 0 | 0 | 0 | 0 | ok |
| Z_so_sonnet | 10 | 240 | 0 | 212 | 28 | 41,26 | 0,00 | 41,26 | 907,82 | 0,00 | 0,00 | 0 | 6 | 7 | 0 | ok |
| A_sem_iap | 1 | 24 | 0 | 23 | 1 | 2,74 | 0,00 | 2,74 | 60,37 | 0,00 | 0,00 | 0 | 0 | 0 | 0 | ok |
| A_sem_iap | 5 | 120 | 0 | 112 | 8 | 15,85 | 0,00 | 15,85 | 348,78 | 0,00 | 0,00 | 0 | 0 | 0 | 0 | ok |
| A_sem_iap | 10 | 240 | 0 | 214 | 26 | 37,46 | 0,00 | 37,46 | 824,19 | 0,00 | 0,00 | 0 | 3 | 5 | 0 | ok |
| B_iap_hipotese | 1 | 24 | 16 | 8 | 0 | 2,49 | 0,12 | 2,61 | 57,46 | 0,13 | 0,00 | 31 | 0 | 0 | 0 | ok |
| B_iap_hipotese | 5 | 120 | 74 | 46 | 0 | 15,06 | 0,40 | 15,46 | 340,09 | 0,40 | 0,00 | 48 | 0 | 0 | 0 | ok |
| B_iap_hipotese | 10 | 240 | 143 | 92 | 5 | 35,68 | 0,92 | 36,61 | 805,35 | 0,86 | 0,00 | 97 | 3 | 5 | 0 | ok |
| C_sem_pago | 1 | 24 | 16 | 0 | 8 | 0,00 | 0,12 | 0,12 | 2,60 | 0,13 | 0,00 | 31 | 0 | 0 | 0 | ok |
| C_sem_pago | 5 | 120 | 74 | 0 | 46 | 0,00 | 0,40 | 0,40 | 8,72 | 0,40 | 0,00 | 48 | 0 | 0 | 0 | ok |
| C_sem_pago | 10 | 240 | 143 | 0 | 97 | 0,00 | 0,92 | 0,92 | 20,28 | 0,86 | 0,00 | 97 | 0 | 0 | 0 | ok |

## Leitura

Comparação de seleção feita SEM limites (as mesmas tarefas atendidas nas duas colunas; com limites, o "só Sonnet" bloqueia mais e parece mais barato do que é).

- **1 funcionário(s):** sem limites, só Sonnet R$ 3,53/dia (23 tarefas) → com seleção por complexidade R$ 2,74/dia (23 tarefas, −22%). Com a IA própria homologada (hipótese): API R$ 2,49/dia, economia estimada líquida R$ 0,13/dia (marginal, só energia: R$ 0,24/dia); comprovada R$ 0,00 (nenhuma execução real aprovada).
- **5 funcionário(s):** sem limites, só Sonnet R$ 19,63/dia (112 tarefas) → com seleção por complexidade R$ 15,85/dia (112 tarefas, −19%). Com a IA própria homologada (hipótese): API R$ 15,06/dia, economia estimada líquida R$ 0,40/dia (marginal, só energia: R$ 0,76/dia); comprovada R$ 0,00 (nenhuma execução real aprovada).
- **10 funcionário(s):** sem limites, só Sonnet R$ 53,97/dia (219 tarefas) → com seleção por complexidade R$ 46,59/dia (219 tarefas, −14%). Com a IA própria homologada (hipótese): API R$ 35,68/dia, economia estimada líquida R$ 0,86/dia (marginal, só energia: R$ 1,70/dia); comprovada R$ 0,00 (nenhuma execução real aprovada).

Impedimentos por motivo (10 funcionários):

- Z_so_sonnet: 21× seleção: dado sensível: só IA própria local (R-PTS-#); 4× limite: limite D-TOT (demanda DEM-iap-# total): R$ # gastos + R$ # reservados + até R$ # passaria ; 2× limite: limite IA-SONNET-DIA (ia claude-sonnet-#-# dia): R$ # gastos + R$ # reservados + até R$ # ; 1× limite: limite F-DIA (funcionario func-# dia): R$ # gastos + R$ # reservados + até R$ # passaria d
- A_sem_iap: 21× seleção: dado sensível: só IA própria local (R-PTS-#); 4× limite: limite D-TOT (demanda DEM-iap-# total): R$ # gastos + R$ # reservados + até R$ # passaria ; 1× limite: limite F-DIA (funcionario func-# dia): R$ # gastos + R$ # reservados + até R$ # passaria d
- B_iap_hipotese: 4× limite: limite D-TOT (demanda DEM-iap-# total): R$ # gastos + R$ # reservados + até R$ # passaria ; 1× limite: limite F-DIA (funcionario func-# dia): R$ # gastos + R$ # reservados + até R$ # passaria d
- C_sem_pago: 38× autorização: sem autorização do Renato para func-# usar claude-sonnet-#-# no projeto iap; 24× autorização: sem autorização do Renato para func-# usar claude-sonnet-#-# no projeto mr; 35× autorização: sem autorização do Renato para func-# usar claude-sonnet-#-# no projeto sol

Gasto por IA (10 funcionários, R$/dia):

- Z_so_sonnet: claude-sonnet-5-5 212 chamadas R$ 41,26
- A_sem_iap: claude-sonnet-5-5 29 chamadas R$ 32,26; gpt-5.4-mini 185 chamadas R$ 5,20
- B_iap_hipotese: claude-sonnet-5-5 29 chamadas R$ 32,26; gpt-5.4-mini 63 chamadas R$ 3,42; iap-qwen2.5-1.5b 143 chamadas R$ 0,92
- C_sem_pago: iap-qwen2.5-1.5b 143 chamadas R$ 0,92
