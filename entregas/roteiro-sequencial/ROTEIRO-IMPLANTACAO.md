# Roteiro de implantação SEQUENCIAL dos pacotes já entregues — D1 · 18/12/2026

Só roteiro. **Nada aqui está autorizado**: cada passo precisa da autorização específica do Renato (R) e, onde indicado, do parecer do D3.
Quem aplica no banco é a Joana (J) ou o Renato; o D1 não grava no banco real nem publica.

## Regras para todos os passos
1. **Um pacote por vez.** Só começa o próximo depois que a conferência "depois" do anterior passou e foi colada na DEV102.
2. **Nada com janela aberta.** Nenhum passo de banco ou de função com JANELA/2 aberta ou ordem em execução.
3. **Conferir o pacote antes de aplicar:** `bash entregas/roteiro-sequencial/conferir-pacotes.sh` (só leitura). Hash diferente = parar.
4. **Falhou a conferência "depois" → volta imediata**, nota na DEV102 e parar. Não tentar de novo no mesmo dia sem novo parecer.
5. Custo: R$ 0 em todos os passos (nada contrata serviço).

## Fase 0 — já está no ar ou no `main` (NÃO repetir)
| Item | Onde | Situação |
|---|---|---|
| Ponte v2 com `seq_esperada` (A2 opção B) | Estúdio `main` 1567e41 (PR #3) | no `main` |
| JANELA/2 G1EB1T (0011b75) | HML | aplicada; prova positiva do D1 em 17/12 (H0ATTCKD) |
| SOL v8.1 / NZ1PNT | Estúdio `main` a693dc8 | no `main` |

## Fase 1 — sem banco (destrava o CI)
| # | Pacote | Quem | Conferência depois | Volta |
|---|---|---|---|---|
| 1.1 | **SOL v9** — Estúdio `entrega/sol-v9-versao` @ e19a3db (`index.html` sha256 `bb37d2d2…f898`) | R autoriza o merge | site mostra "SOL v9"; suíte do solutions-tests contra o `main` sem a falha de identificação | `git revert` do merge |
| 1.2 | **pipefail no main** — solutions-tests `main` 934736d → 271a4ed (avanço rápido, 4 commits) | R autoriza; só depois de 1.1 | 1º run do `main`: verde | revert dos 4 commits (sem `push --force`) |
| 1.3 | **I-0b + N-3** — `canal-c/consumo/auditoria-independente.yml` (@0215682) no lugar do workflow do `main` (conferir antes o diff contra o `main` de 1.2: os dois mexem no mesmo arquivo) | R autoriza; depois de 1.2 | run seguinte verde e só dispara com mudança nos caminhos da suíte | revert |

## Fase 2 — banco HML da Central (um por vez, sem janela aberta)
| # | Pacote | Quem | Conferência depois | Volta |
|---|---|---|---|---|
| 2.1 | **G-2b** — `supabase/pts_hml_janela2_g2b.sql` @7d6fd14 (sha256 `e921237f…abb1f`); D3 APTO em 5f37055 | R autoriza; J aplica por `apply_migration` | corpo do `_acionamento_imutavel` com as regras R1–R4; contraprova em transação desfeita (roteiro preparo §G-2b) | `supabase/procedimentos/g2b_volta.sql` (sha256 `96851714…b29d`; devolve o corpo md5 3f49c3db) |
| 2.2 | **Prazo por agente (I-4b)** — `canal-c/central/prazo-por-agente.sql` (sha256 `9d99ac94…71cd`) | R autoriza; J aplica | Q0: `prazo_no_ciclo = t`, D3 45/25, global 20 | `prazo-por-agente-volta.sql` (`964c8614…1951`) |
| 2.3 | **v5.11 da Central** (6ed7b24) — só depois de 2.1 | parecer próprio do D3 + R | **reaplicar 2.2 logo depois** e conferir pelo CORPO de `central_ciclo()`, não só pela config (a v5.11 apaga o patch) | volta da v5.11 + reaplicar 2.2 |

## Fase 3 — canal do D3 (MCANAL/1)
Segue o roteiro do D3 8807d99 §5 (I-4b = 2.2; I-6 a I-11). Entra aqui:
- **R-1 antes de tudo:** decidir a validade do `d3-hml` (vence **19/12 23:59**). Sem isso o canal e o I7 param.
- **R-2:** a Parte B nova (solutions-tests `claude/d1-canal-c`, `canal-c/rotina-d3-parte-b/`) só depois da auditoria do D3; o D3 grava no ramo dele e o Renato troca o prompt no I-8 (`PROMPT-I8.txt`, com `ROTINA_REF` e `CANAL_REF`).

## Fase 4 — piloto SOL (K4K2A3)
Ordem pensada para que, em nenhum momento, o D1 tenha escopo `sol` com o Motor pago aberto para `sol`:
| # | Pacote | Quem | Conferência depois | Volta |
|---|---|---|---|---|
| 4.1 | **Motor recusa SOL** — `estudio-motor` de `entrega/k4k2a3-f2` @b28d3d9 (`index.ts` `5ff9a6ba…f78b`) | R autoriza a implantação da função | pedido SOL ao Motor → 403; projeto MR igual a antes | reimplantar a versão anterior da função |
| 4.2 | **Escopo sol** — `proposta-escopo-sol.sql` @ef7ae54 (`9096d858…ed74`) **e logo depois** P-3 v2 `p3-nota-sol.sql` @b28d3d9 (`5dc06c98…4261`), na mesma sessão | R autoriza; J aplica | dev1-claude e revisor-auto {teste,sol}; gatilho `evento_sol_participante` presente | P-3: `p3-nota-sol-volta.sql` (`de500640…0e3e`); escopo: `volta-escopo-sol.sql` (`dae539a2…a2b5`); emergência C1: `volta-emergencia-escopo-sol.sql` (`2fb4eadc…bbe5`) + K-1 |
| 4.3 | **I7 — D3 no sol** — `proposta-escopo-d3-sol.sql` (`2d6322a4…b04c`); só com `d3-hml` válido | R autoriza; J aplica | d3-hml {teste,sol}, sem poderes | `volta-escopo-d3-sol.sql` (`300dcba6…3156`) |
| 4.4 | **pts-hml v2.14 + C4** — `supabase/functions/pts-hml` @b28d3d9 (`index.ts` `c9818083…e654`) | R autoriza a implantação | rotas `pedido-sol`, `sol/{tarefa}` e `aprovacao` respondem; publicação `bloqueada: true` | reimplantar v2.13 |
| 4.5 | **Contraprovas C2/I4** — roteiro `entregas/k4k2a3-preparo/ROTEIRO-CONTRAPROVAS-HML.md` | J e R, com janela pequena | resultados colados na DEV102 | K-1 (corte completo) |
| 4.6 | **Tela SOL v10** (C4) — `index.html` do F2 | R aprova a imagem e o merge | selo "SOL v10"; botão de aprovar só com entrega + parecer; publicar travado | `git revert` |

## Fase 5 — D2 no Maestro (Trilha A)
| # | Pacote | Quem | Conferência depois | Volta |
|---|---|---|---|---|
| 5.1 | **M7/M8 do D2** — Estúdio `entrega/m7m8-d2` (`papeis.mjs` P7 + `papeis-maestro-1-d2-proposta.json`) | D3 audita; R autoriza o merge | `carregarPapeis` da configuração vigente igual a hoje (D2 desligado) | `git revert` |
| 5.2 | **Runner da IAP** — `runner-iap/entrega.mjs` e `entrega-testes.yml` no `main` da IAP | D3 audita; R autoriza (D2 grava no repositório dele) | 1 disparo manual numa entrega sintética: artefato com `resultado-runner.json` | apagar o workflow |
| 5.3 | **Ligar o D2** — R assina `AUTORIZA-D2/1` sobre a proposta + C-2/C-3 + JANELA/2 com D2=1 | R | prova positiva do D2 (uma tarefa sintética, US$ 0) | configuração vigente sem o D2; janela fecha |

## Dependências que travam o caminho
- 1.2 depende de 1.1 (senão o `main` fica vermelho pelo N-1).
- 2.3 depende de 2.1 (G-2b) e obriga a reaplicar 2.2.
- 4.3 e toda a Fase 3 dependem da validade do `d3-hml` (R-1).
- 5.2 consome minutos do plano de Actions (repositório privado, ~7 min por disparo); ver `entregas/m7m8-d2/RUNNER-IAP.md`.
