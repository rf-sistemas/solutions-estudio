# Integração D4 + D1 — versão de LABORATÓRIO (nada aplicado no HML)

Ramo `claude/d4-integracao-d1` = coordenação do D4 @a3dfc04 + custódia e estados do D1 @93cb811. Os arquivos de `custodia/` são os do D1, sem alteração.

**A versão só fecha com um ajuste do D1.** O corpo assinado passou a levar o número do ato (`ato=N`, correção N-2). A entrega do D1 foi feita sobre a 4dad3b9, anterior a isso, e o conferidor dele recusa toda autorização nova: "corpo fora do formato COORDENA/1". O ajuste está pronto em `proposta-d1/ajuste-custodia-atos.patch`. Os testes o aplicam só numa cópia temporária.

## Quem é dono de quê

| Item | Dono | Onde |
|---|---|---|
| Regra dos fatos de cada estado (única) | D1 | `custodia/sql/d1_custodia_estados.sql`, `d1_fato_estado` |
| Conferidor e listagem da custódia | D1 | `custodia/conferir.mjs`, `d1_custodia_extra` |
| Fonte da listagem | D4 | `d4_co_custodia` |
| Trava em qualquer gravação de estado (P-9) | D4, chamando a regra do D1 | `sql/d4_c8_registro.sql`, `d4_c8_trava` |
| Registro automático | D4, sem regra própria | `d4_c8_registrar`, chamado pelo coordenador a cada rodada |

`sql/d4_c8_registro.sql` é a proposta do D1 adotada sem mudar o código. Foram retiradas as propostas do D4 `c8_estados_pts.sql`, `c9_rt4_custodia.sql`, `conferidor-rt4-c9.patch` e `decisao-segura-d4/proposta-conferidor/conferir.patch`.

## O ajuste pedido ao D1

`git apply coordenacao-d4/proposta-d1/ajuste-custodia-atos.patch`, na raiz.

1. **Obrigatório:** `RE_COORDENA` aceita `ato=N`. O corpo antigo, sem ato, continua aceito.
2. **Obrigatório:** as três funções do D1 deixam de ser executáveis pela `service_role`. No Supabase ela ganha esse direito por padrão (teste CO-23).
3. **Para a custódia enxergar a suspensão:** a listagem leva `suspensoes` e `custos`, que `d4_co_custodia` já devolve. O conferidor acusa ato faltando, ordem ou custo com a proposta suspensa, custo além do assinado, e ato ou hora diferentes do corpo assinado.

Com o ajuste, os testes do próprio D1 seguem inteiros: portão 11/11, R 6/6, K 5/5 e volta idêntica.

## Ordem de aplicação

1. `decisao-segura-d4/sql/d4_decisao_segura.sql`
2. SQL da coordenação (ver [LEIA-ME.md](LEIA-ME.md))
3. `custodia/sql/d1_custodia_estados.sql`, já ajustado
4. `sql/d4_c8_registro.sql`

Volta na ordem inversa.

## Limites que restam (`testes/limites.test.mjs`)

| Caso | Quem consegue | O que barra na hora | Quem acusa depois |
|---|---|---|---|
| LM-02: apagar a **última** suspensão, contornando os gatilhos | administrador do banco | nada | só o aviso já enviado à conversa |
| LM-03: a mesma fraude com ato assinado depois | administrador do banco | banco e coordenador | custódia |
| LM-04: autorização falsa depois da suspensão | quem tem a chave de serviço | o coordenador; a porta direta emite | custódia |
| LM-05 (RJ-11): complemento falso | quem tem a chave de serviço | o coordenador; a porta direta aciona | custódia |

Sem registro falso, a porta direta recusa proposta suspensa (LM-01) e não passa do que foi assinado (LM-06). O reacionamento da própria Central também passa só pela trava do banco. O banco não confere ECDSA; fechar LM-04 e LM-05 na hora exigiria isso no banco ou na função da porta.

## Testes

| Suíte | Resultado |
|---|---|
| D3 5db61c5, 21 testes sem mudar: `testes/d3.sh d1` | 21/21; com a custódia do D1 sem o ajuste, 18/21 (DI-03, DK-01, DK-04) |
| Coordenação: `testes/rodar.sh` | 46/46 |
| Limites: `ARQ=limites testes/rodar.sh` | 6/6 |
| D3 RJ ajustado | 21/22 (RJ-11 = LM-05) |
| D3 CJ ajustado, na versão integrada | 22/24: CJ-21 é incompatível (trocado pelo DI-03); CJ-20 registra à mão o que o coordenador já registrou (coberto por DI-01 e CO-45) |
| Decisão segura, com o conferidor oficial | 102/102, portão 11/11, PTS e disputas 8/8, reversão completa |
| Defeitos plantados na integração | 11/11 |
| Defeitos plantados da decisão segura que dependem da custódia (grupos G) | 27/27, e o controle passa |

Os outros defeitos plantados e a regressão do canal e do acionamento não foram repetidos: o código que eles exercitam não mudou desde a3dfc04.

Saídas em `evidencias/integracao-d1.txt`.
