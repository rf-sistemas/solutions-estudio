# Demanda nº 20 · Integração Joana × Estúdio × Maestro · D4

Ramo exclusivo `claude/d4-joana-estudio-maestro` do `rf-sistemas/solutions-estudio`, criado a partir do MCP de referência **51e61a1**. Pasta única `joana-estudio-d4/`.
Referências lidas: **D8** 0ccaff0 (plano integral), **SOL v10** ec0bc55 (tela e pts-hml v2.14), **MCP** 51e61a1, **D6** 4820b1a e **D7** 57d6a35.
**A entrega v16 (1e0fdff, ramo `claude/d4-autonomia-maestro`) não foi tocada**: nenhum commit naquele ramo; o patch opcional do MCP desta entrega aplica sobre a 51e61a1 e também por cima da v16, sem alterá-la.

Nada foi aplicado, implantado, publicado ou ativado. Sem credencial nova, sem API contratada, sem despesa. Dados 100% fictícios. Nenhum arquivo fora desta pasta foi alterado.

## Documentos
| Arquivo | Item da demanda |
|---|---|
| `ESTUDO-FLUXO-CONVERSA.md` | 1 · fluxo atual e como conectar a Joana |
| `CONTRATO-JOANA-ESTUDIO-1.0.md` | 7 · contrato com D8, D6 e D7 (e com a Joana) |
| `PRIMEIRA-UTILIZACAO-REAL.md` | 2 e 8 · limitações reais, dependências, roteiro da primeira utilização real |

## Código
| Arquivo | O que é | Item |
|---|---|---|
| `sql/d4_joana_estudio.sql` | schema `estudio_joana` + `public.estudio_joana(op,p)` (só service_role): protocolo, idempotência, retornos do Maestro, correção, Motor bloqueado, cadeia SHA-256 | 3, 4, 5, 6 |
| `sql/d4_joana_estudio_volta.sql` | volta | — |
| `nucleo/cliente-estudio.mjs` | cliente da tela: pedido_id gravado antes de enviar, segundo toque, retomar após recarregar; `escolherCanal` | 5, 6 |
| `rota/estudio-joana.ts` | rota HTTP; solicitante vem do login; lista fechada; não conhece o Motor | 2, 3 |
| `mcp/joana-estudio.ts` + `mcp/integracao-mcp.patch` | ferramentas opcionais da Joana (`estudio_caixa`, `estudio_pedido`, `estudio_responder`) | 2, 4 |
| `motor/guarda-motor.ts` + `motor/estudio-motor-guarda.patch` | o Motor pago só recebe com autorização explícita (protocolo autorizado pelo Renato, ou confirmação explícita do operador) | 6 |
| `demo/ciclo-completo.mjs` | demonstração do ciclo completo | 8 |

## Como rodar (Postgres 16 descartável, só socket local)
```
bash joana-estudio-d4/testes/rodar.sh       # 30 testes (banco, ciclo, componentes)
bash joana-estudio-d4/testes/mutacoes.sh    # 32 mutações (uma regra desligada por vez)
```
O banco de teste é montado com a cadeia **inteira** do `supabase/ORDEM.txt` (51e61a1), `pts_hml_joana_v2.sql`, as fixtures do D1 e a JANELA/2, sem alterar nenhum desses arquivos. Saídas em `evidencias/`.

## Volta
Nada foi aplicado. Para descartar: apagar o ramo `claude/d4-joana-estudio-maestro`. Se um dia o SQL for aplicado: `sql/d4_joana_estudio_volta.sql`.
