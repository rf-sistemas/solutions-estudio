# Planejamento de integração (item 11 da Demanda 20)

Nada abaixo foi feito. Cada fase depende de decisão do Renato e, onde indicado, do dono do componente. O D4 não altera
componente de outro agente: entrega a proposta, o adaptador como rascunho e os testes.

| Fase | O que | Dono | Depende de | Custo |
|---|---|---|---|---|
| F0 | Esta entrega: inventário, proposta, protótipo, SQL proposto, testes, simulação, contrato do painel | D4 | — | R$ 0 |
| F1 | Auditoria independente (D3/D5) desta entrega | D3/D5 | — | R$ 0 |
| F2 | **Decisões do Renato**: valores dos limites (dia/mês/pessoa/projeto/cliente/demanda/ordem/IA); tabela de preço única e quem a mantém; tarifa de energia e custo de infra reais; quem pode receber autorização | Renato | F1 | R$ 0 |
| F3 | Corrigir a **divergência de preço** do gpt-5.4-mini (0,25/2,00 → 0,75/4,50) no catálogo da Estação e no exemplo do `precos.ts` | D2 | — | R$ 0 |
| F4 | Aplicar `custos_ia` no **HML** (schema novo, nada existente alterado) | D1 (banco) | F2 + autorização do Renato | R$ 0 |
| F5 | **Motor do Estúdio** (maior risco, L1): antes de cada volta, `reservar` o pior caso da volta; depois, `liquidar` com o `usage`; sem reserva = não chama; teto por pedido. Adaptador em ≈ 30 linhas na função `claude()` | D1 (dono do Motor) | F4 | R$ 0 |
| F6 | **IAP**: a reserva dela continua (E9); cada linha nova de `ia_uso_modelos` é espelhada em `custos_ia.lancamentos` com funcionário/projeto/cliente/demanda/ordem tirados da tarefa | D2 | F4 | R$ 0 |
| F7 | **Maestro/Estação**: execução local lança duração medida, tokens, prova SHA-256 e evidência de homologação; aprovação na Central traz a âncora (economia comprovada) | D2 | F4, F6 | R$ 0 |
| F8 | **Homologação** da IA própria por tipo: critério do D3 (ex.: 20 execuções reais seguidas aprovadas); registro `{tipo, nivel_max, evidencia, valida_ate}` | D3 + Renato | F7 | R$ 0 |
| F9 | **Autorização AUTORIZA-IA/1** com passkey: a função que registra confere com `conferirPasskey` da custódia; revogação idem | D1 (custódia) | F4 | R$ 0 |
| F10 | **Tela** do painel financeiro lendo `custos_ia.painel()`; alertas também no MCP da Joana (leitura) | D6/D7 (tela), D1 (MCP) | F4 | R$ 0 |
| F11 | `ia_alerta` (R$ 300) vira uma regra `G-MES` e deixa de ser um número solto | D1 | F4 | R$ 0 |

## Ordem recomendada
F1 → F2 → **F5 (Motor)** primeiro, porque é o único gasto pago sem teto → F3/F6 → F7/F8 → F9 → F10/F11.

## Riscos
- Desempenho: `_gasto` soma o livro por regra a cada reserva. Para o volume simulado (240 chamadas/dia) é irrelevante; acima de
  ~100 mil linhas/mês, trocar por saldos materializados por (regra, chave, período), atualizados na mesma transação.
- Câmbio: reserva em R$ com a PTAX do dia; se o dólar subir no meio do dia, a diferença aparece no real (e pode travar a regra).
- Pior caso alto demais bloqueia tarefa que caberia: calibrar `voltas_max` e `max_tokens` por tipo com o histórico do livro.

## Restrições respeitadas nesta entrega
Sem tela definitiva; canal da Joana em auditoria (`be0b5be`) intacto; nada de modelo ou transcrição do D2; nenhum componente de
outro agente alterado; sem API paga, implantação, credencial, ativação ou despesa.
