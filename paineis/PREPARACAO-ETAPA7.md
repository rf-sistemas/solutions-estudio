# Preparação da etapa 7 do D6 no Estúdio (ramo `claude/d7-etapa7-integracao`)

D7 · 20/12/2026 · base **27e5e70** (candidata v14 em auditoria, **não alterada**). Sem PR, merge ou publicação.

## Situação do pacote definitivo
- O D6 entregou só a **prévia** da etapa 7 (`claude/d6-produtividade` @8066033, marcada "PROPOSTA + PRÉVIA ISOLADA, não integrar").
- Ponte, patch, guia e reversão do D6 chegam "se aprovado", como nas etapas 5 e 6. **Ainda não estão disponíveis.**
- Por isso o ramo traz um **ensaio**: os arquivos do D6 entram exatamente como estão em 8066033 (o D7 não editou nenhum) e o
  `prototipo/index.html` vem de uma junção sem conflitos (base a5df514, D6 8066033, Estúdio v14).

## Commits
| Commit | O quê |
|---|---|
| b489db1 | ensaio: arquivos da etapa 7 (8066033) + `paineis/ensaio-etapa7.js`, que liga `produtividade=1` no quadro do D6 |
| 7bc1c35 | Aprovar e Publicar separados (`paineis/estudio-aprovacao.js`) |
| 9e74eaf | testes da preparação E7-01…E7-05 |
| (este) | roteiro do tablet, proposta observações→demandas, M-08 aceita 8066033, `testes/etapa7/rodar.sh` e saídas |

## Sem sobreposição com o D6
- Nenhum arquivo em `aprovacao-visual/` foi escrito pelo D7; o teste M-08 confere byte a byte contra a5df514/8066033.
- Quando o pacote definitivo chegar: aplicar o patch do D6, **tirar a linha** `paineis/ensaio-etapa7.js` do index.html e rodar `testes/etapa7/rodar.sh`.

## Atalhos
Etapa 7 (dentro do quadro do D6): L lupa, N/B navegar, personalizáveis. Estúdio: Alt+C conversa, Alt+V comparação, Esc.
Não há conflito: as teclas sem Alt só valem com o foco no quadro do D6; as do Estúdio usam Alt.

## Aprovar × Publicar
- **Aprovar** registra `sol_aprovacao_v1:<pessoa>:<proj>:<pedido>` com o sha256 da prévia e `publicacao_autorizada:false`. Não publica.
- **Publicar** fica bloqueado (explica o motivo) até haver aprovação **desta** prévia (mesmo sha256). Depois disso pede a confirmação de sempre.
- "Pedir ajuste" retira a aprovação. Sair apaga as aprovações guardadas no aparelho.

## Testes (saídas em `testes/etapa7/saidas/`)
Tudo da v14 + preparação 5/5 + D6 produtividade 9/9, produtividade-e2e saída 0, mutações 100/100.

## Reversão
Descartar o ramo. Nada foi publicado; main e 27e5e70 seguem iguais.

## Documentos
`ROTEIRO-TABLET.md` (teste físico), `PROPOSTA-OBSERVACOES-DEMANDAS.md` (só proposta).
