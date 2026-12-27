# C-8 revisor — a entrega aprovada pela auditoria nativa não aciona o revisor legado

ORD-20261227-WRCSGYQ8 · TSK-20261223-PJCHZD · finalidade `c8-evitar-revisor-legado` · D1, 27/12/2026
**LABORATÓRIO.** Nada instalado, ligado ou gravado no HML. Base: C-8 focal de `8f54d986` (`c8_conciliar` md5 `283041e7607d06bba0bec666877457c7`, igual ao da ordem).

## O defeito, reproduzido (teste B01)
1. Com `revisor-auto` ligado, `c8_conciliar` recusa com 422.
2. Se ele é ligado depois da gravação, o `vigia_sem_resposta` vê o item retido como "aceito e sem resposta" e o reabre, até 2 vezes. O motor aciona o revisor em cada uma, e **também o D3**, porque item novo de auditoria gera aviso ao auditor.
3. O `motor_ciclo` abre a decisão "agente parado" e marca o revisor como `parado`.

## O delta
| Peça | O que muda |
|---|---|
| `c8_dispensa(tarefa)` (nova, só leitura) | responde se a entrega em `executada` já foi aprovada pela auditoria nativa |
| `c8_conciliar` | com prova focal, grava mesmo com o revisor ligado; a etiqueta do item retido cita o parecer; se a dispensa não se confirmar, dá erro e nada fica gravado |
| `motor_ciclo` | uma condição: não abre "agente parado" para tarefa dispensada |
| `vigia_sem_resposta` | uma linha: não reabre item de tarefa dispensada |

O revisor continua ligado para todas as outras tarefas. Nenhum estado, teste, evidência ou decisão é criado para calar a cobrança.

**A dispensa exige tudo isto, conferido a cada consulta:** tarefa em `executada`; o item mais novo do revisor é o que `c8_conciliar` reteve citando o parecer (item recebido é imutável); o evento da cadeia cita as mesmas duas fases; as duas são as últimas conclusões, com hash conferido e `APROVADO`; e não há ordem de execução ou auditoria mais nova. Qualquer falta, dúvida ou erro devolve a cobrança de antes.

Ela não depende de `c8_focal`, que vence em até 24 h. Se dependesse, o vigia reabriria o item quando a autorização saísse.

## Testes
`bash protocolo/c8-conciliacao/revisor/testes/rodar.sh`, na raiz: Postgres 16 descartável, sem rede, cerca de 15 segundos. Saída em `evidencias/testes-pg16.txt`.

| Pedido da ordem | Testes |
|---|---|
| Caso positivo, com revisor e auditor ligados | B02, P01 a P07 |
| Prova ausente, inválida ou veto | N01 a N07, Q01 a Q07, Q11 |
| Tarefa comum: resultado igual linha a linha, sem e com o delta | C01, C02 |
| Ciclos de motor e vigia com prazo vencido | B01, B02, P02, P05, P06 |
| Concorrência | R01, R02 |
| Idempotência | P04, R01 |
| Instalação e volta | I01 a I14 |
| Falsificação e defeito interno | X01 a X05 |
| Regra estragada de propósito | 17/17 pegas |

Regressão com o delta: 60/60 dos testes originais do C-8 e 59/60 do C-8 focal. O que muda é o T12, que exigia recusar com o revisor ligado: é o comportamento que a ordem mandou trocar. As duas suítes anteriores, sem o delta, deram saída idêntica à registrada.

**Real na bancada:** Central, registro, motor e vigia do contrato `0011b75`, com o motor também no corpo sem comentários do HML. **Fictício:** os dados, a resposta HTTP dos agentes, a conferência Ed25519 e a trilha do retorno nativo.

## Instalar (só com parecer do D3 e autorização específica do Renato)
`<P>` = `protocolo/c8-conciliacao/revisor`. Usar o mesmo usuário, dono das funções, em todos os passos.
1. `sha256sum -c SHA256SUMS`, nesta pasta.
2. `begin read only;` + `<P>/sql/conferir_revisor.sql` + `commit;`: linhas `antes:` e `chave:` todas `true`. Qualquer `false`: parar e trazer a coluna `lido`.
3. `<P>/sql/c8_revisor.sql`. É uma transação só: instala tudo ou nada, e nasce sem efeito.
4. Repetir a conferência: linhas `depois:` e `chave:` todas `true`.

A gravação da tarefa real é outra autorização e segue os passos 4 a 9 de `../fechamento/LEIA-ME.md`. **O terceiro parâmetro deve ficar de fora:** `true` abre os itens e aciona o revisor.

Conferir depois, passados 20 minutos: nenhuma linha nova da tarefa em `pts_hml.acionamentos`, nenhum item com `reenvio_de` em `pts_hml.caixa` e nenhuma decisão `agente_parado`.

## Volta
`<P>/sql/c8_revisor_volta.sql`, **antes** de `c8_fechamento_volta.sql` (na ordem trocada, as voltas anteriores recusam). Devolve os três corpos letra por letra e tira `c8_dispensa`.

Se houver tarefa dispensada, a volta recusa e diz quais, porque o vigia acionaria o revisor em até 5 minutos. Para voltar assim mesmo: `set c8.aceita_acordar = 'sim';` na mesma sessão. Estado gravado fica, porque é evento da cadeia.

## Hashes (sha256)
- `c8_revisor.sql`: `5a25aa47ee19e5717fec8dbcd025fb43f586f754c300ad4df94bd17b85db1c7e`
- `c8_revisor_volta.sql`: `d96fb4c590b078d0c21085347dd0bfc4993d82856c3e0b6cde7f2be157d42df2`
- `conferir_revisor.sql`: `4173e115ac31ddf71a145057d9c66478a074b5208fc806bf0c80b91ca4151aee`

## Limites e pontos para o D3
1. **O HML não foi lido.** O corpo e o dono de `vigia_sem_resposta` lá são suposição: só a conferência do passo 2 os prova. Se diferirem, a instalação recusa.
2. Depois de instalado, `../sql/conferir_antes.sql` e `../fechamento/sql/conferir_fechamento.sql` acusam `motor_ciclo` e `c8_conciliar` como diferentes. É esperado.
3. **Não corrigido, fora do pedido:** tarefa gravada só pela chave geral do C-8 (`c8_estados_central`), sem parecer, continua sendo reaberta pelo vigia. A chave está desligada.
4. Auditoria ou execução nova na mesma tarefa derruba a dispensa já na emissão, e a cobrança antiga volta durante a nova rodada. Escolhi o lado seguro; se incomodar, é decisão da Joana.
5. Veto do titular depois da gravação não derruba a dispensa: acordar o revisor não atenderia ao veto. Antes da gravação, ele continua impedindo.
6. Uma decisão "agente parado" aberta antes da gravação continua aberta. Liberá-la reentrega o item ao revisor, por ato humano.
7. Quem escreveu o delta escreveu os testes. A auditoria é do D3.

`sql/*.sql` são gerados por `sql/montar.py`; a função nova está em `sql/dispensa.parte.sql`.
