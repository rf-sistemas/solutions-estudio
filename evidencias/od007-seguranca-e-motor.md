# OD 007 — Segurança e automação operacional · evidências

Solutions Estúdio · 12/12/2026 · Desenvolvedor 1 · ambiente de homologação `pts-hml` (projeto Supabase solutions-estudio). Sem custo adicional (R$ 0) e sem alteração em produção. PTS 1.2 inalterado.

## Commits
- solutions-estudio `917729b`: banco v2 (segurança, motor, agentes de teste), pts-hml v2, agente de teste, INTEGRACAO-AGENTES.md.
- solutions-estudio `699931e`: pts-hml v2.1 e agente v3 pelo pool do PostgREST (correção do E-M2 em infraestrutura real).
- solutions-tests `91132e3` e `5d708ba`: testes públicos `tests-od007/` e o workflow `od007-validacao`. A suíte original do D3 (`tests/`, `integracao-real/`) não foi alterada.

## Migrations aplicadas
pts_hml_v2_seguranca_a, pts_hml_v2_seguranca_b, pts_hml_v2_motor, pts_hml_v2_agentes_teste, pts_hml_v2_motor_agendado, pts_hml_v2_batimento_por_agente, pts_hml_v21_api_pool.

## Funções publicadas
pts-hml versão 3 (v2.1) · pts-agente-teste versão 3 (v3).

## Achados do D3 × correção × prova
| Achado | Correção | Prova |
|---|---|---|
| E-A1 qualquer emissor cancela/põe erro | cancelada só humano; erro só executor (em execução) ou orquestrador | V06, V07c, V08, V09, W02 → 403 |
| R-OBS-1 seq antes do papel | papel conferido antes do seq | V07c, W02 (seq 1000 → 403) |
| E-M1 criação concorrente | trava por id/chave + 409 | V20: 6 simultâneas → 1×201 + 5×409 |
| E-M2 rajada sem limite, 500/504 | contador atômico antes de tudo; banco pelo pool do PostgREST | Actions 49021875406: 60×401 + 70×429, 0×5xx (antes: 23×401 + 107×504, execução 49021154720) |
| E-M5 histórico forjado | só [criada] ou [criada, atribuida], atores do emissor | V05 → 422 |
| E-M6 limite de tentativas | trava (423) até decisão humana | MOT003, MOT004, V40 |
| E-M7 teto de custo | trava + decisão `limite_custo` | HMLC03 |
| E-M8 / E-M10 projeto de cliente | homologação só teste, sol, iap | V04 → 403 |
| E-B1 base64 inválido → 500 | 422 | V10, V11, W03 |
| Entradas inválidas (custo, em, seq, corpo) | 4xx, nunca 500 | V12–V15 |
| Origem de teste forjada | `auditoria_independente` só auditor e com suíte | V16, V17 |
| Imutabilidade | gatilhos: sem apagar tarefa/decisão/caixa, origem e decisão imutáveis | V41 (todos bloqueados) |
| R-OBS-2 custódia | credenciais ia-propria e auditoria revogadas; chave pode ficar fora do banco (segredo da função) | V19 → 401 |

E-M3, E-M4, E-M9 e E-B2 a E-B6: as definições não estão em nenhum lugar acessível (PR #1, Drive, documentos do projeto). As proteções gerais acima cobrem as classes de entrada inválida e de autorização, mas a correspondência item a item depende do D3 publicar o relatório local.

## Motor (Entrega 2) — ciclo real
pg_cron a cada minuto → motor_ciclo → pg_net → agente por webhook → agente trabalha pela API com token e selo próprios.
- MOT001 normal → aguardando_aprovacao.
- MOT002 e MOT007 (v2.1) [reprovar:1] → reprovada, devolvida automaticamente, corrigida, aprovada → aguardando_aprovacao (MOT007: 23 eventos, cadeia íntegra).
- MOT003 [reprovar:9] → 3 falhas → erro + bloqueio limite_tentativas + decisão.
- MOT004 [falha-execucao] → limite, decisão; liberação humana → reexecução.
- MOT005 agente inexistente → 3× falha → agente indisponível + decisão.
- MOT006 agente sem resposta no prazo → agente parado + decisão.
- Acionamentos: 25 aceitos, 8 falhas (todas esperadas: agente fantasma e DNS do pg_net).

## Suítes
- auditoria-independente (original do D3) em 5d708ba: sucesso (49021875404).
- od007-validacao em 5d708ba: sucesso (49021875406).
