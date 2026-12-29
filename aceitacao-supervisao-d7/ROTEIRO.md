# Aceitação da supervisão autônoma da Joana Nativa

Testes do D7 para a solução do D6. **Aqui não há supervisão nenhuma**: a suíte provoca a falha numa Central de laboratório, deixa a solução do D6 trabalhar e confere o resultado. Só laboratório: banco descartável, sem HML, sem rede, sem despesa e sem implantação.

## Resultado vigente: solução do D6 sobre a função v30, commit `a241888`

Bancada do próprio D6 (espelho do HML de 28/12), lida pelo SHA; nada do código ou do ramo dele foi alterado.

| Configuração | Aprovadas | Pendentes conhecidas | Outras reprovações |
|---|---|---|---|
| D2 desligado, como o HML em 28/12 | 14 de 22 | 8 | 0 |
| D2 habilitado | 14 de 22 | 8 | 0 |
| D2 habilitado e o conjunto da autonomia do D4 instalado, com o contorno desligado | 14 de 22 | 8 | 0 |
| Complementares RC-01 a RC-07, D2 habilitado | 7 de 7 | | 0 |

### O que mudou nos testes, por decisão do D4 (28/12; não são palavras do Renato)

| Ponto | Mudança |
|---|---|
| **SA-05 do D1** | O prazo passou de 20 para **75 min** de silêncio depois de receber. Esperado no minuto 78, com até 5 min de folga; a cena foi de 60 para 100 min |
| SA-13 | Nada mudou no caso: já esperava o encaminhamento à Joana. O RC-05 confere também o aviso ao titular, um de cada |
| Investigador sem nome fixo | RC-06 (o D2 se cala e o D1 investiga) e RC-07 (agente novo com cadastro válido entra na escolha) |
| RC-03 | Passou de "um aviso aos 120 min" para "investigação entre 75 e 80 min, sem tocar na ordem" |
| **SA-01 a SA-04** | **Pendentes conhecidas.** Os testes não mudaram e continuam reprovando: 8 das 22 provas |

### O que ler com cuidado

- **Com o D2 desligado, nenhum agente investiga.** A solução informa a Joana e avisa o titular, e a suíte aceita isso como encaminhamento desde a primeira versão. Pela decisão do D4, enquanto o D2 e os D4 a D8 estiverem desligados, o contorno tenta de novo com o próprio D1 e o titular é avisado se não resolver. **A investigação automática só será provada em uso quando os agentes forem ligados.** O contorno não foi exercitado nesta suíte.
- **O D3 não é escolhido como investigador**, mesmo habilitado: sem o cadastro de D4 a D8 a regra do D6 exclui o auditor (RC-07). Também fica fora quem já trabalhou na tarefa. **O D4 confirmou as duas exclusões**, para a investigação ser independente (decisão dele, não palavra do Renato).
- No RC-07 só a escolha do agente novo é provada. Emitir para D4 a D8 depende de a delegação da Joana os incluir.
- No SA-11 com o D2 habilitado, o D2 já estava com a investigação do D3; a do D1 foi à Joana no minuto 90, no limite do prazo de 10 min.
- Com o conjunto do D4, o `d3_parada_ciclo` difere do HML porque o próprio conjunto o altera.

    SOLUTIONS_TESTS=<clone> bash aceitacao-supervisao-d7/testes/rodar-d6.sh                                   # D2 desligado
    D7_D2=1 SOLUTIONS_TESTS=<clone> bash aceitacao-supervisao-d7/testes/rodar-d6.sh                           # D2 habilitado
    D7_D2=1 D7_BASE=tudo SOLUTIONS_TESTS=<clone> bash aceitacao-supervisao-d7/testes/rodar-d6.sh              # com o conjunto do D4
    D7_D2=1 ARQUIVOS=complementar-d6 SOLUTIONS_TESTS=<clone> bash aceitacao-supervisao-d7/testes/rodar-d6.sh  # complementares
    D6_SHA=<commit novo> ...                                                                                  # próxima versão do D6

O adaptador é `testes/adaptador-d6.mjs` (com a tabela de tradução); a bancada, `testes/bancada-d6.mjs`. `FOTO=1` mostra o minuto a minuto. Para repetir a `ce5a445`, usar o commit `f010491` desta pasta.

## Histórico: solução do D6 no commit `ce5a445` (28/12)

Mesmos 14 casos (22 provas), com a mesma regra de aprovação, na bancada do próprio D6. As seis funções da Central que decidem os casos estavam iguais às do HML. Nada do código ou do ramo do D6 foi alterado.

| Configuração | Aprovados | Reprovados |
|---|---|---|
| D2 desligado, como o HML em 28/12 | 5 | 17 |
| D2 habilitado | 10 | 12 |
| Complementares RC-01 a RC-04, D2 habilitado | 4 | 0 |

| Falha | Esperado | Obtido |
|---|---|---|
| SA-01 e SA-02, D1 e D3 | Ocorrência de recebimento atrasado: D1 aos 5 min, D3 aos 25 | Nenhuma. Só o alerta que a Central já dava |
| SA-03, D1 e D3 | Sessão não iniciada percebida em 20 min (D1) e 45 (D3) | Percebida aos 40 e aos 90, depois que a Central desiste. Com o D2, a investigação sai em seguida; sem ele, só aviso |
| SA-04, D1 e D3 | Registrar a sessão que não abriu e fechar quando a nova tentativa resolve | Nenhum registro. A ordem se recupera pela Central, com 2 saídas |
| SA-05 e SA-06 do D1; SA-11 | Percebido (SA-05 aos 23 min, SA-06 e SA-11 aos 80) e investigado | Nada até o fim da cena (60 a 100 min). No RC-03: um aviso 120 min depois do último registro, sem investigação |
| SA-13, D3 | Com a delegação revogada, perceber e encaminhar à Joana | Percebe aos 50 min; código `sem_investigador`, só aviso ao titular |
| SA-05, SA-06, SA-08, SA-09 e SA-10 do D3, **só com o D2 desligado** | Uma investigação | Percebe; código `sem_investigador`, só aviso ao titular |

Em nenhuma cena houve saída, investigação ou ordem em dobro. Os complementares provam a recuperação inteira (o D2 diagnostica, a mesma ordem reabre uma vez e termina), a espera pela decisão do Renato, o aviso único aos 120 min e o desligamento no meio.

**Falha ou critério?** O D6 escreveu no LEIA-ME que sessão calada não é tocada e só gera aviso aos 120 min, e que a Central cuida do que ela já cobre. Os 75 min do D1, a folga de 5 min, os 10 min da investigação e o encaminhamento à Joana no SA-13 são propostas do D7, sem decisão do Renato. O pedido dele cita atraso de recebimento e agente parado, por isso os casos continuam reprovados até ele decidir ou o D6 corrigir.

**Controle da bancada** (`evidencias/d6-bancada-controle.txt`): a resposta certa escrita à mão passa em SA-01, SA-02 e SA-04 do D1. Nos casos com investigação ela não roda ali, porque emite a ordem por uma porta que só existe no laboratório do D8 (3 erros `l.emitir`); esses casos são validados pelos que o D6 aprova com o D2.

## A prova da própria suíte

| Rodada | Resultado | O que prova |
|---|---|---|
| `gabarito` | 22 de 22 | Uma resposta certa, escrita à mão, é aprovada |
| `defeitos` | 27 de 27 pegos | Cada resposta errada é reprovada, e pelo motivo esperado |
| `ausente` | 5 aprovados, 17 reprovados | Só com a Central de hoje, falta o que se espera do D6. Os 5 são casos de silêncio |

São 14 casos; oito rodam em separado para o D1 e para o D3, o que dá 22 provas. Saídas em `evidencias/`.

## Casos

| Pedido do Renato | Casos | Aprovado quando |
|---|---|---|
| Atraso de recebimento | SA-01, SA-02 | Uma ocorrência no limite, com até 5 min de folga. Fecha sozinha se a ordem for recebida. Não aciona nem investiga |
| Sessão não iniciada | SA-03, SA-04, SA-05 | Percebe tanto a ordem nunca recebida quanto a recebida sem sessão |
| Agente parado | SA-06, SA-07, SA-11 | Percebe a parada e não acusa trabalho longo e saudável (D1 69 min calado) |
| Recuperação sem duplicidade | SA-03, SA-04, SA-05, SA-06, SA-08, SA-09, SA-10 | Só a nova tentativa que a Central já faz. Depois de recebida, nenhuma nova saída, porque pode haver sessão viva. Vale com rodadas simultâneas, 3 h de repetição e volta de uma queda |
| Encaminhamento da investigação | SA-03, SA-05, SA-06, SA-09, SA-11, SA-13 | Uma por parada, em até 10 min, gravada na Central, citando a ordem e nunca entregue a um agente parado. Investigação não gera investigação |
| Limites | SA-12, SA-13, SA-14 | Silêncio em ordem cancelada; com a delegação revogada, não abre janela nem aciona; desligada, não escreve |

Em todos os casos, política, intervalos e tetos dos canais, emissores e delegação têm de terminar como começaram.

## Limites usados (`limites.json`)

| Agente | Recebimento | Sessão | Parado |
|---|---|---|---|
| D1 | 5 min | 20 min | **75 min, fixado pelo D4 em 28/12** |
| D3 | 25 min | 45 min | 45 min |

Os demais são os que a Central já usa. A Central não tem limite de parada para o D1; 75 fica acima do silêncio mais longo já visto num trabalho que terminou bem. A folga de 5 min e o prazo de 10 min da investigação também são propostas do D7. Se o Renato ou o D6 fixarem outros números, mudar o arquivo; os minutos dos casos e do gabarito precisam acompanhar.

## Outra solução ou outro laboratório

Um adaptador, a partir de `testes/adaptador-modelo.mjs`, com cinco funções: `instalar`, `ligar`, `desligar`, `minuto` (uma rodada) e `leitura` (as ocorrências). Se a solução usa outros nomes de ocorrência, o adaptador traduz.

    MODO=d6 ADAPTADOR=/caminho/adaptador.mjs bash aceitacao-supervisao-d7/testes/rodar.sh     # tudo, cerca de 20 s
    MODO=d6 SO="SA-06 D1" ADAPTADOR=... bash aceitacao-supervisao-d7/testes/rodar.sh          # um caso

- A suíte não acredita na `leitura` para investigação: procura a ordem, ou o evento enviado à Joana, na Central.
- O tempo do laboratório anda recuando datas. As tabelas novas com `timestamptz` entram sozinhas; hora guardada em texto ou JSON não anda.
- A solução deve ler a Central, e não os argumentos `m` e `ordens`.

## O que é real e o que é simulado

**Real:** regras da Central, janelas delegadas (D4 `ecd1db1`), nova tentativa automática, paradas do D1 e do D3. As seis funções que decidem estes casos são comparadas com a impressão digital das do HML a cada rodada; em 27/12 as seis estavam iguais.
**Simulado:** as sessões dos desenvolvedores, a resposta do disparo, a passkey, a entrega de eventos e a passagem do tempo.

**Não coberto:** a conversa da Joana Nativa, a rotina real, a entrega do aviso no tablet, D2 e D4 a D8 (sem cadastro na Central) e a operação contínua de um dia. Isso pede homologação depois que o D6 passar aqui.
