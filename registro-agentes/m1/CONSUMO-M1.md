# M1: estimativa de consumo mensal no GitHub Actions (DEV102 etapa 2, entrega 3, item 4)

**Situação: ESTIMATIVA.** A M1 continua inerte, fora de `.github/`. Nada foi ativado e nenhuma variável foi criada.

## Premissas
- Agenda: `cron 17 9,21 * * *`, ou seja, 2 rodadas por dia (06h17 e 18h17, horário da Bahia). Em um mês de 31 dias, são 62 rodadas.
- Runner: `ubuntu-latest` (Linux 2 núcleos, padrão).
- Duração: a rodada local leva 0,06 s. No Actions, o tempo é dominado pela preparação: checkout com histórico (`fetch-depth: 0`), fetch do ramo do D1, `setup-node` e upload do artefato. A estimativa é de 20 a 40 s por rodada. A cobrança arredonda **cada job para cima, ao minuto**, então cada rodada conta 1 minuto. `timeout-minutes: 5` limita o pior caso.
- Artefato: o relatório tem cerca de 5,5 KB (8 KB com folga), com retenção de 30 dias. No máximo há 60 relatórios guardados, cerca de 0,5 MB.
- O cálculo está em `m1/consumo.mjs` (função `estimar`), com testes E3-12.

## Resultado
| Cenário | Rodadas/mês | Minutos | Valor bruto | Custo efetivo |
|---|---|---|---|---|
| **Como preparado: `solutions-estudio` público** | 62 | 62 | US$ 0,37 | **US$ 0,00**: runner padrão em repositório público é gratuito e não consome a franquia |
| Se o repositório ficar privado (plano Free da organização, franquia de US$ 12) | 62 | 62 | US$ 0,37 | US$ 0,00 (3,1% da franquia) |
| Privado, pior caso: 3 min por rodada + 20 rodadas manuais | 82 | 246 | US$ 1,48 | US$ 0,00 (12% da franquia) |
| Privado, de hora em hora (24 por dia) | 744 | 744 | US$ 4,46 | US$ 0,00 (37% da franquia) |
| Armazenamento do artefato | — | — | cerca de 0,5 MB | US$ 0,00 (500 MB incluídos no Free; 2 GB no Team) |

Tabela usada: US$ 0,006 por minuto no Linux 2 núcleos. A franquia mensal é de US$ 12 (Free/Free para organizações), US$ 18 (Pro/Team) e US$ 300 (Enterprise). O armazenamento excedente custa US$ 0,25 por GB por mês.

**Conclusão:** custo zero como está preparado. Mesmo que o repositório vire privado, a M1 usa uma fração pequena da franquia. A franquia é **compartilhada** com os outros workflows da organização, então quem decide deve olhar o consumo total no painel de cobrança.

## Cuidados antes de ativar
- O GitHub só roda `schedule` a partir do **ramo padrão**. O workflow precisa estar em `.github/workflows/` da `main`, por PR mesclado pelo Renato, e a variável `REGISTRO_M1_ATIVO=1` precisa existir. Sem a variável, o job fica `skipped`, sem minutos.
- Em repositório público, o GitHub desativa workflows agendados depois de 60 dias sem atividade no repositório. Se isso acontecer, a M1 para em silêncio. A conferência é o próprio relatório: ausência de artefato novo em 24 h = M1 parada.
- A M1 no Actions não lê o HML: não há credencial e não haverá. As linhas do HML saem como `indisponivel`. A leitura do HML continua manual, por quem tem o conector, e entra na M1 pelo `--hml`.
- Reversão: apagar a variável `REGISTRO_M1_ATIVO` (efeito imediato) ou remover o arquivo do `.github/workflows/` por PR.

## Fontes
- [How use of GitHub Actions is measured](https://docs.github.com/en/billing/concepts/product-billing/github-actions): runner padrão gratuito em repositório público, franquias por plano, armazenamento. Lido em 20/12/2026.
- [Actions runner pricing](https://docs.github.com/en/billing/reference/actions-runner-pricing): Linux 2 núcleos a US$ 0,006 por minuto.
- O arredondamento por job e a desativação depois de 60 dias são regras históricas do GitHub Actions. A página de cobrança atual não detalha o arredondamento: conferir no painel na primeira semana de uso.
