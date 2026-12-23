# PIL-01 — `pts_hml.resumo_noite` (piloto A)

Ordem ORD-20261223-SBT1XA84 · tarefa TSK-20261222-00PAB8 · **proposta, não aplicada em banco nenhum**.

Resumo, só de leitura, do que aconteceu na Central e no PTS durante a noite.

```sql
select pts_hml.resumo_noite();                                                -- última noite que já começou, 18:00 às 06:00 (Bahia)
select pts_hml.resumo_noite('2026-12-22 18:00-03', '2026-12-23 06:00-03');    -- período escolhido, até 7 dias
```

## O que devolve (jsonb `PTS-RESUMO-NOITE/1`)

| Campo | Conteúdo |
|---|---|
| `periodo` | início, fim, corte (fim ou agora) e se a noite ainda está em andamento |
| `atividade_no_periodo` | fatos gravados no período: emitidas, recebidas, concluídas, impedidas, canceladas, retomadas |
| `situacao_no_corte` | estado das ordens abertas no corte: pendente, acionada, recebida, em execução, impedida; válidas e vencidas separadas |
| `ordens_de_controle` | reabrir/cancelar, à parte (o registro as grava como "concluida", mas não são trabalho concluído) |
| `eventos_pts` | eventos por tarefa: faixa de seq, quantidade por tipo e sha256 do último |
| `divergencias` | ordens em que o estado gravado não bate com as fases |

Cada fato traz a ordem, o `fase_id` e o `fase_hash`, para conferir na linha original. O texto da ordem não sai; do detalhe da fase saem até 200 caracteres.
Uma ordem pode estar em mais de um grupo de fatos (recebida e concluída na mesma noite), mas só em um estado no corte. Por isso os grupos não se somam.

## Decisões tomadas aqui, para conferir

1. **"Noite" = 18:00 às 06:00 de Bahia.** A ordem não define o horário; ele pode ser passado na chamada.
2. **Ninguém recebe permissão para executar**, nem a `service_role`. Ligar a função à pts-hml ou ao MCP exige uma concessão, que é decisão do Renato.
3. **O contrato testado é o commit `0011b750426117e8fdf6094fd6c98f7a53f64ac9`** (cadeia até a v5.10 + JANELA/2), que a ORD-20261219-9CZ5E1FS registra como base do HML. O HML não foi consultado. Antes de aplicar, conferir que `ordens`, `ordem_atividade` e `eventos` seguem com as mesmas colunas e que `pts_hml._fase` usa a mesma tabela de estados.
4. O roteiro PILOTO-1 do `solutions-tests` não foi lido (fora do ambiente da rotina, e a ordem manda não depender dele).

## Testes

`bash protocolo/pil01-resumo-noite/testes/rodar.sh`, na raiz do repositório: monta um Postgres 16 descartável, sem rede, com dados fictícios. Leva segundos.
Resultado em `evidencias/testes-pg16.txt`: 29 testes SQL, 2 comparações do banco inteiro (chamar não muda nada; a volta restaura) e 10 contraprovas, todas pegas.
Os testes foram escritos por quem escreveu a função. Não houve revisão independente; a auditoria é do D3.

## Aplicar e voltar (só o Renato, depois da auditoria)

1. Conferir `sha256sum -c SHA256SUMS` nesta pasta.
2. Aplicar `resumo_noite.sql`. Só cria a função; pode ser repetido.
3. Conferir: `select pts_hml.resumo_noite()->'periodo'`.
4. Volta: `resumo_noite_volta.sql`. Remove a função; não há dado a restaurar.
5. No código, a volta é não mesclar o ramo ou reverter o commit: ele só acrescenta esta pasta.
