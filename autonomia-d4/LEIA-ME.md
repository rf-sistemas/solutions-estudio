# D4 · DEV102 (segunda e terceira missões) — Autonomia operacional da Joana

Desenvolvedor 4 · 20/12/2026 · coordenação: Joana. Ramo `claude/d4-autonomia-maestro` (solutions-estudio), sobre o `41522391`
(MCP v15 do D1). Sem merge, implantação, ativação, despesa, credencial ou ordem real. Nenhum arquivo do D1 alterado; nada aplicado
no banco real; nenhum agente desbloqueado. Tudo nesta pasta.

| Entrega | Documento |
|---|---|
| 1 Diagnóstico e solução da fila | `DIAGNOSTICO-FILA.md` |
| 2 Ciclo autônomo (revisto com o HML de 20/12 11h57) | `CICLO-AUTONOMO.md` |
| 3 Componentes, testes e caminho mínimo | `CAMINHO-MINIMO.md` |
| 3ª missão · 1–2 Confronto com o 51e61a1 do D1 | `COMPARACAO-V15.md` |
| 3ª missão · 3 Proposta v16 | `V16-PROPOSTA.md` + `v16/mcp-estudio-v16.patch` |
| 3ª missão · 4–6 D3 automático, laboratório do D8, recuperação | `NOTURNO-E-RECUPERACAO.md` |
| 3ª missão · 7 Impedimentos para a noite | `IMPEDIMENTOS-NOTURNOS.md` |

## Reproduzir (Postgres 16 descartável + Node 22, sem rede, nunca aponta para o banco real)
```
bash autonomia-d4/testes/rodar.sh
(cd autonomia-d4 && sha256sum -c SHA256SUMS)
```
Resultado em 20/12 (3ª missão): **61 testes, 61 passando** (28 de unidade/paridade/MCP, 4 de banco da fila, 7 de ciclo, 4 de
concorrência e volta, 6 de noite e recuperação, 8 da v16, 4 do laboratório do D8) e **13 de 13 mutações mortas** (+1 de controle viva).
O V-0/V-1 usa o commit `51e61a1` do D1 e o `d8.sh` o `a97f7e4` do D8 (solutions-tests ao lado); sem eles, esses testes são pulados.
