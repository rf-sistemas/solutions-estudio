# D8 · integração D1 × D4 × D7 em laboratório (21/12/2026)

O resultado está em `INCOMPATIBILIDADES-E-CORRECOES.md`.

## Rodar (da raiz do solutions-estudio)

```
bash estudio-integrado/canal-d4/integracao-d1d4d7/bin/rodar-integrado.sh [pasta-de-saida]
D4_PAGINA=v54 bash …/rodar-integrado.sh …                     # a página carrega os arquivos do D4 v5.4
D8_ENCAIXE=novo D4_PAGINA=v54 bash …/rodar-integrado.sh …     # e o encaixe do D8 com a C-7
D8_FILTRO="I-0[67]" bash …/rodar-integrado.sh …               # só alguns cenários
D8_ENCAIXE_ARQ=<encaixe de outro ramo> D8_ENCAIXE=novo D8_TESTE=rc2-encaixe bash …/rodar-integrado.sh …   # Joana RC2: ver ACEITE-RC2-D8.md
D8_PAGINA_D4_RAIZ=<checkout> …                                  # os /joana-estudio-d4/* da página vêm desse checkout (ensaio R-4)
```

- O script monta worktrees dos commits fixados:
  - D1 `ebefe36`, D4 `c7ad67c`, D7 `ee266bf`;
  - o apoio do D1 no solutions-tests `9861c06`, que precisa do clone em `../solutions-tests` ou em `T_REPO`.
- Sobe um Postgres 16 descartável, só com socket local, e instala o `pg` num diretório temporário.
- Usa o Chromium pré-instalado (Playwright).
- Nada sai da máquina.

## Arquivos

| Arquivo | O que é |
|---|---|
| `bin/banco-integrado.sh` | banco D4 v5.4 mais a Joana integral do D1 (v1, implantado, v1.1). O que for simulado só no laboratório está marcado |
| `bin/rodar-integrado.sh` | worktrees, banco, ordem inversa e testes |
| `lab-integrado.mjs` | página, rota, função do D1 (modelo simulado), Realtime de teste e Joana pelo MCP do D4 |
| `teste/integrado.test.mjs` | I-01 a I-12 |
| `correcoes/` | C-1 a C-6, propostas aos donos. C-3 e C-3b são aplicadas no laboratório; as outras são texto |
| `../encaixe-sol/sol-canal-joana.js` | C-7, aplicada (reenvio automático) |

## Saídas

Ficam em `estudio-integrado/saidas/integracao-d1d4d7/<variante>/`:
- `banco.txt`
- `testes-*.txt`
- `observado-*.json`: o que cada cenário viu (seqs, medições, tela durante a queda).
