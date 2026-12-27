# Reserva de recursos: D1 e D2 em paralelo sem um sobrescrever o outro

ORD-20261227-QSRUX0G1 · TSK-20261227-45W279 · missão MIS-20261227-79BBB0, etapa 2 de 4. **Laboratório: nada mesclado, publicado ou ligado.** Nasce desligada (`recursos-modo.json`); desligada, a ponte se comporta como hoje.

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
Na conclusão ou no impedimento gravados (201), no fim da validade assinada da ordem, ou quando a Central mostra que a ordem dona já encerrou. Se a Central não responder, a reserva fica. Uma sessão antiga que volta depois disso não consegue concluir.

## O que a conclusão confere (ordem `executar`)
Reserva desta ordem e desta sessão; linha `ENTREGA:` no fim; ramo `entrega/<ordem>`; commit igual à ponta do ramo no GitHub; todo arquivo mudado ou apagado dentro da reserva. No modo `exigir`, falhou = nada chega à Central. Objeto do banco citado no SQL e não reservado gera só aviso (`banco_sem_reserva`).

## Por que dois não levam o mesmo recurso
1. Só a ponte grava as reservas, e o workflow roda uma execução por vez.
2. A reserva sobe no mesmo commit da resposta: não existe "sim" sem reserva gravada.
3. Se duas execuções rodarem juntas mesmo assim, a conferência antes do push barra a segunda. O pedido dela é refeito na execução seguinte e recebe 409.

## Ligar (Renato, depois do parecer do D3)
1. Mesclar este ramo, ainda desligado.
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
- **Reserva alterada à mão no ramo `ponte-agentes`** faz a ponte recusar reservas novas até ser retirada. Apagar uma à mão só impede a conclusão da dona.
- **Execuções simultâneas (item 3 acima):** a que perde refaz todos os pedidos dela, não só a reserva; uma fase já gravada volta como recusada. É como a ponte já age quando um push falha.
- `dev1-rotina.md` não foi alterado: é a instrução em uso, e a mudança dela faz parte da ativação.

## Testes
| O quê | Comando | Resultado |
|---|---|---|
| Reserva (20), com git real e o passo de push tirado do próprio workflow | `node --test ponte/v2/recursos.test.mjs` | 20 de 20 |
| Defeitos plantados | `node ponte/v2/recursos.mutacoes.mjs` | 17 de 17 pegos |
| Ponte atual | `node --test ponte/v2/inicio.test.mjs ponte/v2/sessao.test.mjs` | 30 de 30 |
| Junto com o pacote do D2 (`87ce8d0`) | mescla de teste, descartada | sem conflito; 20 de 20 e 30 de 30 |

Concorrência: RP-12 (corrida pelo mesmo arquivo, 5 vezes, em dois clones), RP-13 (recursos diferentes, as duas sobem) e RP-14 (dez pedidos na mesma execução). A Central é simulada; **não houve prova na ponte real**. Saídas em `evidencias-recursos/`.
