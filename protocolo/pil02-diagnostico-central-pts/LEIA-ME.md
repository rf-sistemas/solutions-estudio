# PIL-02 — `pts_hml.diagnostico_central_pts`: divergências Central × PTS

Ordem ORD-20261223-Y24Z30CX · tarefa TSK-20261223-PJCHZD · **proposta, não aplicada em banco nenhum**.

Lista, só lendo, as ordens em que a Central diz uma coisa e o PTS diz outra, e separa o que ainda é trabalho do que é só registro.

```sql
select pts_hml.diagnostico_central_pts();                                    -- ordens com atividade nos últimos 30 dias
select pts_hml.diagnostico_central_pts('2026-12-01 00:00-03');               -- desde uma data
select pts_hml.diagnostico_central_pts(null, 'TSK-20261222-00PAB8');         -- uma tarefa
```

## Já existia?
Não. Em 23/12, a busca em todos os ramos deste repositório achou só partes do assunto:

| O que existe | O que cobre | O que falta |
|---|---|---|
| `resumo_noite` (41b6d6c) | ordem × as próprias fases, dentro da Central | não olha o estado da tarefa no PTS |
| Despertar v0.3 (e085645), campo `divergencia` | um evento por vez: ordem concluída com tarefa `criada` ou `atribuida` | não lista, não classifica, não vê impedimento nem PTS adiante |
| C-8 (b299beb), `d1_fato_estado` | diz se um estado pode ser gravado | é regra de gravação, não diagnóstico |

O `solutions-tests` não foi consultado: está fora do ambiente da rotina.

## O que devolve (jsonb `PTS-DIAG-CENTRAL/1`)
Totais (`ordens_lidas`, `ordens_coerentes`, `ordens_divergentes`, `por_natureza`, `por_codigo`) e `itens`.
Cada item traz ordem, tarefa, estado nos dois lados, `seq` da tarefa, do último estado e da última citação da ordem, `fase_id`, `fase_hash`, e ramo e commit da ENTREGA.

| Código | Situação | Natureza |
|---|---|---|
| `devolvida_sem_ordem_nova` | a tarefa voltou depois da conclusão e não há ordem nova valendo | trabalho_real |
| `impedimento_sem_nota` | ordem impedida e o PTS não a cita desde o impedimento | trabalho_real |
| `conclusao_sem_transicao` | concluída com ENTREGA válida, tarefa em `criada`, `atribuida` ou `em_execucao` | pendencia_administrativa |
| `conclusao_sem_nota` | concluída e o PTS não a cita desde a conclusão | pendencia_administrativa |
| `tarefa_encerrada_com_ordem_aberta` | tarefa publicada, rejeitada ou cancelada, ordem aberta | pendencia_administrativa |
| `conclusao_sem_evidencia` | ordem `executar` concluída sem uma única linha ENTREGA válida | a_verificar |
| `entregas_diferentes` | a mesma ordem concluída com commits diferentes | a_verificar |
| `impedida_com_pts_adiante` | ordem impedida, tarefa executada depois que a ordem nasceu | a_verificar |
| `pts_adiante_da_central` | ordem aberta, tarefa executada depois que a ordem nasceu | a_verificar |
| `ordem_sem_tarefa` | ordem concluída ou impedida sem tarefa | a_verificar |

Uma ordem pode ter mais de um código, mas nunca o mesmo código duas vezes. Fase repetida aparece em `central.registros`.

## Decisões tomadas aqui, para conferir
1. **`a_verificar` é uma terceira natureza.** Sem ENTREGA, os registros não dizem se houve trabalho; chamar de administrativo esconderia trabalho não feito.
2. **Impedimento com nota no PTS é coerente:** o PTS não tem estado "impedida". O impedimento em si continua aparecendo no `resumo_noite`.
3. **Ordem `executar` mais nova, e ainda valendo, explica o estado da tarefa.** A conclusão anterior sai da lista e entra em `cobertas_por_ordem_mais_nova`. Ordem nova vencida, cancelada ou recusada não cobre nada.
4. **"Citar" é o código da ordem aparecer num evento gravado depois da fase.** Nota escrita antes da conclusão não conta; `seq_ultima_citacao` mostra onde ela está.
5. **Ordens concluídas antes de 21/12/2026** são anteriores à regra ENTREGA e devem aparecer como `conclusao_sem_evidencia`.
6. O commit é o que a ordem declarou. A função não consulta o GitHub.

## Testes
`bash protocolo/pil02-diagnostico-central-pts/testes/rodar.sh`, na raiz do repositório: Postgres 16 descartável, sem rede, dados fictícios, cerca de 5 segundos.
Resultado em `evidencias/testes-pg16.txt`: 30 testes SQL, 2 comparações do banco inteiro (chamar não muda nada; a volta restaura), 4 comparações com `resumo_noite` e v0.3 e 16 contraprovas, todas pegas.

- Contrato: commit `0011b75`, o que a ORD-20261219-9CZ5E1FS registra como base do HML. **O HML não foi consultado**, então não há aqui números reais.
- Quem escreveu a função escreveu os testes. A auditoria independente é do D3.

**Achado para o D3 (K04):** a v0.3 marca `divergencia` em ordem `informar` concluída com a tarefa em `atribuida`. Ordem `informar` não entrega código nem move estado, então é alarme falso. Nada foi alterado na v0.3.

## Aplicar e voltar (só o Renato, depois da auditoria)
1. `sha256sum -c SHA256SUMS`, nesta pasta.
2. Aplicar `diagnostico_central_pts.sql`. Só cria a função; pode ser repetido. Ninguém recebe permissão para executar, nem a `service_role`.
3. Conferir: `select pts_hml.diagnostico_central_pts()->'por_natureza'`.
4. **Volta:** aplicar `diagnostico_central_pts_volta.sql`. Remove a função; não há dado a restaurar.
5. No código, a volta é não mesclar o ramo ou reverter o commit: ele só acrescenta esta pasta.

O checklist da v0.3 está em `CHECKLIST-V03.md`.
