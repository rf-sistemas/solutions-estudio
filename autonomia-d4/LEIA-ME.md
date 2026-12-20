# D4 · DEV102 (segunda missão) — Autonomia operacional da Joana

Desenvolvedor 4 · 20/12/2026 · coordenação: Joana. Ramo `claude/d4-autonomia-maestro` (solutions-estudio), sobre o `41522391`
(MCP v15 do D1). Sem merge, implantação, ativação, despesa, credencial ou ordem real. Nenhum arquivo do D1 alterado; nada aplicado
no banco real; nenhum agente desbloqueado. Tudo nesta pasta.

| Entrega | Documento |
|---|---|
| 1 Diagnóstico e solução da fila | `DIAGNOSTICO-FILA.md` |
| 2 Ciclo autônomo (revisto com o HML de 20/12 11h57) | `CICLO-AUTONOMO.md` |
| 3 Componentes, testes e caminho mínimo | `CAMINHO-MINIMO.md` |

## Reproduzir (Postgres 16 descartável + Node 22, sem rede, nunca aponta para o banco real)
```
bash autonomia-d4/testes/rodar.sh
(cd autonomia-d4 && sha256sum -c SHA256SUMS)
```
Resultado em 20/12: **42 testes, 42 passando** (27 de unidade/paridade/MCP, 7 de ciclo, 4 de banco da fila, 4 de concorrência e volta)
e **10 de 10 mutações mortas** (+1 de controle viva).
