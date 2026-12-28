# Integridade da missão da Joana Nativa: aproveitar ordem existente e parar com prova

ORD-20261228-G51TYN41 · TSK-20261227-TD1TP8 · D2. **LABORATÓRIO: nada instalado, ligado, publicado, mesclado ou gasto. O HML não foi lido nem tocado, e a missão MIS-20261227-86F65C não foi retomada.**
Base: `main` 90031dc. O pacote é uma pasta isolada; nenhum arquivo existente mudou.

**Não prova o HML.** O D2 não tem o `solutions-tests`. O corpo de `joana_missao`, de `_missao_vetada` e de `missao_criar_etapa`, o `missao.mjs` e a função v28 não estavam disponíveis: a bancada usa substitutos (lista abaixo). Quem fecha essa prova é o D3.

## Causas e correções
| Caso real | Causa | Correção |
|---|---|---|
| 581: tarefa duplicada TSK-20261227-M04EBM | a etapa só sabia criar: nem o plano nem o banco tinham onde dizer "já existe" | a etapa leva `referencia` (TSK ou ORD). O banco confere e liga a etapa ao que existe, sem criar tarefa, emitir, acionar ou gastar o limite do D1 |
| 581: o modelo pode esquecer | só o texto do titular dizia para aproveitar | se a mensagem manda aproveitar um código e nenhuma etapa o traz, a missão inteira é recusada |
| 584: "Pare somente a missão…" virou dúvida e a resposta confirmou parada | a leitura é uma só por conversa e `_missao_vetada` não consome dúvida; o modelo respondia livre | porta `joana_missao_parar`: veto só daquela missão, gravado e relido antes da resposta. O texto do modelo é descartado; sai só o registro do servidor |
| 586: "pare" | funcionava | igual, com e sem o pacote (IM-04) |

## Regras
**Aproveitar.** Vale só se: o titular citou o código na mensagem da missão (fora de aspas); mesmo projeto e sem outro solicitante; tarefa de desenvolvimento do D1, sem bloqueio; ordem assinada desta tarefa, de execução, acionada, em curso no prazo ou concluída; a mais nova da tarefa; sem correção pendente do D3; sem outra missão ativa usando. Fora disso: recusa com motivo, nada fica gravado, **nunca vira tarefa nova**. Se deixar de valer antes da vez da etapa, a missão para e avisa.
A etapa termina quando o D3 aprova a entrega pelo canal assinado, mesmo que a auditoria tenha saído por outra via.

**Parar.** Só o titular, com comando inteiro ("Pare a missão MIS-…"). Pergunta, relato, citação e negação não param. Condição, duas missões ou contraordem: não para e a resposta diz como pedir.
- Suspende só a etapa **desta** missão que ainda não teve ordem acionada. Ordem já acionada segue na Central, e a resposta lista quais. Auditoria e correção automáticas em nome da missão também param.
- A mesma mensagem repetida devolve o mesmo veto. Mensagem antiga, já lida antes do pacote (como a 584), não vira comando ao ser reprocessada.
- **O veto dirigido é definitivo.** Para continuar, o titular pede uma missão nova citando a ordem (IM-19). Retomar a missão parada não faz parte deste pacote.

## Arquivos
- `sql/`: `conferir` (só leitura), `instalar` (uma transação, nasce desligado), `ligar`, `desligar`, `volta`.
- `funcao/`: `encaixar.mjs` (6 âncoras em `missao.mjs` e `encaminhar.mjs`) e `parada.mjs`. `veto.mjs` e `nucleo.mjs` não mudam.
- `testes/`, `evidencias/`.

No banco, `_missao_vetada`, `_ret_veto` e `missao_criar_etapa` ganham uma capa que chama a original, intacta. `_missao_etapa` e `joana_missao` ganham trechos curtos; a versão anterior fica guardada para a volta.

## Condições de encaixe (o instalador para sozinho, sem deixar nada)
1. `_missao_etapa` com md5 `60e53d2cda1a672beac8c07b95c4dcd0`, a lida do HML em 27/12.
2. Os dois trechos de `joana_missao` do MATERIAL 1/2 casam uma vez cada.
3. `_missao_vetada(missoes)` devolve bigint; `missao_criar_etapa()` devolve jsonb.
4. `missoes` e `missao_etapas` com as colunas usadas e os estados `parada` e `concluida` na regra.
5. Função: cada âncora casa uma vez. As de `missao.mjs` e `const deMissao` vieram do MATERIAL; `const dizer`, `if (r.escolher) return` e o `import` vieram da v21 pública e **precisam ser confirmadas na v28**.

## Resultados (PostgreSQL 16 descartável, sem rede)
| Suíte | Resultado |
|---|---|
| `testes/rodar.sh` | 25 ok, 0 falhas |
| `testes/mutacoes.sh` | 37 de 37 defeitos plantados pegos |
| `testes/regressao.sh`: suítes originais do D1, sem o pacote e com ele ligado | 35 ok e 8 falhas nos dois lados, iguais teste a teste |

As 8 falhas já existem nesta bancada sem o pacote; os nomes estão em `evidencias/regressao-d1.txt`. Contraprovas dos dois defeitos reais: IM-03 e IM-16, com o pacote desligado.

**Real:** Central, PTS, canal assinado do D3, encaminhamento, retorno nativo, janelas, `_missao_etapa` e a função v21 com o encaixe.
**Substituto:** tabelas e demais funções da missão (`substituto.sql`), as âncoras da v28 postas na v21 e o invólucro de `missao.mjs` (`como-v28.mjs`).
**Simulado:** modelo, disparo, GitHub, passkey, sessões dos agentes e relógio.

## O que o D3 precisa provar na base privada
1. `encaixar.mjs` sobre a Edge v28 real, `conferir.sql` e `instalar.sql` sobre as funções reais da missão.
2. `limpas` chega inteira a `joana_missao` (que `referencia` não é cortada no caminho) e `RECUSA_MISSAO` aparece ao titular com o motivo.
3. `missao_criar_etapa()` real cria a etapa seguinte a partir de uma etapa `concluida`, e roda na agenda.
4. A rotina real termina a etapa pela `intencao`, também quando a intenção é um pedido comum do titular (IM-17).
5. `missoes.texto_sha256` é o sha256 do texto da mensagem. Se não for, toda adoção é recusada.
6. As suítes da missão (MI-01 a 07) com o pacote ligado, e a conversa real 581/584/586.

## Convivência
- **D2 instalado:** o `conferir.sql` do D2 passa de 15 para 14, por causa da capa em `_ret_veto`; é esperado. A volta do D2 para, sem mudar nada, enquanto este pacote estiver instalado: tire este antes.
- Outro pacote que regrave `_ret_veto`, `_missao_etapa` ou `joana_missao` depois deste faz a volta parar.
- MATERIAL/1, registros-reais e a frase "Hoje só o D1 executa" não foram tocados. Só tarefa do D1 pode ser aproveitada.

## Limites
- "Cancele a missão" não é comando deste pacote: segue a leitura de antes.
- Um "prossiga com o pedido da mensagem N" do titular ainda libera a etapa suspensa daquela mensagem, como hoje; a missão continua parada.
- A comparação do parecer usa o commit da entrega mais recente da tarefa.

## Ordem proposta (só com parecer do D3 e autorização do Renato)
`conferir` → `instalar` (desligado) → função encaixada → `ligar`. Desligar na hora: `desligar.sql`; os vetos gravados continuam valendo. Volta: função anterior, depois `volta.sql`.
