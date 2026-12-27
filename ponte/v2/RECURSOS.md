# Reserva de recursos: D1 e D2 em paralelo sem um sobrescrever o outro

ORD-20261227-QSRUX0G1 · TSK-20261227-45W279 · missão MIS-20261227-79BBB0, etapa 2 de 4. Corrigida em ORD-20261227-M5RTNH1X, ORD-20261227-5G49B4LQ e ORD-20261227-NJ695L52 (pareceres do D3 em ORD-20261227-CV05MPW2 e ORD-20261227-PH703TNK; ver o fim). **Laboratório: nada mesclado, publicado ou ligado.** Nasce desligada (`recursos-modo.json`); desligada, a ponte se comporta como hoje.

## O que muda
Antes de escrever, a ordem em execução declara tudo o que vai mudar. A ponte dá a reserva inteira ou recusa dizendo quem está usando. Na conclusão, a ponte confere no GitHub se o ramo só mudou o que foi reservado.

| Situação | Resultado |
|---|---|
| Recursos diferentes | os dois trabalham ao mesmo tempo |
| Mesmo arquivo, pasta que contém o outro, mesmo objeto do banco ou mesmo artefato | o segundo recebe 409 e nada é reservado para ele |
| Mesma finalidade na mesma tarefa | 409: é trabalho repetido |
| Finalidades diferentes na mesma tarefa | a reserva permite; a trava por tarefa do D6, se instalada, continua proibindo |

A finalidade é a do texto **assinado** da ordem (`[finalidade: …]`), com a mesma regra da Central (`d4_finalidade`). O agente não a escolhe.

## Pedido
`{"acao":"reservar","codigo":"<ordem>","recursos":["arquivo:a/b.mjs","pasta:c/","banco:pts_hml.funcao","artefato:nome"]}`
- 201 reservou; 200 já estava igual; 409 não reservou (`conflitos` traz ordem, agente e recurso).
- Para mudar a lista, mande de novo a lista **inteira**. Recusado, o que já era seu continua seu.
- Ninguém espera segurando recurso, então dois agentes não travam um ao outro.

## Quando a reserva sai
Na conclusão ou no impedimento gravados (201), no fim da validade assinada da ordem, ou quando a Central mostra que a ordem dona já encerrou. Se a Central não responder, ou se o agente dono estiver desligado na ponte, a reserva fica até vencer e segura só o que declarou. Uma sessão antiga que volta depois disso não consegue concluir.

## O que a conclusão confere (ordem `executar`)
Reserva desta ordem e desta sessão, sem se cruzar com a de outra ordem viva; linha `ENTREGA:` no fim; ramo `entrega/<ordem>`; commit igual à ponta do ramo no GitHub; todo arquivo mudado ou apagado dentro da reserva. No modo `exigir`, falhou = nada chega à Central. Objeto do banco citado no SQL e não reservado gera só aviso (`banco_sem_reserva`).

## Por que dois não levam o mesmo recurso
1. Só a ponte grava as reservas, e o workflow roda uma execução por vez.
2. A reserva sobe no mesmo commit da resposta: não existe "sim" sem reserva gravada.
3. Se duas execuções rodarem juntas mesmo assim, a conferência antes do push barra a segunda. O pedido dela é refeito na execução seguinte e recebe 409.

## Ligar (Renato, depois do parecer do D3)
1. Mesclar este ramo, ainda desligado, e criar no ambiente `ponte` do GitHub o segredo **`PONTE_RESERVAS_HMAC`** (aleatório, 32 letras ou mais; só a ponte o usa). Sem ele, `avisar` e `exigir` não reservam, e `exigir` barra a conclusão dizendo o que falta. Desligada, a ponte não precisa dele.
2. Acrescentar às duas rotinas (`dev1-rotina.md` e `d2-rotina.md`), nas regras da ordem `executar`:
   > Antes de escrever, peça `reservar` com todos os arquivos, pastas, objetos do banco e artefatos que vai mudar. 201 ou 200: trabalhe só neles. 409: escolha outro caminho sem esses recursos; se não der, `impedimento` com a ordem e o recurso em conflito. Precisou de mais um? Peça de novo com a lista inteira antes de mexer.
3. `recursos-modo.json` em `avisar` por alguns dias: reserva de verdade, mas a conclusão só leva aviso.
4. `exigir`. **Voltar:** `desligado`; as reservas guardadas deixam de ter efeito.

O teste RC-06 prende o modo em `desligado`; ao ligar, ajuste-o no mesmo commit.

## Limites
- **Ordem concluída e ainda não mesclada não segura arquivo.** Para isso existe a guarda `paralelo.mjs` do pacote do D2, que compara ramos abertos. As duas se completam.
- **A reserva cobre quem usa a ponte.** Sessão assistida que grava direto no GitHub ou no banco não passa por ela.
- **Banco e artefato:** a exclusão vale para o que foi declarado. A ponte não vê SQL montado dentro de `execute` nem arquivo publicado por fora.
- **Outro repositório:** em `exigir`, conclusão de entrega em `ia-propria-solutions` é barrada, porque a ponte só confere `solutions-estudio`. Resolver antes de passar o D2 a `exigir`, se ele for usar os dois.
- **Reserva alterada à mão no ramo `ponte-agentes`**, ou selada com outra chave, vale como apagada: não segura nada, a dona não conclui com ela e a próxima reserva a retira (`ilegiveis_retiradas`). Trocar `PONTE_RESERVAS_HMAC` tem esse efeito em todas: cada ordem em curso pede `reservar` de novo.
- **`ponte` ou `ponte/reservas` que não seja pasta de verdade** (link simbólico ou arquivo no lugar): a ponte não lê, grava nem apaga reserva. `reservar` dá erro, a conclusão é barrada em `exigir` e leva aviso em `avisar`; os outros pedidos seguem. O link fica no ramo até alguém retirá-lo à mão.
- **Subpasta dentro de `ponte/reservas`:** a ponte nunca cria nem apaga uma. Ela fica e aparece em `pastas_mantidas`. Se tiver o nome da reserva da própria ordem, essa ordem recebe 409 até a pasta ser retirada do ramo.
- **Reserva antiga recolocada no ramo:** enquanto a ordem dela estiver viva, nenhuma das duas ordens conclui (`conflitos` mostra a outra). Resolve ao retirar o arquivo, ao encerrar uma das ordens ou quando ela vencer.
- **Chave de agente trocada com ordem aberta:** a reserva continua valendo, mas a ponte já não reconhece a sessão dona da ordem (regra anterior do livro). Essa ordem termina em `impedimento`, que solta a reserva.
- **Ordem aberta pelo pedido `fase`:** a sessão só é anotada com a reserva em `avisar` ou `exigir` e com a sessão real no pedido. Aberta com ela desligada, não reserva depois.
- **Abrir por `fase` com a Central muda:** se a ordem está anotada para outra sessão e a lista de ordens não vem, a fase não é gravada, também em `avisar`. O agente manda a mesma fase de novo.
- **Execuções simultâneas (item 3 acima):** a que perde refaz todos os pedidos dela, não só a reserva; uma fase já gravada volta como recusada. É como a ponte já age quando um push falha.
- `dev1-rotina.md` não foi alterado: é a instrução em uso, e a mudança dela faz parte da ativação.

## Correções do parecer do D3 (ORD-20261227-CV05MPW2)
| Achado | Correção | Teste |
|---|---|---|
| C1 · agente desligado travava todas as reservas, sem prazo | selo com a chave da ponte, não a do agente; reserva ilegível deixa de parar as outras | RP-10, RP-15, RP-16, RP-19 |
| C2 · reserva antiga recolocada voltava a valer | a conclusão é recusada se a reserva se cruza com outra viva | RP-17 |
| C3 · ordem aberta por `fase` não reservava nem concluía | `fase` também anota a sessão dona, sem tomar ordem de outra sessão | RP-18 |

O RP-10 mudou de sentido de propósito: antes, uma reserva mexida à mão parava todas as reservas novas.

## Correção do C4 (parecer do D3 em ORD-20261227-PH703TNK)
A limpeza das reservas ilegíveis seguia link simbólico e apagava arquivos fora da pasta de reservas.

| O que mudou | Teste |
|---|---|
| `ponte` e `ponte/reservas` são conferidas sem seguir link antes de qualquer leitura, gravação ou limpeza; se uma não for pasta de verdade, recusa | RP-20, RP-21 |
| A limpeza tira só o arquivo ou o próprio link, um por um; nada é apagado de forma recursiva | RP-22 |
| O RP-14 também cobre a execução que gravou reserva própria com um choque antigo alheio no ramo | RP-14 |
| Link no ramo não para a ponte nem transforma em erro uma conclusão que a Central já gravou | RP-23 |

## Correção do C5 (ORD-20261227-NJ695L52)
Uma ordem impedida e retomada, aberta pelo pedido `fase` por uma sessão nova, seguia anotada para a sessão antiga. Em `exigir`, a sessão nova recebia 409 ao reservar e ao concluir. Pelo pedido `fases` isso não acontecia.

| O que mudou | Teste |
|---|---|
| Se a Central mostra a ordem `pendente` ou `acionada` antes da fase, começou um ciclo novo: a sessão que a abre por `fase` vira a dona, reserva e conclui. A antiga recebe 409 | RP-24 |
| Em `recebida` ou `em_execucao`, ninguém toma a ordem de outra sessão, como antes | RP-18, RP-25 |
| Reserva deixada pela sessão antiga não serve à nova: ela pede `reservar` de novo e a reserva passa a ser dela | RP-26 |
| Se a resposta da fase se perde, a sessão nova já fica anotada e pode continuar; recusa certa não troca a dona | RP-27 |
| Desligada, a ponte não faz a consulta a mais nem anota dona pelo pedido `fase` | RP-28 |

O caminho `fase` foi mantido: `dev1-rotina.md` ainda o usa quando o `iniciar` falha. A consulta a mais só acontece quando a ordem está anotada para outra sessão.

## Testes
| O quê | Comando | Resultado |
|---|---|---|
| Reserva (34), com git real e o passo de push tirado do próprio workflow | `node --test ponte/v2/recursos.test.mjs` | 34 de 34 |
| Defeitos plantados | `node ponte/v2/recursos.mutacoes.mjs` | 40 de 40 pegos |
| Testes do C4 contra o código anterior (`1d2b381`) | `recursos.mjs` antigo com os testes novos | RP-20 a RP-23 falham |
| Testes do C5 contra o código anterior (`dbbcfda`) | código antigo com os testes novos | RP-24 a RP-27 falham; RP-28 passa, porque desligada nada mudou |
| Ponte atual | `node --test ponte/v2/inicio.test.mjs ponte/v2/sessao.test.mjs` | 30 de 30 |
| Junto com o pacote do D2 (`87ce8d0`), na entrega anterior; não refeito nesta | mescla de teste, descartada | sem conflito; 25 de 25 e 30 de 30 |

Concorrência: RP-12 (corrida pelo mesmo arquivo, 5 vezes, em dois clones), RP-13 (recursos diferentes, as duas sobem) e RP-14 (dez pedidos na mesma execução). A Central é simulada; **não houve prova na ponte real**. O ramo sai do `main` atual (`19a62e4`), com as três entregas anteriores reaplicadas sem conflito. Saídas em `evidencias-recursos/`.
