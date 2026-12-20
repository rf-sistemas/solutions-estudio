# D4 · DEV102 (segunda, terceira e quarta missões) — Autonomia operacional da Joana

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
| 4ª missão · 1–5, 9 Parecer D3 0316ba8: matriz H-1..H-6 e V-1..V-6 | `MATRIZ-PARECER-D3.md` |
| 4ª missão · 6, 8 Canal por API × canal direto; fim da janela | `CANAIS-E-AUTORIZACAO.md` |
| 4ª missão · 7 Disparador periódico da Joana (para o D1) | `DISPARADOR-JOANA.md` + `coordenacao/disparador.mjs` |

## Reproduzir (Postgres 16 descartável + Node 22, sem rede, nunca aponta para o banco real)
```
bash autonomia-d4/testes/rodar.sh
(cd autonomia-d4 && sha256sum -c SHA256SUMS)
```
Resultado em 20/12 (4ª missão): **100 verificações, 100 passando** — 77 testes Node (unidade, MCP, disparador, ciclo, noite e recuperação,
v16, H-2/H-3/E/CD/V-5 no banco, laboratório do D8) e 23 verificações em shell (fila no banco, concorrência real X-1..X-5 com 3 contraprovas,
H3-X, H-4, v16) — e **20 de 20 mutações mortas** (+1 de controle viva). Saída: `evidencias/saida-rodar-4a-missao.txt`.
Usa, sem copiar, o `51e61a1` do D1 e, do solutions-tests ao lado, o `a97f7e4` do D8 e o canal direto do D1 `a8c8798`; sem eles, esses testes são pulados.
