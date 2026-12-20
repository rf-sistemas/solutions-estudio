# Etapa 7 corrigida do D6 sobre a SOL v14 publicada (ramo `claude/d7-etapa7-v14`)

D7 · 20/12/2026 · pedido do Renato às 22:25Z (prioridade 2). Base: **main `96ee6e3`** (SOL v14 publicada pelo PR nº 10).
Sem PR, merge, publicação ou despesa. Substitui o ramo `claude/d7-etapa7-integracao` (787f247), que era ensaio sobre a prévia 8066033.

## Referências conferidas
| Referência | Uso |
|---|---|
| main `96ee6e3` | base; árvore igual à candidata 27e5e70 |
| D6 pacote definitivo `28119bf` | substituído pela candidata corrigida |
| D6 candidata corrigida `fc5bddd` | `aprovacao-visual/integracao/sol-v14-correcoes.patch` aplicado limpo (`git apply --check` ok); testes do D6 (`aprovacao-visual/teste/`) trazidos byte a byte |
| D5 `d0dcf3b` | auditoria da v14 concluída (repositório privado; nada dele vem para cá) |

## Commits
1. **patch do D6** (só ele, nenhuma linha do D7): etapa 7 + correções E7-1…E7-9, C-1, C-3, C-4, I-1, I-2, I-5, I-6. A ponte do Estúdio passa a ter
   `data-produtividade="1" data-revisores="renato.couto"` (C-1: só o Renato decide na marcação e na comparação).
2. **D7**: Aprovar × Publicar, E7-7, Sair apaga `sol-d6-armazem`, M-08, testes, prévia e documentos.

## Aprovar × Publicar (preservado)
`paineis/estudio-aprovacao.js`. Aprovar registra `sol_aprovacao_v1:<pessoa>:<proj>:<pedido>` com o SHA-256 da prévia e `publicacao_autorizada:false`.
Publicar fica travado (e explica) até haver aprovação desta prévia; depois pede a confirmação de sempre. Pedir ajuste retira. Sair apaga.

## E7-7 (Sair apagava os atalhos)
Resolvido no Estúdio, sem tocar no D6: os atalhos personalizados (`sol-d6-estudio-atalhos-v1:<pessoa>`) são preferência da pessoa e **ficam**
depois do Sair, como o modo de visualização. O resto do D6 continua sendo apagado. Teste E7-06.

## Recomendação do D6 atendida
Sair apaga também o IndexedDB `sol-d6-armazem` (imagens e áudios da marcação, E7-2). Teste E7-06.

## M-08
Aceita arquivos do D6 iguais a `a5df514` (etapa 6) ou `fc5bddd` (etapa 7 corrigida). Continua acusando qualquer outra mudança.

## Testes (`testes/etapa7/rodar.sh`, saídas em `testes/etapa7/saidas/`): tudo verde
SOL: v14 10, parecer 8, modos 10, painéis 14, integração 7, conta 29, preparação 6 (E7-01…E7-06).
D6: aprovação 24, captura 19, comparação 21, ditado 12, anexos 12, integração 8, produtividade 9, produtividade-sol 6, correções 17,
e2e (tela, captura, ditado, comparação, anexos, produtividade, correções) saída 0, mutações 122/122.

## Numeração
O `SISTEMA.versao` continua 14. O número da publicação é decisão do Renato.

## Reversão
Descartar o ramo. Depois de publicado: `git revert -m 1 <merge>`, ou só o D6: `git apply -R aprovacao-visual/integracao/sol-v14-correcoes.patch`.

## Pronta para publicar depois do D5 (preparado às 23h UTC, 20/12)
| # | Passo | Quem |
|---|---|---|
| 1 | D5 audita este ramo (base 96ee6e3, D6 fc5bddd). Pendência conhecida fora do D7: C-2 (decisão só no aparelho) é da coordenação | D5 |
| 2 | Número da publicação. Se for **v15**: 3 linhas (`rf-versao`, `SISTEMA.versao`, PS-17 em `testes/conta`), num commit só | **Renato** decide, D7 faz |
| 3 | PR com **"etapa 7"** no título (o `reverter.sh v14` acha o merge por ele; sem isso, `MERGE_E7=`) | D7 abre, **Renato** mescla |
| 4 | Conferir no endereço oficial: versão, aba "Marcar alterações" com a produtividade, Aprovar ≠ Publicar, Sair | D7 |
| 5 | Teste físico no tablet: `ROTEIRO-TABLET.md` (P-01…P-06 do D6) | Renato |

Reversão: `bash paineis/reverter.sh v14` (mostra) / `--executar`. `REVERSAO.md` atualizado com os dados da etapa 7 e as correções V14-4 do D5
(ditado por pessoa é guardado no Sair; `reverter.sh v13` não conclui "nada a reverter" quando o main é mais novo).
