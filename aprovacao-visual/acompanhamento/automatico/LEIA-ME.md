# automatico/: Resumo da Joana sem cópia manual (D6, 21/12/2026). PROPOSTA, NÃO LIGADA

Leia primeiro `CONTRATO-RESUMO-AUTOMATICO.md`.

| Arquivo | O que é |
|---|---|
| `mudancas.js` | detecta mudanças (início, conclusão, impedimento, disponível) com chave determinística e travas T1–T7; `paraAlerta` monta a linha de `pts_hml.alertas` |
| `ciclo.js` | ler → montar → detectar → registrar (portas injetadas); falha ou leitura velha = nada grava, cursor parado |
| `mcp/acompanhamento.ts` | ferramenta `acompanhamento_resumo` (só leitura) para o MCP da Joana; proposta ao D1 |
| `mcp/avisos-com-acompanhamento.ts`, `mcp/proposta-d1-avisos.diff` | `avisos.ts` do D1 (B9) com os 4 tipos `dev_*` (diff contra 5301294) |
| `sql/acompanhamento-alertas.sql` | `pts_hml.acompanhamento_registrar(p jsonb)`, só service_role, grava em `pts_hml.alertas` (sem tabela nova) |
| `sql/proposta-d1-avisos-acompanhamento.sql` / `.diff` | B9 do D1 + resumos fixos e campo `acompanhamento` validado |
| `sql/ensaiar-sql.sh`, `sql/teste-sql.sql` | ensaio em Postgres 16 **descartável** (A01–A16) |
| `teste/automatico.test.mjs`, `teste/mutacoes-automatico.mjs` | testes U01–U13 e contraprova por mutação |

Rodar (de `aprovacao-visual/acompanhamento/`):
```
node --test automatico/teste/automatico.test.mjs
node automatico/teste/mutacoes-automatico.mjs
bash automatico/sql/ensaiar-sql.sh        # precisa de Postgres 16 local; apaga a pasta temporária no fim
```
