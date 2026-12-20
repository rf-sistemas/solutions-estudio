# Entrega 5 — resposta às pendências P-1 a P-7 do parecer D5 8d95dc0

Base: da249c4 (registro, entrega 4) e 207958c (isolamento). Ramo novo: `claude/d7-entrega5`. Os ramos `claude/d7-registro-agentes` e `claude/d7-isolamento` continuam intactos para a auditoria.

Commits deste ramo:
1. `escopo.json` sozinho, a equipe D1 a D8 (regra do escopo em commit próprio).
2. Código, cadastros, testes e laboratórios.
3. Documentos e evidências.

## Matriz
| Pend. | Grav. | O que o D5 pediu | O que foi feito | Teste | Contraprova | Sonda do D5 contra 4e2ea3d |
|---|---|---|---|---|---|---|
| P-1 | ALTO | Passkey e âncora fixadas fora da árvore validada; trocá-las exige a assinatura da passkey anterior | `raizDeConfianca()`: passkey (`custodia/renato-passkey.json`) e âncora (`ANCORA.json`) vêm do commit de confiança fixado (`CONFIANCA_PADRAO` = da249c4, ou `--confianca`, ou `REGISTRO_CONFIANCA`). Se diferirem dele, a troca precisa de registro `GOVERNANCA/1` (arquivo, sha256 anterior, sha256 novo) assinado pela passkey **da raiz**. A cadeia parte sempre da âncora (`--base` não encurta). O workflow do PR roda o validador do checkout de confiança, não o do PR. | E5-01 a E5-07 | C75, C76, C85 | A1, P1, P2 e S4c **recusadas** |
| P-2 | ALTO | `espelho_hml` só com o documento D3-CHAVE/1 assinado; a M1 escolhe a leitura por regra fixa e conferida | `espelho_hml` exige `documento` + `documento_sha256`: o texto verbatim de `pts_hml.d3_documentos.documento` (`evidencias/d3-documentos/d3c1-seq1.json`, sha256 9aea53ae…). O documento é conferido na forma, na chave Ed25519, na impressão e na assinatura da passkey da raiz, com o núcleo `ordens-core.mjs` fixado por sha256. Uma leitura do HML sozinha não autoriza nada. A M1 lê `HML_LEITURA` com `HML_SHA256` fixados no workflow, e não "a mais nova pelo nome". | E4-13, E4-13b, E5-09 a E5-12 | C60, C77 a C80, C84 | H1 e H1b **recusadas** |
| P-3 | MÉDIO | O limite das datas é o horário da rodada, não o `%cI` | Commit com data no futuro da rodada (tolerância de 5 min) é erro. O limite das datas de eventos é o **menor** entre a data do commit e a rodada. Leitura do HML datada depois da rodada, ou com nome diferente do `lido_em`, fica indisponível. | E4-20, E5-08, E5-10 | C81 a C83 | T1 **recusada** |
| P-4 | MÉDIO | Equipe: cadastrar D4 e D8 (o D5 tirou o D6) | **Por determinação do Renato, o D6 existe** (aprovação visual do Solutions). Equipe D1 a D8 em `escopo.json` (`equipe`). D4, D6 e D8 cadastrados como `proposto` e bloqueados, sem identidade, gerados pelo modelo do isolamento. Alcance: D4 `claude/d4-*` (estúdio e IAP); D6 `claude/d6-*`; D8 `claude/d8-*`, com `claude/d8-laboratorio-maestro` no solutions-tests em `alcance_irregular` (executor no repositório do auditor). | R1, E5-13, I-05, I-11 | K18 | — |
| P-5 | — | Nova leitura do HML e encerrar a D-1 | Leitura de 17:08:51Z (`evidencias/hml-20261220T1708Z.json`, sha256 af364404…). A política do D3 está `max_janela 6, bloqueado true, teto_24h 6`, igual ao declarado. **D-1 encerrada** com evento no histórico do D3 (notas 385 e 389). `observado_hml` dos 8 cadastros atualizado. `comparar`: 0 divergentes. | E3-16, E4-02, E4-19, E4-20 | C68, C69 | — |
| P-6 | — | Renato entrega o pacote privado ao D5 | Pacote atualizado: `dev102-isolamento/entrega5/` (sha256 no LEIA-ME do isolamento). | — | — | — |
| P-7 | — | Decisão sobre identidade individual | Proposta pronta (`entrega5/IDENTIDADE-INDIVIDUAL.md`, privada). Três caminhos, e o recomendado é custo zero primeiro. | I-13, I-14 (laboratórios) | K20, K21; mutações SQL M01 a M19 | — |

## Sondas do D5, antes × depois
O roteiro do próprio D5 (`sondas/sondas-d5-e4.mjs` de 8d95dc0) foi rodado sem alteração contra 4e2ea3d. Saída: `evidencias/sondas-d5-e4-4e2ea3d.txt`.

| Sonda | da249c4 (D5) | 4e2ea3d | Motivo da recusa |
|---|---|---|---|
| A1 mover a âncora | aceita | **recusada** | `ANCORA.json difere da raiz de confiança … (sem registro GOVERNANCA/1) — P-1` |
| P1 passkey trocada (2 commits) | aceita | **recusada** | `custodia/renato-passkey.json difere da raiz de confiança …` e `não é a passkey fixada` |
| P2 passkey trocada (1 commit) | aceita | **recusada** | idem |
| T1 data forjada em 2099 | aceita | **recusada** | `data do commit 2099-01-02T00:00:00Z está no futuro da rodada … (P-3)` |
| H1b d3c2 por leitura forjada | aceita | **recusada** | `espelho_hml sem documento D3-CHAVE/1 … (P-2)` |
| S4c `--base` no commit da reescrita | aceita | **recusada** | `histórico reescrito (só pode crescer)`: a cadeia parte da âncora |
| S4b, A2 e P0 (controles) | recusadas | recusadas | sem mudança |

As sondas e os controles anteriores (`sondas-ref.mjs` e `controles-ref.mjs`) também foram rodados contra 4e2ea3d (`evidencias/sondas-ref-4e2ea3d.txt`). Todas as sondas foram recusadas, e os 4 controles acusaram. Atenção: nas sondas S1, S4, S6, C3 e C4, parte da recusa vem de `historico[11]: fora de ordem no tempo`. É efeito da data fixa (14:40Z) do roteiro antigo, anterior ao evento de encerramento da D-1 (17:09Z). Não é uma regra nova.

## Limites honestos
- A raiz de confiança padrão é um SHA no código (`CONFIANCA_PADRAO`). Quem altera o validador num PR pode alterar o padrão. Por isso o workflow do PR (`isolamento/registro-validar.yml`) roda o validador **do checkout de confiança** contra a árvore do PR. A M1 recebe `--confianca` do próprio workflow. Os dois arquivos estão fora de `.github/workflows` e só valem depois de ativados pelo Renato.
- A sessão continua agindo como a conta comum (R-1). O validador recusa o que chega por commit, mas não impede o push. Impedir o push exige ruleset e App por agente (proposta de identidade, decisão P-7).

## Testes e contraprova desta entrega
- Testes: 114/114 (eram 101). Os testes das entregas 2 a 4 continuam e foram ajustados só onde o fato mudou: a D-1 encerrada (E2-05, E3-16, E4-02, E4-19, E4-20), o D8 virou cadastro real (o exemplo F1 passou a D9) e a contagem passou a 8 cadastros (R1). Saída em `evidencias/testes.txt`.
- Contraprova: 85 mutações (C01 a C85) e o controle. A **primeira** rodada completa deu 82/85. Três mutações antigas não pegavam mais, porque o código que elas desligavam tinha mudado:
  - C54 e C55: a âncora agora vem da raiz de confiança, e a conferência da `--base` mudou de lugar; as duas mutações foram reapontadas.
  - C60: nenhum teste trocava só o sha256 de um documento autêntico; foi acrescentado ao E4-13b.
- A rodada final, com tudo corrigido, está em `evidencias/contraprova.txt`.
