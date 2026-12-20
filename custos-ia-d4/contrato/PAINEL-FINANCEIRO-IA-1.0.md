# Contrato de dados PAINEL-FINANCEIRO-IA/1.0 (item 9 da Demanda 20)

Só dados. Nenhuma tela foi feita. Quem lê: o futuro painel financeiro do Solutions (tela do D6/D7) e o MCP da Joana (só leitura).
Fonte: `custos_ia.painel(ini, fim)` no banco (proposta) ou `montarPainel()` no protótipo. Validação: `validarPainel()`.
A função SQL proposta já entrega `totais`, `por_dimensao`, `alertas`, `travas`, `economia` e `integridade`; `limites` e
`autorizacoes` entram na aplicação (fase F4), hoje só no protótipo.
Exemplo completo e fictício: `exemplo-painel-financeiro-ia-1.0.json` (5 funcionários, 1 dia).

## Regras gerais
- Dinheiro em **inteiros de micro-real** (`*_micro`; R$ 1,00 = 1.000.000). O painel divide por 10⁶ para exibir. Nunca float.
- Datas `AAAA-MM-DD` no fuso `America/Bahia`. `gerado_em` em ISO-8601 UTC.
- `total_brl_micro = brl_micro (API) + energia_brl_micro + infra_brl_micro`, sempre.
- Em cada `por_dimensao.<d>`, a soma de `total_brl_micro` é igual a `totais.total_brl_micro` (o validador confere).
- Versão: campo novo opcional não muda a versão (1.x); mudança de significado ou remoção = 2.0.

## Campos

| Campo | Tipo | Conteúdo |
|---|---|---|
| `formato` | texto | `PAINEL-FINANCEIRO-IA/1.0` |
| `gerado_em` | data-hora | quando foi montado |
| `periodo` | `{ini, fim, fuso}` | recorte pedido |
| `moeda`, `cambio_usd_brl` | texto, número | `BRL`; PTAX usada (null se não houver) |
| `totais` | objeto | `chamadas, tokens_entrada, tokens_saida, usd_micro, brl_micro, energia_brl_micro, infra_brl_micro, total_brl_micro` |
| `por_dimensao` | objeto | uma lista para cada: `ia, funcionario, projeto, cliente, demanda, ordem, dia, mes`. Item: `{valor, chamadas, tokens…, usd_micro, brl_micro, energia_brl_micro, infra_brl_micro, total_brl_micro}`, do maior para o menor |
| `limites` | lista | por regra e chave: `{regra, dimensao, chave, periodo, periodo_ref, limite_micro, gasto_micro, reservado_micro, saldo_micro, travada, uso_pct}` |
| `alertas` | lista | `{tipo: aviso\|limite_atingido\|bloqueio\|estouro_trava\|destravada, regra, chave, periodo_ref, limiar, gasto_micro, limite_micro, em}` |
| `travas` | lista | regras travadas por estouro, aguardando o Renato: `{regra, chave, desde, motivo}` |
| `autorizacoes` | lista | `{id, funcionarios, projetos, modelos, finalidade, teto_brl_micro, gasto_brl_micro, valida_ate, situacao: vigente\|vencida\|revogada}` |
| `economia` | objeto | `estimada_micro, comprovada_micro, evitado_estimado_micro, evitado_comprovado_micro, custo_local_micro, falhas_locais_micro, execucoes_locais, comprovadas, por_mes` |
| `integridade` | objeto | `livro_ok` (cadeia SHA-256 conferida), `linhas`, `ultimo_hash` |

## O que a tela deve mostrar (orientação, não tela)
Gasto do dia/mês com a barra do limite; quem mais gastou (funcionário, projeto, cliente); alertas e travas no topo, com o botão
"destravar" levando à assinatura do Renato; autorizações vigentes com saldo; economia **estimada e comprovada lado a lado**;
selo de integridade do livro.
