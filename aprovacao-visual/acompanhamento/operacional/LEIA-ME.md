# Monitoramento D1–D8 × estado_operacional (D6, 25/12/2026)

**Situação: laboratório, para aprovação.** Ramo `claude/d6-estado-operacional`, a partir do `main` 9c1c9fe (que já contém o monitoramento d206f76).
Lê o documento `JOANA-OPERACIONAL/1` do D1 (`d4497e6`, ainda não instalado no HML). Nada do D1 ou do D7 foi alterado.

## O que muda
| Antes | Com o estado_operacional |
|---|---|
| Disponibilidade deduzida de canal, registro e última conclusão | A resposta da própria Central: `pode_emitir_agora` e o motivo |
| Ordens vencidas contavam como pendentes, impedimento e conflito | Não contam (campo `vencida`); aparecem à parte, "sem baixa" |
| Cada atualização refazia 4 leituras completas | 1 leitura só com o que mudou (`desde` = cursor, com 60 s de folga) |

Situação de cada um, na ordem: 🟢 em curso com registro próprio; 🔴 bloqueado pela política ou impedimento de ordem no prazo; 🟡 aprovação pendente,
ordem à espera ou a Central segurando (cota, intervalo, sem janela); 🔵 `pode_emitir_agora = true` e nada aberto; ⚪ o resto.
A leitura vale 15 minutos. D4 a D8 não têm canal na Central: o documento não os cobre e o painel diz isso.

**Regra nova, a aprovar (V4):** impedimento de ordem cujo prazo assinado venceu passa a "vencido, com evidência". Só com o estado_operacional.

## Consultas (medido no navegador, 1 hora com atualização a cada 5 min)
| | Leituras completas | estado_operacional | Total |
|---|---|---|---|
| Sem o atributo (hoje) | 52 | 0 | 52 |
| Com o atributo | 12 | 13 | 25 |

A leitura completa volta na abertura, a cada 30 min (`data-base-min`), no "Atualizar agora" e quando o documento não basta (ordem que some sem encerramento,
teto de linhas da função, decisões que mudaram). Pedidos simultâneos esperam a mesma leitura. O painel não usa o MCP; o limite de 120/h da Joana não é tocado.

## Defeito corrigido: sinal do D4 ao D8
O painel lia os 100 últimos envios do repositório. Em 25/12, 99 dos 100 eram da `ponte-agentes`, e nenhum ramo `claude/dN-*` aparecia. Agora lê a lista de ramos
(1 consulta a cada 5 min, como antes) e só pede a data do ramo que mudou. A primeira abertura em cada aparelho faz até 18 consultas ao GitHub por repositório.
Esta correção vale mesmo sem o estado_operacional.

## Para ligar
1. **D1:** instalar `public.joana_operacional` (roteiro dele) e publicar na Edge da Central `GET /pts/v1/painel/operacional?desde=<ISO>`: mesma conferência de
   operador de `/pts/v1/painel/central`, chama `joana_operacional({desde})` com a `service_role` e devolve o documento sem mudança. O d4497e6 só tem a porta do MCP; esta rota falta.
2. **D7:** aplicar `integracao/estado-operacional.patch` (acrescenta `data-operacional` à linha que já existe).

Sem a rota (404, 401, 403): o painel avisa, segue com as leituras de hoje e não insiste até o "Atualizar agora". Volta: tirar o atributo.

## Testes
`node --test operacional/teste-operacional.cjs` (13), `teste/acompanhamento.test.cjs` (32), `automatico/teste/automatico.test.mjs` (13),
`teste/acompanhamento-e2e.mjs` (18, rota simulada), `teste/mutacoes.mjs` (90). O e2e trazia 4 falhas no `main` porque a linha do Estúdio ganhou `data-intervalo`; ajustado.

## Limites
- A rota foi simulada nos testes. Os dados reais da prévia vieram do corpo da função do D1 rodado como SELECT (só leitura), sem eventos, proteções nem decisões.
- Não testado em Galaxy Tab nem Dell reais.
