# Economia com a IA própria: estimada × comprovada (item 8 da Demanda 20)

## Fórmula (`nucleo/economia.mjs`; `custos_ia.painel()` → `economia`)

Para cada execução local:

    economia = custo evitado − (energia + infraestrutura rateada)
    custo evitado = preço da IA paga MAIS BARATA e CAPAZ daquela tarefa × os MESMOS tokens
    energia       = potência (W) × duração (h) ÷ 1000 × tarifa (R$/kWh)
    infra rateada = custo mensal da máquina (depreciação + link + nobreak) × duração (h) ÷ horas disponíveis no mês

Comparar com a IA mais **barata** capaz (e não com a mais cara) evita inflar a economia. Falha local conta **contra**
(gastou energia e a tarefa teve de ser refeita). Dado sensível não gera "custo evitado": a API nem poderia ser usada.

| Coluna | O que entra |
|---|---|
| **Estimada** | toda execução local concluída, menos as falhas |
| **Comprovada** | só a execução que passa em **todas**: C1 real (não simulada) com prova SHA-256; C2 IA homologada para o tipo, com evidência; C3 aprovação humana com âncora conferida (mesma exigência da meta de 25 %, D5-07.2); C4 havia alternativa paga permitida; C5 tokens medidos |
| **Marginal** (mostrada ao lado) | só energia, para máquina que já existe (Dell/Inspiron). Nunca substitui a líquida |

Parâmetros de referência (todos a conferir; ficam em `CUSTOS_LOCAIS_PADRAO`): tarifa R$ 0,95/kWh; Inspiron/Dell em carga 65 W,
infraestrutura R$ 120/mês em 176 h; servidor próprio (não existe) 650 W, R$ 1.150/mês em 720 h. Câmbio US$ 1 = R$ 5,70 (o mesmo
da IAP); no uso real, a PTAX do dia (`cotacao_dolar`, D1).

## Resultado hoje

**Economia comprovada = R$ 0,00.** Não há nenhuma execução real da IA própria aprovada por humano (`ia_participacao` = 0 em
20/12/2026). O protótipo mostra isso em vez de projetar um número otimista.

## Estimativa (simulação de 1 dia útil, hipótese de homologação para classificação, resumo e ficha de triagem nível 1)

| Funcionários | Tarefas na IA própria | API R$/dia sem IAP → com IAP | Economia estimada líquida | Marginal (só energia) | Projeção mês (22 dias) |
|---|---|---|---|---|---|
| 1 | 16 de 24 | 2,74 → 2,49 | R$ 0,13/dia | R$ 0,24/dia | R$ 2,90 a R$ 5,30 |
| 5 | 74 de 120 | 15,85 → 15,06 | R$ 0,40/dia | R$ 0,76/dia | R$ 8,80 a R$ 16,70 |
| 10 | 143 de 240 | 37,46 → 35,68 | R$ 0,86/dia | R$ 1,70/dia | R$ 18,90 a R$ 37,40 |

Leitura honesta:
1. As tarefas que a IA própria pode assumir **hoje** (curtas, nível 1) custam ≈ **R$ 0,03** cada no gpt-5.4-mini. A economia
   em reais é pequena. O ganho real dessas tarefas é outro: **dado sensível** (21 tarefas/dia com 10 pessoas na simulação, que a API não
   pode receber e que, sem IA própria, viram impedimento) e independência de fornecedor.
2. O dinheiro está nas tarefas de **desenvolvimento** (Sonnet, ≈ R$ 1,22 por tarefa; 34 tarefas = R$ 41 de R$ 47/dia com 10
   pessoas). Ali, o que economiza agora é **seleção por complexidade** (−14 % a −22 %) e **limite por pessoa/ordem**.
3. Servidor próprio (R$ 35–50 mil + R$ 150–400/mês, `docs/implantacao.md` da IAP; ≈ R$ 1.456/mês em 36 meses): se pagaria com
   ≈ **80 mil** tarefas simples/mês, ou ≈ **1.250** tarefas de desenvolvimento/mês **se** um modelo local chegar à capacidade
   delas (hoje nenhum chega). Função `equilibrio()`, teste T10.

## Como passa a ser comprovada

Cada execução local que o Maestro/Estação concluir gera um lançamento com duração, tokens medidos, prova SHA-256 e a evidência
de homologação; quando a tarefa é aprovada na Central, a âncora da aprovação entra no lançamento (plano, fases F4–F5). O painel
passa a mostrar as duas colunas lado a lado, mês a mês.
