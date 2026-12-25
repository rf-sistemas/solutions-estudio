# Monitoramento D1–D8 × estado_operacional (D6, 25/12/2026)

**Situação: laboratório, para aprovação.** Ramo `claude/d6-estado-operacional`, a partir do `main` 9c1c9fe (que já contém o monitoramento d206f76).
Lê o documento `JOANA-OPERACIONAL/1` do D1 (`d4497e6`; correção do cursor em curso no D1, ainda não instalado no HML). Nada do D1 ou do D7 foi alterado.

## O que muda
| Antes | Com o estado_operacional |
|---|---|
| Disponibilidade deduzida de canal, registro e última conclusão | A resposta da própria Central: `pode_emitir_agora` e o motivo |
| Ordens vencidas que ninguém recebeu contavam como pendentes e conflito | Não contam (campo `vencida`); aparecem à parte, "sem baixa" |
| Cada atualização refazia 4 leituras completas | 1 leitura só com o que mudou (`desde` = cursor) |

Situação de cada um, na ordem: 🟢 em curso com registro próprio; 🔴 bloqueado pela política ou impedimento em aberto, com a ordem vencida ou não; 🟡 aprovação pendente,
ordem à espera ou a Central segurando (cota, intervalo, sem janela); 🔵 `pode_emitir_agora = true` e nada aberto; ⚪ o resto.
A leitura vale 15 minutos. D4 a D8 não têm canal na Central: o documento não os cobre e o painel diz isso.

## Ordem impedida: três respostas separadas (correção pedida pelo Renato, 25/12)
A regra V4 (ordem vencida encerrava o impedimento) estava errada e **foi retirada**. Vencer não libera o desenvolvedor. Para cada ordem impedida o painel diz:

| Pergunta | De onde vem | Respostas |
|---|---|---|
| Validade da ordem | `vencida`, `expira_em` | no prazo até…, vencida em…, não informada |
| Impedimento | registro da ordem + regras V1 a V3 | em aberto; causa encerrada com evidência, sem baixa na Central |
| Novo acionamento | `pode_emitir_agora` + ordens da mesma tarefa | mesma finalidade: só depois da baixa, ou conferir na Central; outra finalidade: pode, não agora, não informado |

- Impedimento em aberto é 🔴, nunca 🔵, mesmo que a Central aceite ordem. O aceite aparece como "só para outra finalidade".
- Causa encerrada mas sem baixa: 🟡, com a ação que falta.
- A trava da Central ignora a impedida quando há conclusão posterior de mesma finalidade. O documento não traz essa classificação; com conclusão posterior na mesma
  tarefa o painel diz "conferir na Central" em vez de adivinhar. **Pedido ao D1:** devolver por ordem a categoria de `d4_fila_classificada`.
- Só sai da espera a ordem vencida que ninguém recebeu. Recebida ou em execução continua aberta.
- Tela igual: os textos usam os espaços que já existiam. No resumo da Joana entram uma linha por ordem impedida (até 3) e o campo aditivo `impedimentos`.

## Cursor corrigido
O D1 ainda não publicou a correção (ordem ORD-20261225-J56Z8VQY). A leitura foi preparada pelos campos propostos pelo D5 (`f50e856`): **conferir os nomes quando o D1 entregar.**
- Reconhece o cursor novo pela presença de `mais`; sem ele, trata como o antigo, com 5 min de folga (recomendação do D5).
- Cursor novo é opaco: volta como veio e só avança depois que a página foi somada. Resposta perdida repete do mesmo ponto.
- `mais`: lê a página seguinte, no máximo 4 por atualização (o mesmo número das 4 completas que substitui); o resto segue na próxima.
- Repetições saem por `id`. `desde_cortado`, corte sem página seguinte ou cursor parado: uma leitura completa.
- Ordem só é dada como encerrada por sumiço se a lista estiver completa (`ordens_abertas_total`) e sem página por ler.

## Consultas (medido no navegador, 1 hora com atualização a cada 5 min)
| | Leituras completas | estado_operacional | Total |
|---|---|---|---|
| Sem o atributo (hoje) | 52 | 0 | 52 |
| Com o atributo, cursor antigo ou corrigido | 12 | 13 | 25 |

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
`node --test operacional/teste-operacional.cjs` (22), `teste/acompanhamento.test.cjs` (32), `automatico/teste/automatico.test.mjs` (13),
`teste/acompanhamento-e2e.mjs` (19, rota simulada), `teste/mutacoes.mjs` (109). O e2e trazia 4 falhas no `main` porque a linha do Estúdio ganhou `data-intervalo`; ajustado.

## Limites
- A rota foi simulada nos testes. Os dados reais da prévia vieram do corpo da função do D1 rodado como SELECT (só leitura), sem eventos, proteções nem decisões.
- Não testado em Galaxy Tab nem Dell reais.
