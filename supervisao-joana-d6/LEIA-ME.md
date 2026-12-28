# Supervisão autônoma da Joana Nativa (D6, 28/12/2026) · para a função v30 e o conjunto do D4

**Laboratório. Nada foi aplicado, publicado ou ligado.** Ordem do Renato: identificar ordens paradas, avaliar impedimentos, recuperar a mesma ordem sem duplicidade e delegar investigações a outros desenvolvedores habilitados, preservando o trabalho em andamento e as guardas existentes.

**Base:** função v30 e HML lido em 28/12; conjunto da autonomia `33ce243`; cadastro de D4 a D8 `5d84256` (opcional). Funciona também sem os dois.

## O que ela faz

A cada 2 minutos o banco olha as ordens da Joana que nasceram de um pedido do titular. Não há chamada de modelo.

| Situação | O que acontece |
|---|---|
| Causa passageira da Central (sem janela, intervalo mínimo, quantidade da janela) | Espera a condição passar e **reabre a mesma ordem** |
| Causa técnica escrita pelo agente, ou sessão que não abriu ou caiu | **Outro** desenvolvedor habilitado investiga, só lendo, numa tarefa de análise. Com o diagnóstico "recuperável", a mesma ordem é reaberta e o diagnóstico vai como nota na tarefa |
| Ordem recebida e calada há 75 min | Outro desenvolvedor investiga, só lendo. **A ordem não é tocada.** O titular é avisado só se a investigação não resolver |
| Ninguém pode investigar | O titular é avisado e a Joana recebe a informação, uma vez. Nada é aberto, acionado ou reaberto. Com o contorno ligado, o caso fecha e a missão segue por ele |
| Depende de decisão, acesso, credencial, merge, publicação ou gasto | Avisa o titular uma vez. Nunca investiga nem reabre |
| Validade assinada vencida ou curta | Avisa. Não emite outra ordem no lugar |
| Ordem reaberta que ficou na fila ou levou 429 | A mesma ordem tenta de novo quando a Central aceitar, até a validade acabar |
| O contorno, ou o "retome a missão" do titular, já pôs outra tentativa no lugar | A ordem antiga sai de cena |
| O titular vetou, desistiu ou falou em parar | Espera por ele |

`select joana_memoria.supervisao_situacao()` lista toda ordem parada e diz quem cuida dela.

## Os pontos pedidos pelo D4

| Pedido | Como ficou | Prova |
|---|---|---|
| Separar o que é mesmo do Renato | A linha `FALTA_DE: titular` ou `FALTA_DE: tecnico` decide, com a mesma leitura do contorno. Sem ela, vale a leitura por palavras; o que o contorno lê como do titular também é aqui. Citar o Renato, "acesso" ou "produção" não basta | SA-04, SA-26 |
| Não reabrir ordem que o contorno substituiu | Conferido ao avaliar, ao reservar e ao emitir | SA-27, SA-28 |
| Ordem do D1 reaberta que leva 429 | Tenta de novo com a espera da Central (15 min, dobrando até 120) e reabre a janela que fechou | SA-29, SA-30 |
| D1 que recebe e some (PP-54) | Percebido aos 75 min; o titular sabe em menos de 3 h | SA-35, PP-54 |
| Escolher quem investiga | Pergunta a `_exec_diagnostica(agente)` e exclui quem parou, quem está calado e quem trabalhou na tarefa. Sem o cadastro, vale D1 a D3, e a lista de auditores da Central tira o D3 | SA-34, SA-36 |
| Texto da investigação | É o de `_exec_investigacao(registro, causa)`, letra por letra. Nulo = não se emite, e o titular é avisado. Sem o cadastro, vale o texto daqui | SA-36 |
| Ordem calada, que não tem registro de impedimento | `_exec_investigacao` não se aplica a ela. O texto é o daqui e vai só a quem recebe ordem comum, nunca a quem só diagnostica | SA-36 |
| Uma sessão por ordem (PN-10) | A reabertura é da Joana, não da Central, e sempre depois de impedimento: a sessão nova entra, a antiga não volta | SA-38 |
| Contorno só com a supervisão | `ligar-contorno.sql` PARA em "observar" e passa em "agir". Desligar, desfazer ou voltar a "observar" desliga o contorno junto; religar não o religa sozinho | SA-39 |
| Contorno e `retomar_missao` juntos | Uma ordem viva por vez e uma retomada por parada. A supervisão vem primeiro e o contorno espera | SA-40 |
| Missão | Com o contorno desligado, nenhuma linha dela é gravada; `_ret_avaliar` não é tocada | SA-17 |

## O que foi reaproveitado (e não foi alterado)

Ordem assinada `reabrir`, que a delegação da Joana já permite; `emitir_unico` e `acionar_retomada` (D4); janelas delegadas; saldos, limites e espera do 429 da Central; vetos, leituras e suspensão da nativa; retorno e missão (D1); trava por tarefa; canal de eventos da Joana. Nenhuma função existente do banco muda (só a lista opcional do isolamento). Na função da Joana, muda só o `index.ts`, em 3 pontos, e entra o arquivo `supervisao.mjs`.

## Por que não duplica

- "Reabrir" não cria ordem de trabalho: devolve a mesma à fila. As travas do D4 e a trava por tarefa valem também na volta.
- Um acompanhamento por fato; reserva de 60 s com código sorteado antes; tudo é relido na transação que emite; resposta perdida é resolvida pelo que está na Central.
- Uma investigação por ordem. Se a tarefa já seguiu com outra ordem, a supervisão sai de cena.

## Limites (tabela `joana_memoria.config`, chave `supervisao_regras`)

2 reaberturas por ordem; 1 investigação por ordem; 6 ações em 24 h somando tudo; espera de 5 min, que dobra a cada volta; a investigação exige 90 min de validade restante; silêncio de 75 min (`silencio_min`); 30 min para a ordem calada dar notícia depois de investigada (`silencio_resposta_min`).

- `recuperar_agente_parado` nasce **false**: quando a Central abre a decisão "precisa do Renato", a ordem só é reaberta depois da decisão dele. É decisão do Renato.
- `retomar_missao` nasce **"com_contorno"** (decisão do D4, 28/12): vale enquanto o contorno estiver ligado. `true` = sempre; `false` = nunca.

A missão não volta no momento da reabertura, e sim quando a ordem reaberta traz notícia nova (a entrega ou outro impedimento). Antes disso a rotina da missão, a cada 2 minutos, leria de novo o impedimento velho e a pararia outra vez. Isso acontecia na `1e1dffd` com a chave ligada, e a SA-40 achou. Até a entrega, a missão aparece como parada, com a ordem em andamento.

## Instalar e ligar (só depois do parecer do D3 e com ordem do Renato)

1. Conjunto do D4: `pacote/instalar.sql` (contorno desligado).
2. `sql/conferir.sql` (só leitura) e `sql/supervisao.sql`. Nasce desligada. Também `sql/isolamento_lista.sql`, depois do vínculo.
3. Cadastro de D4 a D8, se for usado. Pode vir antes ou depois deste pacote.
4. Função: C1–C3 (`+coord4+contorno1`), vínculo e por fim `node funcao/encaixar.mjs <pasta em uso> <pasta nova>`. A C1–C3 vem primeiro, porque só aceita a v30 exata. Quem publicar a nativa depois repete este passo.
5. `set supervisao.modo = 'observar';` e `sql/ligar.sql`: só registra o que faria.
6. `set supervisao.modo = 'agir';` e `sql/ligar.sql`. Só então o `pacote/ligar-contorno.sql` do D4 passa.

Na ativação, ordem que já venceu é história: não gera aviso.

## Retirar: a ordem certa

| # | Passo | Fora de ordem |
|---|---|---|
| 1 | `sql/desligar.sql`: desliga a supervisão e o contorno. O que já foi emitido segue pelas regras da Central | |
| 2 | Republicar a função anterior | |
| 3 | `sql/isolamento_lista_volta.sql`, se usada, e `sql/supervisao_volta.sql` | a volta do conjunto PARA |
| 4 | Volta do cadastro de D4 a D8 (`9_volta.sql`), se instalado | a volta do conjunto PARA |
| 5 | `pacote/volta.sql` do conjunto | |

Com uso, a trilha fica guardada em `supervisao_historico` e `supervisao_passos_historico`; por isso a volta do conjunto não PARA por ela, e reinstalar a devolve ao lugar. A SA-39 faz os passos 1, 3 e 5 depois de uma recuperação inteira e compara com a foto do HML: tudo o que havia continua igual. A chave de configuração fica fora dessa comparação.

## Testes

`SOLUTIONS_TESTS=<clone> bash testes/rodar.sh` (~6 min) · `testes/mutacoes.sh` · `testes/regressao-d4.sh` (~1 min) · `testes/regressao.sh` (~8 min). Resultados em `evidencias/`. `C1C3=<commit>` repete com outra versão do conjunto.

O banco é o espelho do HML com as peças instaladas até 28/12, conferido por md5 antes de rodar.

| Prova | Resultado |
|---|---|
| 40 casos na v30, como no HML hoje | 40 passam |
| Os mesmos 40 com o pacote `33ce243` instalado e ligado | 40 passam |
| Prova de ponta a ponta do D5 (`60e4f46`), com esta supervisão no lugar do dublê e o contorno ligado | 29 de 31. PP-54 passa. Faltam PP-61 e PP-62, do distribuidor, que não rodam nesta bancada |
| Defeitos plantados | 63 de 63 pegos |
| Prova conjunta do vínculo do D4, antes e depois | 7 de 7, iguais |
| Testes do D1 e do D2, antes e depois | 100 passam e 11 falham nos dois lados, iguais teste a teste |
| Aceitação do D7 (`f010491`), com o adaptador ajustado | 13 de 22, com e sem o D2 (antes, 10 e 5). Os 9 restantes: SA-01 a SA-04, na lista por decisão do D4, e o prazo de 23 min da SA-05 do D1 |

As linhas do D5, do D1 e do D2 e do D7 foram medidas na `1e1dffd`, sobre o `78efead`, e não foram repetidas neste commit.

Simulados: modelo, `/fire`, GitHub, passkey, relógio e as sessões dos agentes.

## Para o D7: o que mudou para o adaptador

- A tabela `supervisao_silencios` não existe mais. Ordem calada é linha de `supervisao`, com causa `sessao_calada`: `agente_parado`, ou `sessao_nao_iniciada` se a sessão nunca abriu.
- Encaminhamento à Joana sem investigador: coluna `informe`, já na forma `{tabela, id, destino}`.
- `base.sh` não define mais `FUNCAO_S24`: a base é a v30.
- A bancada grava as fases com `por = 'laboratorio'`; a guarda P-1, já no HML, exige o emissor do agente. O prazo do D3 (`central_prazo_agente`) precisa estar na configuração.
- A SA-05 do D1 espera 23 min; o D4 fixou 75.
- SA-01 a SA-04 (atraso de recebimento e registro da sessão que a Central ainda está tentando) ficaram na lista, por decisão do D4.

## O que não está provado ou não cobre

- Nenhuma rotina real recebeu ainda uma ordem de investigação. O diagnóstico depende de o agente escrever a linha `DIAGNOSTICO:`; sem ela, o caso vai ao titular.
- **D4 a D8 só investigam quando a delegação da Joana os incluir** (`custodia/chaves-ordens.json`, ato do Renato). Sem isso a Central recusa a ordem ("fora da delegação") e, depois de duas falhas, a supervisão tenta outro. Aqui a ordem a eles foi montada e conferida pela trava do cadastro, não executada.
- Hoje no HML só o D1 executa e o D2 está desligado: quem para é o D1 e ninguém pode investigá-lo. O caso vira aviso.
- Ordem vencida não tem recuperação automática: a validade faz parte do texto assinado.
- Sem `FALTA_DE`, a leitura do impedimento é por palavras e, na dúvida, manda ao titular.
- Investigação já emitida e ainda na fila sai mesmo se o titular vetar nesse meio-tempo (é só leitura); a ordem original continua segura.
- A volta do cadastro de D4 a D8 com esta supervisão não foi rodada em conjunto.
