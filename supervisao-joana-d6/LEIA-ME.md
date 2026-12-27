# Supervisão autônoma da Joana Nativa (D6, 27/12/2026)

**Laboratório. Nada foi aplicado, publicado ou ligado.** Ordem do Renato: identificar ordens paradas, avaliar impedimentos, recuperar a mesma ordem sem duplicidade e delegar investigações a outros desenvolvedores habilitados, preservando o trabalho em andamento e as guardas existentes.

## O que ela faz

A cada 2 minutos o banco olha as ordens da Joana que nasceram de um pedido do titular. Não há chamada de modelo.

| Situação | O que acontece |
|---|---|
| Causa passageira da Central (sem janela, intervalo mínimo, quantidade da janela) | Espera a condição passar e **reabre a mesma ordem** |
| Causa técnica escrita pelo agente, ou sessão que não abriu ou caiu | **Outro** desenvolvedor habilitado investiga, só lendo, numa tarefa própria. Com o diagnóstico "recuperável", a mesma ordem é reaberta e o diagnóstico vai como nota na tarefa |
| Depende de decisão, acesso, credencial, merge, publicação ou gasto | Avisa o titular uma vez. Nunca investiga nem reabre |
| Validade assinada vencida ou curta | Avisa. Não emite outra ordem no lugar |
| Reaberta pelo titular, mas esquecida na fila | Pede à Central que acione a mesma ordem |
| Sessão ativa, mesmo calada | **Não toca.** Depois de 120 min sem registro, só avisa |
| Missão que parou só por esse impedimento | Volta junto com a ordem |

`select joana_memoria.supervisao_situacao()` lista toda ordem parada e diz quem cuida dela.

## O que foi reaproveitado (e não foi alterado)

Ordem assinada `reabrir`, que a delegação da Joana já permite; `emitir_unico` e `acionar_retomada` (D4); janelas delegadas; saldos e limites da Central; vetos, leituras e suspensão da nativa; retorno e missão (D1); trava por tarefa. Nenhuma função existente do banco muda. Na função da Joana, muda só o `index.ts`, em 3 pontos, e entra o arquivo `supervisao.mjs`.

## Por que não duplica

- "Reabrir" não cria ordem de trabalho: devolve a mesma à fila. As travas do D4 e a trava por tarefa valem também na volta.
- Um acompanhamento por registro de impedimento; reserva de 60 s com código sorteado antes; tudo é relido na transação que emite; resposta perdida é resolvida pelo que está na Central.
- Se a tarefa já seguiu com outra ordem, ela sai de cena.

## Limites (tabela `joana_memoria.config`, chave `supervisao_regras`)

2 reaberturas por ordem; 1 investigação por ordem; 6 ações em 24 h somando tudo; espera de 5 min, que dobra a cada volta; a investigação exige 90 min de validade restante. Investigadores: D2 e depois D1. O D3 fica de fora por ser o auditor, quem parou não investiga a si mesmo e quem fez a entrega não investiga a auditoria dela.

`recuperar_agente_parado` nasce **false**: quando a Central abre a decisão "precisa do Renato", a ordem só é reaberta depois da decisão dele. Com `true`, ela reabre sem esperar. É decisão do Renato.

## Como ligar (só depois do parecer do D3 e com ordem do Renato)

1. `sql/conferir.sql` (só leitura).
2. `sql/supervisao.sql`. Instala desligada; nada muda.
3. Função: `node funcao/encaixar.mjs <função em uso> <pasta nova>` e publicar a pasta nova. Se o D2 for instalado, encaixar **primeiro o D2 e depois a supervisão**. O encaixe para se o `index.ts` não for o da v24.
4. `set supervisao.modo = 'observar';` e `sql/ligar.sql`. Só registra o que faria. Acompanhar por alguns dias.
5. `set supervisao.modo = 'agir';` e `sql/ligar.sql`.

Na ativação, ordem que já venceu é história: não gera aviso.

## Como desfazer

`sql/desligar.sql` para na hora (o que já foi emitido segue pelas regras da Central). `sql/supervisao_volta.sql` remove o que foi instalado; com trilha gravada, as três tabelas ficam, fechadas. A função anterior volta publicando a pasta anterior.

## Testes

`SOLUTIONS_TESTS=<clone> bash testes/rodar.sh` (~2 min) · `testes/mutacoes.sh` (~2 min) · `testes/regressao.sh` (~8 min). Resultados em `evidencias/`.

| Prova | Resultado |
|---|---|
| 22 casos, com o D2 instalado | 22 passam |
| Os mesmos 22, com 11 funções da Central idênticas às do HML (md5) | 22 passam |
| 10 casos na v24 sem o D2, como o HML está hoje | 10 passam |
| 30 defeitos plantados | 30 pegos |
| Testes do D1 e do D2, antes e depois | 105 passam e 6 falham, iguais teste a teste; as 6 já falhavam antes, pela bancada |

Simulados: modelo, `/fire`, GitHub, passkey, relógio e as sessões dos agentes. `testes/hml-por-md5.py` remonta as funções do HML a partir do histórico; a saída tem fonte privada e **não pode** entrar neste repositório, que é público.

## O que não está provado ou não cobre

- **Hoje, no HML, só o D1 executa.** Até o D2 ser ligado, impedimento técnico do D1 vira aviso ao titular, sem investigação.
- Nenhuma rotina real recebeu ainda uma ordem de investigação. O diagnóstico depende de o agente escrever a linha `DIAGNOSTICO:`; sem ela, o caso vai ao titular.
- A validade é parte do texto assinado: ordem vencida não tem recuperação automática.
- A leitura do impedimento é por palavras e, na dúvida, manda ao titular. Um texto como "sem precisar de merge" também vai ao titular.
- Investigação já emitida e ainda na fila sai mesmo se o titular vetar nesse meio-tempo (é só leitura); a ordem original continua segura pelo veto.
- `_missao_etapa` do laboratório difere da do HML só no limite diário; não é usada pela supervisão.
- O D8 e outros executores precisam entrar na delegação assinada e na lista de investigadores.
