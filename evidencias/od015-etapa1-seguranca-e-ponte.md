# OD 015 — Etapa 1: segurança do registro e ponte dos agentes (13/12/2026, Desenvolvedor 1)

Ambiente: homologação (solutions-estudio, lxotkjkthjviuectamtl). Produção e sistemas de clientes: não tocados. Custo: zero.

## Versões
| Componente | Versão | Onde |
|---|---|---|
| Registro | v5.1 (migração `pts_hml_v5_1_od015`) | solutions-estudio, ramo `od015`, `supabase/pts_hml_v5_1.sql` |
| pts-hml | v2.5 (Supabase versão 10, ezbr f69bdb0d…2f05) | importa o commit b8b3fdf |
| estudio-motor | v4 (correção OD 014, commit 59075ff) | sem mudança nesta etapa |
| Ponte dos agentes | ramo `ponte-agentes` (ae0fdb5 → 51adedc) | `.github/workflows/ponte-agentes.yml`, `ponte/executar.mjs` |
| Testes | `solutions-tests`, ramo `od015` | `homologacao/od015/testes-d1-od015`, `testes-d3-v6-adaptados` |

## Item 9 — DEV101
- Decisão 30 (aprovada) e decisão 31 (publicada), por renato.couto, às 11h26 da Bahia.
- Tarefa com 14 eventos. A conferência dá cadeia, transições e materialização corretas, sem decisão sem prova e sem publicação sem aprovação.
- As duas decisões consumiram provas de uso único (seq 13 e 14).
- Essa primeira decisão legítima instalou a cadeia (dbk1-5ac3e30d), o que fechou o A-01 na prática.

## Correções no ar
| Achado | Correção | Prova |
|---|---|---|
| A-01 (alto) | A primeira instalação da cadeia só acontece na janela aberta pelo procedimento do dono do banco (`procedimentos/od015_abrir_janela_ancora.sql`). A janela fecha sozinha. | Local: A-01.1, 01.2 e 01.3. Real: reinstalar pela chave de serviço dá 409. |
| B-01 | A decisão simultânea é refeita com a prova seguinte. Se persistir, volta 409 com "tente de novo". | Local: 8 de 8 com 201, em 3 rodadas. D6-01.6 do D3 passa. |
| B-02 | Só quem participa da tarefa, ou a auditoria, anexa arquivo. | D6-03.3 do D3 passa. Real: terceiro recusado, executor aceito. |
| B-10 | Sem chave ou sem cadeia, a resposta é 503 com orientação, em vez de 500. | Local: B-10. |
| Item 3 | A ia-propria lê a situação de todos os agentes (só id, emissor, modo, ativo, situação e batimento). Os demais emissores veem só os próprios. | Local: Item 3. Real: ia-propria vê "todos 10"; os outros, "proprios". |
| M-04 | Os agentes chamam com a credencial própria pela ponte do GitHub Actions, sem SQL de administrador. O token do dev1-claude foi retirado do cofre do Supabase: o registro guarda só o hash. | Execuções 49125788282 (entrega) e 49126801996 (consulta, depois de retirado o token). |
| M-02 | Os testes da entrega rodam no runner do GitHub com `deno test` sem permissão nenhuma. A saída vira evidência com o link público da execução. | Local: uma entrega que tenta ler a credencial é barrada (NotCapable). Real: run 49125788282, testes passaram. |

## Item 10 — tarefa real
`TSK-20261213-DEV102` corrige o B-05 no cnpj.ts (7 de 7 testes).

- **Executor:** dev1-claude, pela ponte.
- **Revisora:** ia-propria.
- **Entrega:** registrada às 15:08 UTC (seq 3 a 7, tudo pelo emissor dev1-claude). A IAP recebeu o item "auditar" 5 segundos depois.
- **Resposta da IAP:** impedimento, porque a revisão dela estava desligada. O Renato ligou `IA_ORQ_REVISAO_TECNICA=1` (revisão sem modelo, custo zero) no projeto da IAP às 12h17.
- **Próximo passo:** o prazo do revisor (120 min) abre a decisão "agente_parado". O Renato libera, o item é reentregue e a IAP faz a revisão técnica.

## Testes
- **d1-od015:** 6 de 6.
- **d1-ponte:** 1 de 1.
- **D3 v6 adaptada:** 21 de 33. Antes eram 20 de 33.

  Únicas adaptações:
  - o semear abre a janela do A-01, como o procedimento real;
  - D6-01.1 confere o texto "v2.4".

  Falhas restantes:
  - M-01: D6-01.9 e 01.10;
  - M-03 da IAP: D6-05.x;
  - B-05: D6-06.4, corrigido na DEV102;
  - M-02 na rota antiga do revisor-auto: D6-06.5;
  - IAP local: D6-06.6 e d6-04.

## Volta
- **Banco:** `procedimentos/od015_volta_v5_1.sql`, a partir do backup `pts_hml_bkp_od015` (47 funções, configuração, cadeia e contagens).
- **pts-hml:** reimplantar a versão 9 (b65bfab).
- **Ponte:** apagar o ramo `ponte-agentes` e os dois segredos do GitHub.

## Intervenções do Renato (indispensáveis)
- Copiou `PTS_DEV1_TOKEN` e `PTS_DEV1_HMAC` do cofre para os segredos do GitHub.
- Ligou `IA_ORQ_REVISAO_TECNICA=1` na IAP.
