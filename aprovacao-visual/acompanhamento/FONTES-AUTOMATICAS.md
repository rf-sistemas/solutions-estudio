# O que dá para saber automaticamente — levantamento de 21/12/2026 (D6)

Leitura feita só com SELECT (estrutura e contagens) no banco do projeto, nos ramos do D1/D7 e na API pública do GitHub.
Nada foi gravado. Datas no horário UTC do banco.

## Resumo

| Item pedido pela Joana | Automático hoje? | De onde | Observação |
|---|---|---|---|
| 1. Atividade atual | **Sim, para D1, D2 e D3** (ordens da Central) | `pts_hml.ordens` + `ordem_atividade` (fases `recebida`, `sessao_iniciada`, `execucao` escritas pelo próprio agente) | D4–D8 não têm canal nem ordens na Central: **só com sessão manual** |
| 2. Início e última atualização | Sim (mesmas fases); última atualização também pelos envios aos ramos | `ordem_atividade.em`; GitHub `/repos/…/activity` | Batimento (`agentes.ultimo_batimento`) **não conta**: o do D2 coincide com o do `ia-propria` (rotina automática) |
| 3. Tempo em execução | Sim, quando há atividade aberta | primeira fase de trabalho do agente na sequência atual | |
| 4. Última entrega | Sim: conclusão escrita pelo agente (linha `ENTREGA: repo= ramo= commit=` quando houver) | `ordem_atividade` fase `conclusao` | Para D4–D8, só o envio ao ramo (mostrado como "envio", não como conclusão) ou a conclusão de sessão manual |
| 5. Motivo de impedimento | Sim | fase `impedimento` (detalhe) e `alertas` tipo `ordem_impedida` | Regras de vencimento V1–V3 já entregues |
| 6. Alerta sem atualização | Sim, calculado no painel | idade do último registro de trabalho × sinal combinado (padrão 60 min) | É alerta para conferir; nunca "parado" |
| 7. Demanda já atribuída | **Parcial** | ordens abertas (código da tarefa ou "Demanda nº N" no texto), `tarefas.executor` com estado `atribuida` | `public.demandas` **não tem coluna de responsável**; `demanda_eventos.por` traz `joana`, `claude`, `estudio` (sem identificar o desenvolvedor) |
| 8. Resumo para a Joana | Sim | montado no painel a partir de tudo acima (`ACOMPANHAMENTO-RESUMO/1`) | |
| 🟡 aguardando aprovação | Sim, para quem entrega pela Central | `tarefas` estado `aguardando_aprovacao` (+ `decisoes` sem decisão; `aprovacoes_classe` "teste_tecnico" fica fora) | Hoje: 4 do D1 |
| 🟡 aguardando dependência | Parcial | canal desligado com ordens pendentes (`canais.ativo`) | Outras dependências: só por sessão manual (`aguardando`) |
| 🔵 disponível | **Não há afirmação confiável automática hoje** | `agentes.situacao` = "disponivel" para os 3, **inclusive o D3 com `ativo=false`** | Por isso o painel só usa a Central junto com: agente ativo + canal ligado + conclusão própria nas últimas 12 h + nada aberto. Maestro só quando não for simulação |

## Números da leitura (21/12, 17:10 UTC)

- Ordens: 61 concluídas, 19 pendentes, 15 impedidas, 17 canceladas (para `dev1-claude`, `desenvolvedor-2`, `desenvolvedor-3`; nenhuma para D4–D8).
- Fases: 91 emitida, 62 recebida, 59 sessão iniciada, 49 execução, 40 conclusão, 19 impedimento, 8 retomada, 53 acionamento, 17 cancelada. Última fase de trabalho: 20/12 04:21.
- `ordem_atividade.sessao` preenchida em 220 de 398 registros. **Já existe precedente de sessão manual:** o D2 registrou `manual-2026-12-16-d2` (recebida → execução → conclusão) presa a uma ordem. Isso o painel já lê. O contrato `SESSAO-MANUAL/1` cobre o trabalho **sem ordem** na Central.
- Agentes: `dev1-claude` ativo (último batimento 20/12 04:23), `desenvolvedor-2` ativo (batimento 21/12 17:09, igual ao do `ia-propria`), `desenvolvedor-3` desligado (`ativo=false`, batimento 20/12 03:54) — os três com `situacao = disponivel`.
- Tarefas: `dev1-claude` 4 aguardando aprovação; `desenvolvedor-2` 2 atribuídas.
- Alertas: 35 recado parado, 23 pendente sem canal, 12 política alterada, 8 ordem impedida, 6 sem recebida.
- Demandas: 9 registradas, 1 em desenvolvimento, 2 em teste, 5 aguardando validação, 5 concluídas; 42 eventos.
- Não existe tabela de sessões de desenvolvedor (a única com "sess" no nome é `auth.sessions`, de login — não serve e não é lida).

## Conclusão

- D1–D3: o painel já mostra 🟢/🔴/🟡 automaticamente pela Central. 🔵 só com afirmação (ver tabela).
- D4–D8: sem canal na Central, a atividade atual **depende do registro de sessão manual** (contrato para D1 e D4 em `sessoes/CONTRATO-SESSOES-MANUAIS.md`). Envios aos ramos comprovam trabalho, mas não dizem se a pessoa está trabalhando agora nem se está disponível — e o painel nunca conclui isso pela ausência de commits.
