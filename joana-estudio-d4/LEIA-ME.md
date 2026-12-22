# Demanda nº 20 · Integração Joana × Estúdio × Maestro · D4 — v4, segurança final do canal (sobre a 3ª missão be0b5be)

**v5.5 (ajuste prioritário da Joana, ramo `claude/d4-v55-ajuste-joana`):** confirmação técnica só no registro interno (nada
automático na conversa); texto da Joana sem protocolo, registro nem auditoria na tela (cadeia intacta); anexo vinculado a cada mensagem
(recuperação com anexo); compatível com a Joana rápida/integral do D1 (ebefe36) e o PR 19 do D7 (ee266bf); nenhuma mensagem perdida ou
respondida duas vezes. Ver `V55-AJUSTE-JOANA.md`.
**Complemento C-3c (ramo `claude/d4-v55-c3c`):** resposta vinculada (`responde_a`) encerra só a mensagem correspondente; validado com a
Joana integral v1.5 do D1 (2220afa): fora de ordem, três consecutivas, simultâneas, recuperação, mesmo anexo.

**v5.4 (sessões manuais, tela e recuperação, ramo `claude/d4-v54-sessoes-recuperacao`; V-1b/FS-6 no ramo `claude/d4-v1b-fs6`):**
contrato SESSAO-MANUAL/1 do D6 (6dff85a) reconhecido no canal com o leitor literal do D6; caixa de saída e cliente das rotas de sessões
do D1 (o D1 ainda não tem esse lado); a conversa distingue recebimento técnico de resposta definitiva; recuperação das mensagens entregues
sem tratamento; trava ENTREGA revalidada no D1 040253f. Ver `V54-SESSOES-E-RECUPERACAO.md`.

**v5.3 (integração ao recebimento automático v0.2 ORIGINAL do D1, ramo `claude/d4-integracao-recebimento-d1`):** o canal usa o
v0.2 do D1 (f3e6a01) como está, só lendo; confirmação técnica de recebimento separada da resposta da Joana (uma por mensagem); fonte de
leitura do D5 `public.estudio_joana_monitor` (`estudio_joana.monitor/1`: validade da assinatura, agenda, última execução bem-sucedida,
última verificação); validação da trava SQL original do D1 (63a50e3) com achados F-1, F-2, F-4 e a paridade do leitor M-1 corrigida.
Ver `INTEGRACAO-RECEBIMENTO-V02.md`.

**v5.2 (recebimento automático, ramo `claude/d4-recebimento-joana`):** prepara o canal para o recebimento automático v0.2 do D1
(não encontrado nos repositórios): caixa por mensagem sem cursor, reserva e reentrega, resposta única por mensagem (`responde_a`),
contexto do pedido, situação recebidas/respondidas/pendentes, uma tarefa por pedido e tempos. Contrato novo `estudio_joana.recebimento/1`;
`estudio_joana/4` e a guarda do Motor sem mudança. Ver `RECEBIMENTO-AUTOMATICO.md` e `recebimento/recebedor-joana.mjs`.

**v5.1 (conferência do 4040970):** CV-2 (só o login próprio da Joana responde e encaminha), I-1 do D5 (só o service_role, com
conferência que aborta a aplicação) e I-2 (aprovações isoladas por projeto, revisão e demanda), com contraprovas sobre o SQL do 4040970,
e a evolução segura da v4 implantada para a v5.1, com volta sem perda de dado (`CONFERENCIA-4040970.md`, `evolucao-v4-v5/`).

**v5 (etapa 8, aprovada pelo Renato):** INT-1 (hash do D6 = SHA-256 dos bytes), C-2 (histórico de aprovações validado e assinado pelo
servidor), uma conversa por demanda, guarda do Maestro (428/409) e teste integrado com o código real do D6 39ef4ca e do D7 280c991.
Motor e controles de custo sem mudança. Ver `ETAPA8-INTEGRACAO.md`.

**v4 (segurança final do canal):** resolve o parecer D3 966e5eb (N-1, N-2, V-1, B-1) e, no lado do D4, o D5 1dacd07 (G-3, G-5, G-10).
Prepara AUTORIZA-IA/1 sem a gestão financeira. Decisão da coordenação: **Motor Claude e chaves preservados** (o passo "retirar a chave"
saiu do roteiro). Ver `SEGURANCA-FINAL-CANAL.md` (o delta para auditoria) e `pacote-1a-utilizacao/ROTEIRO.md` (roteiro novo).

Ramo exclusivo `claude/d4-joana-estudio-maestro` do `rf-sistemas/solutions-estudio` (base 51e61a1). Pasta única `joana-estudio-d4/`.
1ª missão: c047563. **2ª missão (este commit):** resolve o parecer independente do D5 (@a6a8300, achados A-1 a A-16) e compatibiliza com
a candidata **v16 do D1 (e68da73)**, a **SOL v11** (`main` 418354e, painéis do D7 9e17175), o **D6 e94c52e** e o **D8 2bace24** (`sol.canal-joana/1`).
Entregas posteriores conferidas antes de desenvolver; nenhuma sobreposição: o D4 não mexe em tela (D8), aprovação visual (D6), painéis (D7)
nem no MCP/Central (D1) — só entrega módulos e patches **não aplicados**. **A v16 do D4 (1e0fdff) não foi tocada.**

**3ª missão:** resolve o parecer D3 0281c11 (I-1, I-3, M-1..M-4, B-1, B-2; B-3 proposto e implementado como ciência) e traz o
**pacote único da 1ª utilização assistida** (`pacote-1a-utilizacao/ROTEIRO.md`). Ver `TERCEIRA-MISSAO-RESOLUCAO.md`. Conferida a SOL v12 do D7 (main 96b1317).

Nada foi aplicado, implantado, publicado ou ativado. Sem credencial nova, sem API contratada, sem despesa. Dados 100% fictícios.
Nenhum arquivo fora desta pasta foi alterado.

## Documentos
| Arquivo | Conteúdo |
|---|---|
| `V55-AJUSTE-JOANA.md` | **v5.5:** ajuste prioritário da Joana (5 itens), achados para D1/D5/D7, evidências |
| `V54-SESSOES-E-RECUPERACAO.md` | **v5.4:** V-1b/FS-6 (outro ramo), SESSAO-MANUAL/1, sessões ao D1, tela técnico × definitiva, recuperação, trava do D1 040253f |
| `INTEGRACAO-RECEBIMENTO-V02.md` | **v5.3:** integração ao v0.2 original do D1, confirmação técnica, monitor do D5 e validação da trava ENTREGA do D1 |
| `RECEBIMENTO-AUTOMATICO.md` | **v5.2:** pacote de integração do recebimento automático (6 pontos, operações, MCP, recebedor, aplicação) |
| `CONFERENCIA-4040970.md` | **v5.1:** CV-2, I-1 (D5), I-2 — conferência, correção, contraprovas; evolução v4 → v5.1 e volta |
| `evolucao-v4-v5/` | roteiro da evolução, conferências antes/depois (só SELECT); volta em `sql/d4_joana_estudio_volta_v5_para_v4.sql` |
| `ETAPA8-INTEGRACAO.md` | **v5 (etapa 8):** INT-1, C-2, uma conversa por demanda, guarda do Maestro, teste integrado D6/D7 |
| `SEGURANCA-FINAL-CANAL.md` | **v4:** N-1, N-2, V-1, B-1 (D3 966e5eb), G-3/G-5/G-10 (D5 1dacd07, lado D4), AUTORIZA-IA/1, roteiro sem retirar chaves, defeito do harness de mutações |
| `TERCEIRA-MISSAO-RESOLUCAO.md` | **3ª missão:** I-1..I-5, M-1..M-4, B-1..B-4 do D3 0281c11, SOL v12, ordem de implantação, testes |
| `pacote-1a-utilizacao/` | **pacote único** da 1ª utilização assistida: roteiro, SQL, bucket, cadastro, wrapper do Motor, encerramento, volta, MANIFESTO.sha256 |
| `RESOLUCAO-ACHADOS-D5.md` | matriz A-1…A-16: o que mudou, onde e qual teste prova |
| `CONTRATO-JOANA-ESTUDIO-2.0.md` | contrato com D8 (adaptador `sol.canal-joana/1`), D6 (imagem marcada/áudio), D7 (painéis), D1 (MCP v16) e a DDL de membros |
| `PRIMEIRA-UTILIZACAO-ASSISTIDA.md` | (2ª missão; **substituído** por `pacote-1a-utilizacao/ROTEIRO.md`) |
| `ESTUDO-FLUXO-CONVERSA.md` | (1ª missão) fluxo atual da conversa do Estúdio |

## Código
| Arquivo | O que é |
|---|---|
| `sql/d4_joana_estudio.sql` (+ `_volta.sql`) | schema `estudio_joana` + `public.estudio_joana(op,p)` (só service_role): protocolo, apelidos, membros com papel, vínculo explícito, hora de origem, anexos, trabalho do D8, Motor por autorização individual/limitada/rastreável, caixa incremental, cadeia SHA-256 |
| `nucleo/cliente-estudio.mjs` | cliente da tela: fila de pendentes por projeto, segundo toque, `repetir`, anexos, trabalho, `escolherCanal` |
| `rota/estudio-joana.ts` | rota HTTP: solicitante do login, lista fechada, upload de anexos (membro antes de gravar, tipo pelo conteúdo, SHA-256 do servidor) |
| `adaptador/canal-joana-d4.mjs` | adaptador real do D8 (`estado`/`enviar`/`novidades` + `ligarTrabalho`), `deMensagemD6` e `dePedidoCapturaD6` (captura do D6 1922bd5: print, recorte marcado, áudio) |
| `mcp/joana-estudio.ts` + `mcp/integracao-mcp-v16-5e13325.patch` | ferramentas da Joana: caixa, pedido, responder, **encaminhar**, **anexo** — patch para a v16 5e13325 (o antigo `integracao-mcp-v16.patch` é para e68da73) |
| `motor/guarda-motor.ts` + `implantacao/estudio-motor/` | guarda v4: Motor bloqueado por padrão; passkey do Renato conferida com a chave fixada (custódia) antes de consumir; limites pelo corpo assinado (N-2); `continuar` guardado (N-1); mesmo uso não repete (G-5). `implantacao/estudio-motor/index.ts` = implantado 59075ff + 8 linhas |
| `rota/conferir-cadastro.ts` | **v4 (B-1):** a rota confere a passkey de todas as linhas de cadastro da pessoa com a chave fixada (falha fechada) |
| `assinatura/` | **v4:** tela de assinatura do Renato (cadastro, ciência, Motor Claude por pedido e texto) + `corpos.mjs`; NÃO publicada |
| `demo/ciclo-completo.mjs` | ciclo completo, do pedido à devolução ao solicitante |

## Como rodar (Postgres 16 descartável, só socket local)
```
bash joana-estudio-d4/testes/rodar.sh       # rodada 1 no d4 (51e61a1) + rodadas 2 e 3 das suítes de banco no d4v16 e d4v16sem (v16 5e13325, com e sem d4_ordem_unica)
bash joana-estudio-d4/testes/mutacoes.sh    # mutações numa cópia temporária, Postgres próprio (porta 55630)
D4_EVIDENCIAS=1 bash joana-estudio-d4/testes/rodar.sh   # só assim grava evidencias/saida-ciclo*.txt
```
O commit 5e13325 (`git fetch origin claude/d1-v16-prot`) ou, na falta, e68da73 precisa estar no clone; sem eles as rodadas v16 são puladas.
`compat.test.mjs` precisa de d65ff96 (D8) e 1922bd5 (D6) no clone; sem eles X01/X02 são pulados.
Suítes: `banco` (17), `novos` (10), `contraprovas` (15, cenários L01–L15 do D5), `terceira` (8: T01–T08, achados do D3 0281c11), `quarta` (12: Q01–Q12, v4; total v4 = 214/214 nos 3 bancos; mutações 113/113 com 2 controles vivos), `componentes` (23), `compat` (2: D8 e D6 reais), `ciclo` (3: base, v16, v16 sem gatilho).
O cadastro fictício entra depois da proposta (v4: `testes/apoio/acessos-ficticios.mjs`, ASSINADO pela passkey fictícia de teste, determinística): sem ele ninguém entra (I-3, B-1).
Complemento de compatibilidade: `COMPLEMENTO-COMPATIBILIDADE.md`; implantação e reversão: `IMPLANTACAO-E-REVERSAO.md`.

## Volta
Nada foi aplicado. Para descartar: apagar o ramo. Se um dia o SQL for aplicado: `sql/d4_joana_estudio_volta.sql`; patches: `git apply -R`.
