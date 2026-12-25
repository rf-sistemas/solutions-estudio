# Operação contínua D1 a D8: 24 horas, 7 dias

**Proposta, 25/12/2026. Nada foi aplicado, assinado ou ligado.** Autor: D7. Complementa `ROTEIRO.md`.

## O que impedia e o que muda

| Impedimento | Tratamento |
|---|---|
| Horário de segunda a sexta, 8h às 18h | Dia inteiro, todos os dias, feriados inclusive (`cadastro/decisao-proposta.json`) |
| O banco fecha o horário à meia-noite: nada é acionado nos 25 minutos finais do dia | `operacao/dia_inteiro.sql`, com volta. Muda uma função do D4: **precisa do aceite dele** |
| A JANELA/2 dura no máximo 24 h e só existe uma aberta | Não muda. O Renato assina uma por dia; sem assinatura, tudo para |
| Uma janela por dia: o limite do dia passa a ser o da janela | D1 até 12, D3 até 2, D4 a D8 até 4 cada, mesmo com teto de 24 h maior |
| Até 10 tarefas no escopo, somando todos | Listar as 10 do dia. `*` libera qualquer tarefa; não recomendo no começo |

## Limites por desenvolvedor

Mudar um: editar os números ou o horário dele em `decisao-proposta.json`, rodar `cadastro/gerar.mjs` e aplicar só o `limites-dN.sql`. Os outros não mudam. Com janela aberta para ele, o arquivo recusa. D1 e D3 ficam como estão no HML.

| Quem | Em 24 h | Por janela | Situação |
|---|---|---|---|
| D1 | 24 | 12 | como hoje |
| D2 | 12 | 12 | bloqueado; fora da proposta |
| D3 | 24 | 2 | como hoje; é o gargalo das auditorias |
| D4, D6, D7, D8 | 6 | 4 | proposta |
| D5 (só revisa) | 6 | 4 | proposta |

## Etapas (`operacao/etapas.json`)

Cada agente tem uma sessão por vez. Por isso, quem está na janela define o máximo simultâneo. Os números vêm do D8, por simulação; nada foi medido com o ChatGPT real nem em 24 horas seguidas.

| Etapa | Na janela | Ao mesmo tempo | Exige |
|---|---|---|---|
| Piloto assistido, 4 h | D1, D6 | 2 | Renato e Joana acompanhando |
| D6 contínuo, 24 h | + D3 | 3 | Joana usando `estado_operacional` |
| + D8 | + D8 | 4 | orçamento de referência do D8 ligado |
| + D4, + D7, + D5, um por vez | todos menos o D2 | 5, 6, 7 | o mesmo, com o `eb1124e` integrado |

`node operacao/janela-texto.mjs <ordens-core.mjs> <etapa> <tarefas>` escreve o texto da janela e o confere com o leitor da custódia. Não assina.

## Piloto do D6

**Antes de começar:** etapas 1 a 4 do `ROTEIRO.md` prontas, com `dia_inteiro.sql` aplicado antes de `cadastro.sql`; credencial do D6 válida; nenhuma ordem em andamento; `desativar-d6.sql` à mão.

1. Renato assina a janela `piloto`: D1 4, D6 3, por 4 horas.
2. Ordem `informar`. Esperado: uma recebida, uma conclusão, um aviso para a Joana.
3. Ordem `executar` pequena. Esperado: sinal durante o trabalho e conclusão com o commit no ramo `claude/d6-<ordem>`.
4. Outra ordem `executar`, cancelada pelo Renato no meio. Esperado: a sessão para no sinal seguinte e nada é entregue depois.
5. Renato encerra a janela. Esperado: nada novo é acionado.

**Parar na hora** (`desativar-d6.sql`): ordem executada duas vezes, entrega fora do ramo, conclusão sem aviso à Joana, ação depois do cancelamento, qualquer efeito em D1 ou D3.

**Aprovado:** os cinco passos como esperado e a conferência do D3. Depois vem o D6 contínuo, que só vale como prova se passar por uma meia-noite e por um dia de fim de semana.

## Entrada do próximo

Só entra se, nas últimas 24 horas da etapa anterior:

- nenhuma ordem foi duplicada, perdida ou ficou sem conclusão e sem impedimento;
- nenhuma ordem ou escrita da Joana foi recusada por limite (429);
- a cota geral e a de escritas ficaram abaixo de 70% em toda hora (85% é parada);
- o D3 deu conta das auditorias.

Recusa só de leitura avulsa não segura a entrada. Reprovou: volta à janela da etapa anterior.

## Troca diária da janela

Assinar no mesmo horário, antes do vencimento: encerrar a atual e abrir a nova em seguida. Fazer com pelo menos 30 minutos de folga: ordem com menos de 25 minutos de validade não é acionada. Quem já está trabalhando segue até concluir; ordem acionada e ainda não recebida espera a janela nova (leitura do código, não ensaiado).

## Prazos e lacunas

- Credencial do D3: vence em 31/12/2026, 23h59 da Bahia. A do D1: 12/01/2027, 1h19. Vencida, o agente para.
- A verificação de quedas e o monitor do D8 não estão agendados. Sem os dois, a madrugada não tem quem perceba uma parada.
- O registro de chamadas do conector (`mcp_log`) cresce sem retenção avaliada com 8 agentes.
- O Registro de Agentes precisa do mesmo horário (`cadastro/saida/registro-horarios.proposta.json`). Ampliar horário exige a passkey do Renato.
- Cada acionamento consome o plano do Claude. O total por janela vai de 7 no piloto a 34 com sete agentes.

## Testes

`testes/continuo.sh`: 17 de 17. Semana inteira conferida minuto a minuto. O cadastro mudou, então repeti só as 18 conferências de instalação e o caso de cinco agentes ao mesmo tempo, com o SQL mais novo do D4 (`3e2fb8c`): todos passaram. Saída em `evidencias/continuo.txt`.

## Volta

`dia_inteiro_volta.sql` devolve a função do D4 idêntica. Para o horário antigo, retirar `horario` da decisão, gerar de novo e aplicar `limites-dN.sql`.
