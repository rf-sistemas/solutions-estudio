# D4 · Demanda nº 20 · Controle e economia de IA (protótipo isolado)

Ramo `claude/d4-custos-ia`, base `main` `aba1ad3`. Pasta nova; nenhum arquivo fora dela foi alterado.
A entrega `be0b5be` (canal da Joana, em auditoria do D3) foi preservada: ramo `claude/d4-joana-estudio-maestro` não foi tocado.

## Documentos
| Item da demanda | Arquivo |
|---|---|
| 1, 2 · inventário e o que os outros agentes já fizeram | `docs/INVENTARIO.md` |
| 3–7 · consumo por dimensão, seleção por complexidade, prioridade da IA própria, autorização do Renato, limites/alertas/bloqueios | `docs/PROPOSTA-TECNICA.md` |
| 8 · economia estimada × comprovada (energia e infra) | `docs/ECONOMIA.md` |
| 9 · contrato de dados do painel | `contrato/PAINEL-FINANCEIRO-IA-1.0.md` + exemplo `.json` |
| 10 · simulação 1/5/10 funcionários | `simulacao/resultados/SIMULACAO.md` |
| 11 · proposta, protótipo, testes, integração | este arquivo + `docs/PLANO-INTEGRACAO.md` |

## Código
- `nucleo/` — dinheiro (inteiros), catálogo, classificador, seletor, livro (hash encadeado), orçamento (reserva/alertas/travas),
  autorização AUTORIZA-IA/1, controlador, economia, painel. Node 22, sem dependência externa, sem rede.
- `sql/custos_ia_proposta.sql` — schema próprio `custos_ia` (PROPOSTA, não aplicada).
- `integracao/motor-adaptador.rascunho.ts` — RASCUNHO, não aplicado: como o Motor reservaria antes de cada volta (fase F5).
- `simulacao/cenarios.mjs` + `bin/simular.mjs` — simulação determinística.

## Como conferir
```
node --test testes/*.test.mjs     # 13 testes do núcleo e da simulação
node bin/mutacoes.mjs             # 18 defeitos plantados; todos têm de ser pegos
bash testes/pg/rodar.sh           # PG16 descartável: P01..P23, inclusive 30 processos simultâneos
node bin/simular.mjs              # regrava simulacao/resultados e o exemplo do contrato (mesmo resultado, semente 20)
sha256sum -c SHA256SUMS
```
