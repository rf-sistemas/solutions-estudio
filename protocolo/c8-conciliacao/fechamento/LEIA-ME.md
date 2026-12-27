# C-8 focal — refletir no Maestro a conclusão e o parecer comprovados, uma tarefa por vez

ORD-20261227-7VF4KD3V · TSK-20261223-PJCHZD · finalidade `c8-fechamento-nativa` · D1, 27/12/2026
**LABORATÓRIO.** Nada instalado, ligado, gravado no HML, publicado ou gasto. Nenhuma ordem extra.

## A divergência
O ciclo nativo termina (`encerrado / concluir / apto`), a Central fica com as duas ordens concluídas, e a tarefa segue `atribuida` no Maestro. O retorno nativo não grava estado no PTS, de propósito. Quem grava é o C-8, que está instalado e desligado. Ele só ligava para **todas** as tarefas de uma vez e não exigia parecer.

**Caso real, lido pela ponte em 27/12 (só leitura):** TSK-20261226-WW8YZH está `atribuida`, seq 4, cadeia íntegra. A nota 3 (D1) traz a ORD-20261227-W6L6CTPF, commit `f7442e409405893e7ebff8a8cb5609c968346eef`, que é a ponta do ramo no GitHub. A nota 4 (D3) traz a ORD-20261227-JAA8B46S, APROVADO para o mesmo commit.

## O delta, sobre o C-8 de `04cb4fb`
| Peça | O que muda |
|---|---|
| `c8_foco` (nova) | lê a autorização de **uma** tarefa em `c8_focal`: ordem, repositório, commit, auditoria e prazo de até 24 h. Defeito ou prazo vencido = desligado |
| `c8_parecer` (nova, só leitura) | prova o parecer independente e o retorno nativo. Serve de preflight antes de gravar qualquer chave |
| `d1_fato_estado` | um trecho: a trava da chave geral aceita também a autorização daquela tarefa |
| `c8_conciliar` | a mesma trava; repositório da autorização; recusa sem parecer provado; o evento cita o parecer |

Sem `c8_focal`, tudo se comporta como antes. `c8_estados_central` continua ausente: **o C-8 não é ligado para as outras tarefas** (F01).

**O que a tarefa passa a mostrar:** `executada`, e para aí. O evento cita ordem, commit, parecer, as duas fases com sha256 e termina em "só laboratório, não homologa". Nunca grava `em_teste`, teste, evidência, aprovação ou decisão (R03).

**Exige, além do que o C-8 já exigia:** auditoria concluída, do auditor configurado, que não executou nada na tarefa; sem auditoria mais nova; selo e cadeia de fases íntegros; parecer gravado pelo próprio auditor e pelo canal assinado; um só cabeçalho `PARECER: APROVADO`, do mesmo commit e posterior à entrega; retorno nativo `encerrado/concluir/apto`, ligado a esta entrega; e nenhum veto, desistência, dúvida, suspensão, cancelamento ou mensagem do titular por ler. O que não der para provar é recusa.

## Testes
`bash protocolo/c8-conciliacao/fechamento/testes/rodar.sh`, na raiz: Postgres 16 descartável, sem rede, cerca de 15 segundos. Saída em `evidencias/testes-pg16.txt`.

| Grupo | Resultado |
|---|---|
| Montagem, instalação inerte, recusas, volta, concorrência, conferência (I) | 15/15 |
| Testes originais do C-8 com o delta instalado (G00) | 60/60 |
| Divergência, autorização, foco, veto, autenticidade, reconciliação (L, A, F, V, T, R, G) | 60/60 |
| Contraprovas (regra estragada de propósito) | 42/42 pegas |

A suíte original do C-8, sem o delta, também foi refeita: saída idêntica à do `04cb4fb`.

**Real na bancada:** Central, PTS e motor do contrato `0011b75` com os dois corpos do HML; o C-8 de `04cb4fb`; tabelas, gatilhos e leitura de veto da nativa r9.1 (`919bde4`) e do retorno nativo (`f47eb85`), extraídos do git sem mudança.
**Fictício:** todos os dados; as colunas de `estudio_joana.pedidos/eventos`; a resposta da conferência Ed25519 (`pts_central_d4`); e a trilha do retorno, inserida pronta em vez de produzida pelo ciclo.

## Plano exato de ativação focal
Cada passo que grava depende do parecer do D3 e de autorização específica do Renato. Rodar como administrador do banco. `<PASTA>` = `protocolo/c8-conciliacao`.

1. **Arquivos.** `sha256sum -c SHA256SUMS`, nesta pasta e em `<PASTA>`.
2. **Preflight, só leitura.** `begin read only;` + `sql/conferir_fechamento.sql` + `commit;`: linhas `antes:`, `chave:` e `peça:` todas `true`. Repetir com `<PASTA>/sql/conferir_antes.sql`: linhas `base:` todas `true` (as `instalação:` dão `false`, porque o C-8 já está lá). Qualquer outra `false`: parar e trazer a coluna `lido`.
3. **Instalar desligado:** `sql/c8_fechamento.sql`. Repetir a conferência: linhas `depois:` e `chave:` em `true`.
4. **Provar o caso, ainda sem chave nenhuma:**
```sql
begin read only;
select pts_hml.c8_parecer('TSK-20261226-WW8YZH', '{"ordem":"ORD-20261227-W6L6CTPF","repo":"rf-sistemas/solutions-estudio",
  "commit":"f7442e409405893e7ebff8a8cb5609c968346eef","auditoria":"ORD-20261227-JAA8B46S"}');
commit;
```
   Esperado: `parecer` com `APROVADO`. Se vier `erro`, parar: ele diz o que falta.
5. **Autorizar só esta tarefa, por 1 hora:**
```sql
insert into pts_hml.config values ('c8_focal', jsonb_build_object('TSK-20261226-WW8YZH', jsonb_build_object(
  'ordem', 'ORD-20261227-W6L6CTPF', 'repo', 'rf-sistemas/solutions-estudio', 'commit', 'f7442e409405893e7ebff8a8cb5609c968346eef',
  'auditoria', 'ORD-20261227-JAA8B46S', 'ate', to_char((now() + interval '1 hour') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))));
```
6. **Simular:** `select pts_hml.c8_conciliar('TSK-20261226-WW8YZH');` Esperado: `simulacao: true` e dois estados em `gravaria`.
7. **Gravar,** sozinho na transação, sem `SAVEPOINT`: `select pts_hml.c8_conciliar('TSK-20261226-WW8YZH', true);` Esperado: `201`, `executada`, seq 6. Repetir responde "nada a conciliar".
8. **Conferir:** `select pts_hml.conferir_cadeia('TSK-20261226-WW8YZH');`
9. **Retirar a autorização:** `delete from pts_hml.config where chave = 'c8_focal';`

**Decisão do Renato no passo 7:** se `revisor-auto` ou o D3 estiverem automáticos e ligados, a gravação recusa. O terceiro parâmetro `true` aceita que o motor os acione. Sem ele, os itens de caixa nascem retidos e ninguém é avisado, como já era no C-8.

## Volta
`sql/c8_fechamento_volta.sql`: devolve o C-8 de `04cb4fb` letra por letra e tira a chave. Para tirar o C-8 inteiro, depois dela, `<PASTA>/sql/c8_conciliacao_volta.sql`; na ordem trocada, esse arquivo recusa. O `c8_conciliador_volta.sql` **não** tem essa proteção: também só depois desta volta. Estado já gravado fica, porque é evento da cadeia.

## Limites e pontos para o D3
1. **O HML não foi alcançado.** Pela ponte li só as duas tarefas do PTS. Não li as ordens da Central, a trilha `retornos` do caso nem o parecer no `solutions-tests`. "Encerrado/apto" e "C-8 instalado desligado" vêm do texto da ordem. O passo 4 é que os prova.
2. **O corpo do C-8 no HML pode estar sem comentários,** como já aconteceu com `motor_ciclo`. Nesse caso os pinos recusam. O caminho é trazer o md5 lido e refazer os pinos, nunca contornar.
3. Se o retorno nativo do HML for mais novo que o `f47eb85`, valem os nomes `retornos`, `retorno_ordens`, `_ret_veto` e `_enc_nao_lida`, com as colunas usadas aqui. Se mudaram, a prova dá erro e nada é gravado.
4. `c8_focal` é escrita por quem administra o banco e não tem trilha própria, como `c8_repos_autorizados`. A prova que fica é o texto do evento.
5. Se o titular escrever entre a prova e a gravação, a mensagem só segura se a transação dela já tiver confirmado.
6. Só serve a tarefas do ciclo nativo com `APROVADO`. As demais seguem na regra de antes, desligada.
7. Quem escreveu a função escreveu os testes. A auditoria é do D3.

`sql/c8_fechamento.sql`, a volta e a conferência são gerados por `sql/montar.py` a partir do `c8_conciliacao.sql` auditado; a parte nova está em `sql/focal.parte.sql`.
