# Integridade da missão da Joana Nativa: aproveitar ordem existente e parar com prova

ORD-20261228-G51TYN41, corrigida em **ORD-20261228-GHK3QC9Y** · TSK-20261227-TD1TP8 · D2. **LABORATÓRIO: nada instalado, ligado, publicado, mesclado ou gasto. O HML não foi lido nem tocado, e a missão MIS-20261227-86F65C não foi retomada.**
Base: `main` 90031dc. O pacote é uma pasta isolada; nenhum arquivo existente mudou.

**Não prova o HML.** O D2 não tem o `solutions-tests`: nem a função v23/v28, nem o corpo real de `joana_missao`, `_missao_vetada`, `_missao_avancar` e `missao_criar_etapa`, nem o PARECER completo do D3 (foram usados a nota 7 da tarefa e o texto da ordem). A bancada usa substitutos, listados abaixo. Quem fecha essa prova é o D3.

## Correção do parecer ORD-20261228-492JGAHP, item a item
Cada item tem um teste que **falha no pacote reprovado (c15324c) e passa agora**, na mesma bancada: `evidencias/contraprova-c1-c7.txt`, 7 de 7.

| Item | Causa | Correção | Prova |
|---|---|---|---|
| **C1** função muda com o D2 | a troca terminava em `// D2…` e a linha real segue com o import de `destino.mjs`, que virou comentário. Reproduzido: `aoD2 is not defined` | o import de `parada.mjs` fica em linha própria, **antes** da linha do núcleo. O encaixe agora pede ao Node a lista de imports de cada arquivo, antes e depois: se não compila ou se um import sumiu, PARA e apaga a saída | IM-24: conversa inteira com o D2 encaixado **e ligado** |
| **C2** referência cortada | `planoEntregaUnica` e `missao()` remontam a etapa só com título e objetivo | `planoEntregaUnica` fica intacta e é embrulhada por `referencia.mjs`; `missao()` leva a referência em cada remontagem. Entrega única que junta aproveitamento com trabalho novo vira `AMBIGUA`, e o banco recusa a missão inteira | IM-25: da função até o SQL; inválida, inexistente e ambígua não deixam nada gravado |
| **C3** "prossiga" emitia por missão parada | a porta `joana_encaminhar` só olhava a suspensão, e "prossiga" a retira | guarda no banco em `liberar`, `reservar_ordem`, `emitir_ordem`, `acionar_ordem` e `retomaveis`: etapa de missão parada, cancelada ou vetada é recusada com o motivo. O ciclo de retorno também não audita nem corrige em nome dela | IM-26: conversa, `retomar()`, porta direta e reserva viva. Pedido comum continua voltando com "prossiga" |
| **C4** missão travava | a etapa fechava e `etapa_atual` ficava | fecha e aponta para a próxima no mesmo comando, com a missão travada e só se o ponteiro ainda está na etapa | IM-27: 4 rotinas simultâneas, três caminhos de aprovação |
| **C5** `missao_etapas_intencao_key` | a etapa da missão parada segurava a intenção | a chave **não muda** e segue garantindo um dono ativo. O vínculo antigo passa para `intencao_historica`, na própria etapa, com passo `vinculo_transferido`. A mensagem da missão nova passa a ser a autorização | IM-28: parada dirigida, "pare" marcado e ainda não marcado; nada é reemitido; duas ativas = recusa |
| **C6** sem vínculo | a adoção não chamava a porta | chama `estudio_joana('vincular')` antes de confirmar; recusa da porta desfaz a missão. Uma pré-conferência só de leitura diz o motivo antes | IM-29: conta, projeto, demanda, login e recusa da própria porta |
| **C7** retorno não voltava | dependia do vínculo | com o vínculo, `_sincronizar` traz tudo. A rotina da missão completa o que faltar a cada rodada, com a missão ativa ou parada, uma vez por evento | IM-30: antes e depois da adoção, simultâneo e repetido; a missão não anda |

**Decisão de desenho a conferir (C6/C7).** Uma tarefa só pode pertencer a uma conversa (`encaminhamentos.tarefa` é única). Se ela já é de **outra conversa da mesma conta e projeto**, o vínculo não é tirado de lá: a conversa que aproveita recebe cópia dos eventos (fonte `adocao:…`; a entrega entra como andamento, para não confundir a conferência de pareceres).

**Atenção ao caso real.** `vincular` recusa tarefa de outra demanda. A TSK-20261227-AZSFZ5 não está ligada a nenhuma conversa: se a demanda dela não for a da conversa DEM-20261227-P3YNH5JQ, a adoção será **recusada com esse motivo**, sem criar nada. Não contornei essa trava. Conferir antes de ligar.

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
- `funcao/`: `encaixar.mjs` (8 âncoras em `missao.mjs` e `encaminhar.mjs`), `parada.mjs` e `referencia.mjs`. `veto.mjs` e `nucleo.mjs` não mudam.
- `testes/`, `evidencias/`.

No banco, `_missao_vetada`, `_ret_veto` e `missao_criar_etapa` ganham uma capa que chama a original, intacta. `_missao_etapa`, `joana_missao` e `joana_encaminhar` ganham trechos curtos; a versão anterior fica guardada para a volta.

## Condições de encaixe (o instalador para sozinho, sem deixar nada)
1. `_missao_etapa` com md5 `60e53d2cda1a672beac8c07b95c4dcd0`, a lida do HML em 27/12.
2. Os dois trechos de `joana_missao` do MATERIAL 1/2 casam uma vez cada.
3. `_missao_vetada(missoes)` devolve bigint; `missao_criar_etapa()` devolve jsonb.
4. As duas âncoras de `public.joana_encaminhar` casam uma vez cada (conferido na versão do D2).
5. `missoes` e `missao_etapas` com as colunas usadas e os estados `parada` e `concluida` na regra.
6. Função: cada âncora casa uma vez, senão PARA. As de `limpas` e `const deMissao` vieram do MATERIAL; `const dizer`, `if (r.escolher) return` e o `import`, da v21 pública. **As do C2 vieram só da descrição do D3**: `planoEntregaUnica` como `function` ou `const` no começo da linha, e em `encaminhar.mjs` ao menos uma remontagem `(x) => ({ titulo: …, objetivo: …`. A saída mostra quantas vezes cada uma casou.

## Resultados (PostgreSQL 16 descartável, sem rede)
| Suíte | Resultado |
|---|---|
| `testes/rodar.sh` | 32 ok, 0 falhas (25 de antes e 7 novos) |
| `testes/contraprova.sh`: C1 a C7 no pacote reprovado | 7 de 7 falham |
| `testes/mutacoes.sh` | 61 de 61 defeitos plantados pegos |
| `testes/regressao.sh`: suítes originais do D1, sem o pacote e com ele ligado | 35 ok e 8 falhas nos dois lados, iguais teste a teste |

As 8 falhas já existem nesta bancada sem o pacote; os nomes estão em `evidencias/regressao-d1.txt`. Contraprovas dos dois defeitos reais: IM-03 e IM-16, com o pacote desligado.

**Real:** Central, PTS, canal assinado do D3, encaminhamento, retorno nativo, janelas, conversa e vínculo (`estudio_joana`), `_missao_etapa`, integração do D2, `enc_neutro.sql` da classificação, MATERIAL/1 (4584f83, desligado) e a função v21 com o encaixe do D2 e o deste pacote.
**Substituto:** tabelas e demais funções da missão (`substituto.sql`), as âncoras da v28, `planoEntregaUnica` e `missao()` postos na v21 (`como-v28.mjs`), e a cópia do encaixe do D2 que aceita a v21. A classificação em JavaScript **não** entrou: ela só aceita a v23.
**Simulado:** modelo, disparo, GitHub, passkey, sessões dos agentes e relógio.

## O que o D3 precisa provar na base privada
1. `encaixar.mjs` sobre a Edge v28 real, `conferir.sql` e `instalar.sql` sobre as funções reais da missão.
2. A referência chega ao SQL pela função real, com e sem entrega única (C2), e `RECUSA_MISSAO` aparece ao titular com o motivo.
3. `missao_criar_etapa()` real cria a etapa para a qual `etapa_atual` aponta, roda na agenda, e `_missao_avancar` não anda de novo uma etapa já `concluida` (C4).
4. A rotina real termina a etapa pela `intencao`, também quando a intenção é um pedido comum do titular (IM-17).
5. Nenhum gatilho real impede `missao_etapas.intencao` de ficar nula na missão parada (C5).
6. `missoes.texto_sha256` é o sha256 do texto da mensagem. Se não for, toda adoção é recusada.
7. As suítes da missão (MI-01 a 07) com o pacote ligado, e a conversa real 581/584/586.

## Convivência
- **D2 instalado:** o `conferir.sql` do D2 desconta 2 (de 15 para 13; com o MATERIAL/1, de 13 para 11), por causa de `_ret_veto` e `joana_encaminhar`; é esperado. A volta do D2 para, sem mudar nada, enquanto este pacote estiver instalado: tire este antes.
- **MATERIAL/1:** os dois instalam em qualquer ordem.
- Outro pacote que regrave `_ret_veto`, `_missao_etapa`, `joana_encaminhar` ou `joana_missao` depois deste faz a volta parar.
- MATERIAL/1, registros-reais e a frase "Hoje só o D1 executa" não foram tocados. Só tarefa do D1 pode ser aproveitada.

## Limites
- "Cancele a missão" não é comando deste pacote: segue a leitura de antes.
- Com o pacote desligado, a guarda do C3 vale só para missão com veto dirigido já gravado; o "pare" comum volta à regra de antes.
- O aviso do ciclo sobre missão vetada ainda sugere "prossiga…"; quem tentar recebe a recusa com o motivo certo.
- A comparação do parecer usa o commit da entrega mais recente da tarefa.

## Ordem proposta (só com parecer do D3 e autorização do Renato)
`conferir` → `instalar` (desligado) → função encaixada → `ligar`. Desligar na hora: `desligar.sql`; os vetos gravados continuam valendo. 

**Volta:** função anterior, depois `volta.sql`, que devolve as funções idênticas (IM-21) e para sozinha se houver missão ativa que dependa do pacote. Vetos, adoções, vínculos e eventos de conversa já gravados são trilha e ficam; com eles, as tabelas e as colunas `referencia` e `intencao_historica`.
