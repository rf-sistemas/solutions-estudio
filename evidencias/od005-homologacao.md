# Evidências — bateria de homologação OD 005 (12/12/2026)

Executada contra `pts-hml v1` e `mcp-estudio v2` no projeto solutions-estudio (lxotkjkthjviuectamtl), chamadas HTTP reais feitas de dentro do banco (pg_net); os tokens e chaves nunca saíram do Vault. Tabela de origem: `pts_hml._teste` + `net._http_response`.

| # | Caso | Esperado | Obtido |
|---|---|---|---|
| 1 | saúde do servidor | 200 | 200 |
| 2 | sem token | 401 | 401 |
| 3 | token inválido | 401 | 401 |
| 4 | corpo sem selo | 401 | 401 |
| 5 | selo adulterado | 401 | 401 |
| 6 | selo de outro emissor | 401 | 401 |
| 7 | R-PTS-11 peso ≠ nível | 422 | 422 |
| 8 | ambiente produção recusado | 422 | 422 |
| 9 | envelope fora do schema PTS 1.2 | 422 | 422 |
| 10 | IAP fora do escopo (projeto mr) | 403 | 403 |
| 11 | R-PTS-02 revisor = executor | 422 | 422 |
| 12 | cria tarefa A | 201 | 201 |
| 13 | reenvio idêntico (idempotente) | 409 | 409 |
| 14 | mesma chave, outro conteúdo | 409 | 409 |
| 15 | concorrência: seq 3 corpo X | um 201 / um 409 | 409 |
| 16 | concorrência: seq 3 corpo Y | um 201 / um 409 | 201 |
| 17 | seq pulado | 409 | 409 |
| 18 | (corrida, refeito no 19) | — | 409 |
| 19 | IAP tentando agir como motor-solutions | 403 | 403 |
| 20 | relógio fora da janela de 15 min | 422 | 422 |
| 21 | transição inexistente | 422 | 422 |
| 22 | motor entrega (executada) | 201 | 201 |
| 23 | caixa da IAP recebe 'auditar' | 200 | 200 |
| 24 | IAP inicia teste | 201 | 201 |
| 25 | R-PTS-10 auditoria sem suíte | 422 | 422 |
| 26 | executor testando a própria entrega | 403 | 403 |
| 27 | IAP reprova → devolução automática ao executor | 201 | 201 |
| 28 | agente marcando item de outro agente | 404 | 404 |
| 29 | IAP confirma recebimento | 200 | 200 |
| 30 | caixa do Estúdio recebe 'corrigir' com as falhas | 200 | 200 |
| 31 | motor corrige (tentativa 2) | 201 | 201 |
| 32 | arquivo com sha divergente | 422 | 422 |
| 33 | arquivo: relatório da auditoria guardado | 201 | 201 |
| 34 | motor entrega de novo | 201 | 201 |
| 35 | IAP inicia novo teste | 201 | 201 |
| 36 | R-PTS-03 aprovação sem teste aprovado | 422 | 422 |
| 37 | auditoria independente aprova com suíte | 201 | 201 |
| 38 | evidência registrada | 201 | 201 |
| 39 | IAP envia para aprovação → decisão do Renato | 201 | 201 |
| 40 | R-PTS-01 agente tenta aprovar | 403 | 403 |
| 41 | IAP cria tarefa B | 201 | 201 |
| 42 | Estúdio cria tarefa C | 201 | 201 |
| 43 | B: 3 reprovações → 2 devoluções e parada em erro + decisão | ok | ok |
| 44 | C: custo US$ 2,50 > teto → decisão | 201 | 201 |
| 45 | histórico imutável (update/delete/truncate bloqueados) | bloqueado | bloqueado |
| 46 | decisão 'liberar nova tentativa' | 201 | 201 |
| 47 | decisão repetida | 409 | 409 |
| 48 | auditoria lê tarefa A com cadeia de hash | 200 | 200 |
| 49 | tarefa no projeto mr | 201 | 201 |
| 50 | rota desconhecida | 404 | 404 |
| 51 | IAP não enxerga tarefa do projeto mr | 404 | 404 |
| 52 | REST público não expõe pts_hml | 406 | 406 |
| 53 | RPC público não alcança registrar_evento | 406 | 406 |
| 54 | mcp-estudio v2 saúde | 200 | 200 |
| 55 | mcp-estudio v2 sem login | 401 | 401 |
| 56 | mcp-estudio v2 metadados OAuth | 200 | 200 |

**Resultado: 56 casos, 0 falhas.** Cadeia de hash conferida nas tarefas A (14 eventos), B (20) e C (3): `cadeia_ok = true`, `seq_continua = true`.

Ponte da Joana testada no banco (`pts_hml_joana`): criou e distribuiu `TSK-20261212-919CS6` (envelope válido no schema PTS 1.2 pelo ajv), recusou revisor = executor e projeto `mr`; anon e authenticated sem permissão de execução.
