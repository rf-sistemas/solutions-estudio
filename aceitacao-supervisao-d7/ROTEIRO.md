# Aceitação da supervisão autônoma da Joana Nativa

Testes do D7 para a solução do D6. **Aqui não há supervisão nenhuma**: a suíte provoca a falha numa Central de laboratório, deixa a solução do D6 trabalhar e confere o resultado. Só laboratório: banco descartável, sem HML, sem rede, sem despesa e sem implantação.

## Situação em 27/12/2026

A solução do D6 ainda não estava publicada em nenhum ramo. **Ela não foi testada.** O que está provado é a própria suíte:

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
| D1 | 5 min | 20 min | **75 min, proposta do D7** |
| D3 | 25 min | 45 min | 45 min |

Os demais são os que a Central já usa. A Central não tem limite de parada para o D1; 75 fica acima do silêncio mais longo já visto num trabalho que terminou bem. A folga de 5 min e o prazo de 10 min da investigação também são propostas do D7. Se o Renato ou o D6 fixarem outros números, mudar o arquivo; os minutos dos casos e do gabarito precisam acompanhar.

## O que o D6 entrega para o teste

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
