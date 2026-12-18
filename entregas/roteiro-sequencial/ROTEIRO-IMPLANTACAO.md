# Roteiro de implantação SEQUENCIAL dos pacotes já entregues — D1 · 18/12/2026 (v3, pareceres D3 a0a3dac e d35965f)

Só roteiro. **Nada aqui está autorizado**: cada passo precisa da autorização específica do Renato (R) e, onde indicado, do parecer do D3.
Quem aplica no banco é a Joana (J) ou o Renato; o D1 não grava no banco real nem publica.

**Mudanças da v2:**
- a Fase 3 (canal do D3) vem logo depois do 2.2, e o G-2b e a v5.11 vão para depois do I-11 (o canal não depende deles: parecer D3 a0a3dac §5);
- o 4.3 (I7) fica BLOQUEADO;
- o P-3 v3 entra ANTES do escopo sol;
- o runner da IAP tem teto de **10 disparos por mês** (aprovado pelo Renato) e roda um disparo por vez (concorrência global);
- **v3 (CV-1):** a 1ª tag do `maestro-canal` é **`canal/v1`**, no commit do PR #1 atualizado com o pacote corrigido, como a Parte B, o prompt e o I-6 já dizem;
- todo pacote é conferido por hash (`pacotes.tsv`).

**Continuam BLOQUEADOS até o aceite de cada um:** o D2 (5.3), o canal autônomo do D3 (Fase 3, I-8 em diante) e o I7 (4.3).

## Regras para todos os passos
1. **Um pacote por vez.** Só começa o próximo depois que a conferência "depois" do anterior passou e foi colada na DEV102.
2. **Nada com janela aberta.** Nenhum passo de banco ou de função com JANELA/2 aberta ou ordem em execução.
3. **Conferir o pacote antes:** `ESTUDIO=<clone> TESTS=<clone> bash entregas/roteiro-sequencial/conferir-pacotes.sh` (só leitura). Hash diferente = parar.
4. **Falhou a conferência "depois" → volta imediata**, nota na DEV102 e parar.
5. Custo: R$ 0 em todos os passos, exceto os minutos de Actions do 5.2 (teto de 10 disparos por mês, um por vez, com limite de gasto US$ 0).

## Fase 0 — já está no ar ou no `main` (NÃO repetir)
| Item | Onde | Situação |
|---|---|---|
| Ponte v2 com `seq_esperada` (A2 opção B) | Estúdio `main` 1567e41 (PR #3) | no `main` |
| JANELA/2 G1EB1T (0011b75) | HML | aplicada; prova positiva do D1 em 17/12 (H0ATTCKD) |
| SOL v8.1 / NZ1PNT | Estúdio `main` a693dc8 | no `main` |

## Fase 1 — sem banco (destrava o CI)
| # | Pacote | Quem | Conferência depois | Volta |
|---|---|---|---|---|
| 1.1 | **SOL v9** — Estúdio `entrega/sol-v9-versao` @e19a3db | R autoriza o merge (D3 apto, 68cd933) | site mostra "SOL v9" | `git revert` do merge |
| 1.2 | **pipefail no main** — solutions-tests `main` 934736d → 271a4ed | R; só depois de 1.1 | 1º run do `main` verde | revert dos 4 commits (sem `push --force`) |
| 1.3 | **I-0b + N-3** — `canal-c/consumo/auditoria-independente.yml` @0215682 (conferir antes o diff contra o `main` de 1.2: os dois mexem no mesmo arquivo) | R; depois de 1.2 | run seguinte verde e só com mudança nos caminhos da suíte | revert |

## Fase 2 — prazo por agente
| # | Pacote | Quem | Conferência depois | Volta |
|---|---|---|---|---|
| 2.2 | **Prazo por agente (I-4b)** — `canal-c/central/prazo-por-agente.sql` | R; J aplica | Q0: `prazo_no_ciclo = t`, D3 45/25, global 20 | `prazo-por-agente-volta.sql` |

## Fase 3 — canal do D3 (MCANAL/1), logo depois do 2.2 — BLOQUEADO até os aceites
Segue o roteiro do D3 8807d99 §5 (I-5 a I-11). Antes do I-6:
- **R-1:** validade do `d3-hml` prorrogada até 31/12 (informado pelo Renato em 18/12); conferir pela leitura antes do I-6.
- **Código do canal = tag `canal/v1` (CV-1: é a 1ª tag).** Vai no commit do PR #1 do `maestro-canal` atualizado com o pacote corrigido (R2-1b e C4-1). Candidato pronto: **PR #1 @ `e2603b3`** (pacote canal-c@57a81a2). Conferência: `conferir-pr1.sh` 9/9 e `conferir-tag-canal.sh` do D3 8/8 (`canal-c/auditoria-final/CONFERENCIA-INTEGRIDADE-PR1.md`). Refazer as duas antes do I-6. O h6 novo é `70c46b3b…`, 155 linhas, 11.798 bytes, blob `f9c29c2`. Ver `pacotes.tsv`: `d3-rotina.md`, `PROMPT-I8.txt`, `publicar-parecer.mjs`, `pedido-dados.mjs` e o workflow do executor.
  - O workflow do executor muda (passo do parecer): o Renato troca o arquivo no `maestro-executor` no I-7 e confere o hash.
  - O h6 deixa de ser o da nota 220.
- **I-8 (rotina):** só depois da reauditoria do R2-1b (código auditado como outro usuário, PB-10) pelo D3 e do P-2 (Renato/Joana confirmam que não há `PTS_HML_HMAC`, `PTS_HML_TOKEN` nem `D3_TOKEN_CHAVE` no `solutions-tests`). O D3 grava a Parte B no ramo dele, e o Renato fixa `ROTINA_REF` e `CANAL_REF` no prompt.
- **Volta:** `CANAL_ATIVO` desligado e política do D3 `bloqueado = true`.

## Fase 2b — Central (depois do I-11, fora do caminho do canal)
| # | Pacote | Quem | Conferência depois | Volta |
|---|---|---|---|---|
| 2.1 | **G-2b** — `supabase/pts_hml_janela2_g2b.sql` @7d6fd14 (D3 APTO em 5f37055) | R; J aplica | corpo do `_acionamento_imutavel` com R1–R4; contraprova em transação desfeita | `supabase/procedimentos/g2b_volta.sql` |
| 2.3 | **v5.11 da Central** (6ed7b24) — só depois de 2.1 | parecer próprio do D3 + R | **reaplicar 2.2 logo depois** e conferir pelo CORPO de `central_ciclo()` | volta da v5.11 + reaplicar 2.2 |

## Fase 4 — piloto SOL (K4K2A3)
Ordem pensada para que, em nenhum momento, um emissor de agente tenha escopo `sol` sem as travas (Motor fechado, P-3 v3 antes do escopo):
| # | Pacote | Quem | Conferência depois | Volta |
|---|---|---|---|---|
| 4.1 | **Motor recusa SOL** — `estudio-motor` @ec0bc55 | R autoriza a implantação da função | pedido SOL ao Motor → 403; MR igual | reimplantar a versão anterior |
| 4.2a | **P-3 v3** — `p3-nota-sol.sql` @ec0bc55 (anotação só de participante/auditor + I7-1: só o painel cria tarefa sol) | R; J aplica | gatilhos `evento_sol_participante` e `tarefa_sol_so_painel` presentes | `p3-nota-sol-volta.sql` |
| 4.2b | **Escopo sol** — `proposta-escopo-sol.sql` @ef7ae54. Só depois da decisão sobre NZ1PNT/G1EB1T (P-1) e com o K-1 impresso | R; J aplica | dev1-claude e revisor-auto {teste,sol}; dev1-claude **não** cria tarefa sol | `volta-escopo-sol.sql`; emergência: `volta-emergencia-escopo-sol.sql` + K-1 |
| 4.3 | **I7 — D3 no sol — BLOQUEADO** até: R2-1b fechado, P-2 comprovado, aceite do Renato e `d3-hml` válido (I7-1 e C4-1 fechados no d35965f) | R; J aplica | d3-hml {teste,sol}, sem poderes, **não** cria tarefa sol | `volta-escopo-d3-sol.sql` |
| 4.4 | **pts-hml v2.14 + C4 + C4-1** — `supabase/functions/pts-hml` @ec0bc55 | R autoriza a implantação | rotas `pedido-sol`, `sol/{tarefa}` e `aprovacao` respondem; parecer lido de `[D3] PARECER/1`; publicação `bloqueada: true` | reimplantar v2.13 |
| 4.5 | **Contraprovas C2/I4** — `entregas/k4k2a3-preparo/ROTEIRO-CONTRAPROVAS-HML.md` | J e R, janela pequena | resultados na DEV102 | K-1 |
| 4.6 | **Tela SOL v10** (C4) | R aprova a imagem e o merge | selo "SOL v10"; botão de aprovar só com entrega + parecer; publicar travado | `git revert` |

## Fase 5 — D2 no Maestro (Trilha A)
| # | Pacote | Quem | Conferência depois | Volta |
|---|---|---|---|---|
| 5.1 | **M7/M8 do D2 + M8-1** — Estúdio `entrega/m7m8-d2` (`papeis.mjs`) | D3 reaudita o M8-1; R autoriza o merge | `carregarPapeis` da configuração vigente igual a hoje; com a tabela, a lista global lança | `git revert` |
| 5.2 | **Runner da IAP** — `runner-iap/entrega.mjs`, `teto.mjs` e `entrega-testes.yml` no `main` da IAP | D3 audita; R autoriza; antes do 1º disparo: limite US$ 0 (R-9) | 1 disparo manual numa entrega sintética: artefato aceito por `conferir-execucao.mjs` (RN-1/RN-2) | apagar o workflow |
| — | **Teto:** no máximo **10 disparos por mês** (aprovado pelo Renato). O próprio workflow para no 11º e roda um por vez (concorrência global, sem cancelar o que já roda). O pool de minutos é o mesmo do executor do canal do D3; medir o 1º mês antes de ampliar | | | |
| 5.3 | **Ligar o D2 — BLOQUEADO** até o aceite: R assina `AUTORIZA-D2/1` + C-2/C-3 + JANELA/2 com D2=1; ia-vigia usando `contextoDaOrdem` | R | prova positiva do D2 (tarefa sintética, US$ 0) | configuração vigente sem o D2 |

## Dependências que travam o caminho
- 1.2 depende de 1.1.
- Fase 3 depende de 2.2 e de R-1; o I-6 depende do PR #1 atualizado e conferido; o I-8 depende de R2-1b + P-2 + CV-1.
- 2.3 depende de 2.1 e obriga a reaplicar 2.2.
- 4.2b depende de 4.2a. O 4.3 depende de reauditoria + aceite + `d3-hml` válido.
- 5.3 depende de 5.1 (M8-1) e do aceite.
