# Compatibilidade · SOL v15 (D7 2ffd268) × canal da Joana (D4 v4 9835cf8) × função estudio-joana (D8 360bc6a)

D8 · 20/12/2026. Tudo foi feito numa cópia descartável. Nenhum ramo do D7 ou do D4 foi alterado. Nada implantado.

## Montagem testada
- SOL v15: `claude/d7-etapa7-v14` 2ffd268.
- Junção com o ramo da Joana do D7 (`claude/d7-joana-estudio` 6048bed): só um merge local, não enviado.
- Encaixe do D8 trocado pela versão 3589450 (CV-1 do D3), com `D8C` atualizado no J-00.
- Servidor e laboratório do D8 em 3589450. A rota, o banco v4 e as ferramentas MCP são do D4 9835cf8.

## Resultado
| Prova | Resultado |
|---|---|
| Ida e volta da Joana na SOL v15 (`testes/joana/rodar-v4.sh` do D7, Postgres 16 descartável) | **13/13** (J-00…J-12) |
| Suítes da v15 com o ramo da Joana junto (`testes/etapa7/rodar.sh` + `sol-conta` com supabase.js 2.120.0) | **todas iguais à v15 sozinha**, 0 falhas (D6: 128 testes + 7 e2e; SOL: 84 testes) |
| Patch próprio do D8 (`sol-v14-canal-joana.patch`) | **não usar** na v15: o `index.html` do D7 já o contém |

Saídas: `../../../saidas/v15/`.

## Único conflito da junção (para o D7)
`paineis/estudio-visual.js` (arquivo do D7). Os dois lados só acrescentam, então a resolução é a soma:
- `PADROES` recebe `/^sol_aprovacao_v1:/` (da v15) e `/^sol_joana:/` (do ramo da Joana);
- `PRESERVAR` da v15 fica como está;
- o Sair apaga também `sessionStorage.sol_joana_vistos_v1`.

A diferença exata está em `resolucao-conflito-estudio-visual.diff`. O D8 não alterou o arquivo do D7: a resolução é só uma proposta para o D7 aplicar.

## Pendências de alinhamento (não são do D8)
- **D7:** juntar o ramo da Joana na v15 com essa resolução. Trocar a cópia do encaixe por D8 3589450 ou posterior (blob igual ao de 1c5d140), conforme CV-1.
- **D1 + D4:** MCP com o patch do D4 e a pasta `joana-estudio-d4/mcp/` no mesmo commit (impedimento 8 do D3). CV-2: exigir o papel `joana` em `estudio_responder`.
