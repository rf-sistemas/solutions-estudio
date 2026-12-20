# Demanda nº 20 · Integração Joana × Estúdio × Maestro · D4 — 2ª missão

Ramo exclusivo `claude/d4-joana-estudio-maestro` do `rf-sistemas/solutions-estudio` (base 51e61a1). Pasta única `joana-estudio-d4/`.
1ª missão: c047563. **2ª missão (este commit):** resolve o parecer independente do D5 (@a6a8300, achados A-1 a A-16) e compatibiliza com
a candidata **v16 do D1 (e68da73)**, a **SOL v11** (`main` 418354e, painéis do D7 9e17175), o **D6 e94c52e** e o **D8 2bace24** (`sol.canal-joana/1`).
Entregas posteriores conferidas antes de desenvolver; nenhuma sobreposição: o D4 não mexe em tela (D8), aprovação visual (D6), painéis (D7)
nem no MCP/Central (D1) — só entrega módulos e patches **não aplicados**. **A v16 do D4 (1e0fdff) não foi tocada.**

Nada foi aplicado, implantado, publicado ou ativado. Sem credencial nova, sem API contratada, sem despesa. Dados 100% fictícios.
Nenhum arquivo fora desta pasta foi alterado.

## Documentos
| Arquivo | Conteúdo |
|---|---|
| `RESOLUCAO-ACHADOS-D5.md` | matriz A-1…A-16: o que mudou, onde e qual teste prova |
| `CONTRATO-JOANA-ESTUDIO-2.0.md` | contrato com D8 (adaptador `sol.canal-joana/1`), D6 (imagem marcada/áudio), D7 (painéis), D1 (MCP v16) e a DDL de membros |
| `PRIMEIRA-UTILIZACAO-ASSISTIDA.md` | roteiro mínimo da primeira utilização assistida pelo Renato, limitações reais e dependências |
| `ESTUDO-FLUXO-CONVERSA.md` | (1ª missão) fluxo atual da conversa do Estúdio |

## Código
| Arquivo | O que é |
|---|---|
| `sql/d4_joana_estudio.sql` (+ `_volta.sql`) | schema `estudio_joana` + `public.estudio_joana(op,p)` (só service_role): protocolo, apelidos, membros com papel, vínculo explícito, hora de origem, anexos, trabalho do D8, Motor por autorização individual/limitada/rastreável, caixa incremental, cadeia SHA-256 |
| `nucleo/cliente-estudio.mjs` | cliente da tela: fila de pendentes por projeto, segundo toque, `repetir`, anexos, trabalho, `escolherCanal` |
| `rota/estudio-joana.ts` | rota HTTP: solicitante do login, lista fechada, upload de anexos (membro antes de gravar, tipo pelo conteúdo, SHA-256 do servidor) |
| `adaptador/canal-joana-d4.mjs` | adaptador real do D8 (`estado`/`enviar`/`novidades` + `ligarTrabalho`), `deMensagemD6` e `dePedidoCapturaD6` (captura do D6 1922bd5: print, recorte marcado, áudio) |
| `mcp/joana-estudio.ts` + `mcp/integracao-mcp-v16-5e13325.patch` | ferramentas da Joana: caixa, pedido, responder, **encaminhar**, **anexo** — patch para a v16 5e13325 (o antigo `integracao-mcp-v16.patch` é para e68da73) |
| `motor/guarda-motor.ts` + `motor/estudio-motor-guarda-{sol-v11,ec0bc55}.patch` | Motor pago bloqueado por padrão; só protocolo + autorização do Renato consumida no banco |
| `demo/ciclo-completo.mjs` | ciclo completo, do pedido à devolução ao solicitante |

## Como rodar (Postgres 16 descartável, só socket local)
```
bash joana-estudio-d4/testes/rodar.sh       # rodada 1 no d4 (51e61a1) + rodadas 2 e 3 das suítes de banco no d4v16 e d4v16sem (v16 5e13325, com e sem d4_ordem_unica)
bash joana-estudio-d4/testes/mutacoes.sh    # mutações numa cópia temporária, Postgres próprio (porta 55630)
D4_EVIDENCIAS=1 bash joana-estudio-d4/testes/rodar.sh   # só assim grava evidencias/saida-ciclo*.txt
```
O commit 5e13325 (`git fetch origin claude/d1-v16-prot`) ou, na falta, e68da73 precisa estar no clone; sem eles as rodadas v16 são puladas.
`compat.test.mjs` precisa de d65ff96 (D8) e 1922bd5 (D6) no clone; sem eles X01/X02 são pulados.
Suítes: `banco` (17), `novos` (10), `contraprovas` (15, cenários L01–L15 do D5), `componentes` (23), `compat` (2: D8 e D6 reais), `ciclo` (3: base, v16, v16 sem gatilho).
Complemento de compatibilidade: `COMPLEMENTO-COMPATIBILIDADE.md`; implantação e reversão: `IMPLANTACAO-E-REVERSAO.md`.

## Volta
Nada foi aplicado. Para descartar: apagar o ramo. Se um dia o SQL for aplicado: `sql/d4_joana_estudio_volta.sql`; patches: `git apply -R`.
