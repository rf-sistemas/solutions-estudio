# Guardas PN-05b e PN-10 da Central — D1 (correção S-1 a S-4 do parecer D5 sobre 6a17111)

LABORATÓRIO. Nada aplicado no HML, nada implantado, sem despesas. Não toca D6, D7, D8, v29, S20, C-8 nem as guardas existentes.

## Correção do S-4 sobre 892f546 (ORD-20261225-E8WRYD7Z) — só a PN-05b
**Defeito (reproduzido, GS-16):** X fica 21 min sem sessão e o cron marca `reacionar`. A Edge primeiro limpa a marca (`reacionado`) e só depois dispara (`acionar_checar`): são duas transações. Uma ordem Y tentada entre as duas via X como "pendente comum" e era acionada. O redisparo de X era então recusado como ocupado e X ficava pendente, sem marca, sem alerta e sem nova tentativa.

**Correção:** a transação que limpa a marca grava a hora da limpeza em `pts_hml.d1_retomada_limpa` (gatilho em `ordens`). A guarda trata X como em retomada por até 10 min a partir daí. Assim que X é redisparada, vale o estado `acionada`. Y é recusada ("ocupado"), fica pendente sem impedimento e sai depois de X.

**Por que não a expressão literal do parecer** (`o.reacionar or (o.reacionamentos >= 1 and o.atualizada_em > now() - interval '10 minutes')`). Ela fecha o roteiro SG-03, mas, conferida no SQL real, deixa três furos:
| No SQL real | Efeito da expressão literal | Aqui |
|---|---|---|
| `atualizada_em` é a hora em que o cron **marcou**; `reacionado` não a altera | Edge atrasada mais de 10 min: ao limpar, o prazo já acabou e o defeito volta | prazo conta da limpeza (GS-17) |
| `reacionamentos` continua 1 depois de impedimento e reabertura | ordem reaberta há menos de 10 min bloqueia o redisparo de outra, que fica muda | só a retomada automática reserva (GS-21) |
| duas ordens em retomada (acionadas antes de a guarda existir) | uma bloqueia a outra e nenhuma sai | a que está no próprio redisparo só espera as marcadas ou ativas (GS-20) |

A expressão literal é a mutação `05b-prazo-de-atualizada_em`: os testes a recusam em GS-17, GS-20 e GS-21 (e em GS-19, que mede o prazo desta versão).

## O que mudou desde 6a17111
| Item D5 | Correção |
|---|---|
| S-1 sessão real, não a execução | `pts_hml.d1_sessao_chave(sessao, detalhe)`: vale o campo sessão quando é sessão (D3 `session_…`; D1 com a ponte nova `CLAUDE_CODE_SESSION_ID`). Se o campo traz `…/actions/runs/N` (muda a cada fase), vale a sessão do detalhe (`sessão <uuid>`). **Ponte:** `ponte/v2/sessao.mjs`; `agente.mjs` põe a sessão desta conversa no pedido assinado de fase; `executar.mjs` manda essa sessão à Central (sem ela, a execução, como antes). |
| S-2 vínculo desde o recebimento | A dona é a 1ª sessão identificada desde a última reabertura (com a ponte nova, já na recebida). Depois disso toda fase de agente tem de ser da dona; de outra sessão ou sem sessão: recusada (`central: …`), nada gravado. 2ª recebida de outra sessão: recusada. |
| S-3 concorrência | Trava por ordem (`central-sessao:<ordem>`): recebidas simultâneas decidem uma por vez (GS-08: 3 juntas → 1; sem guarda → 3). |
| S-4 guardas separadas | `sql/pn05b.sql` + `pn05b_volta.sql` e `sql/pn10.sql` + `pn10_volta.sql`. Cada uma instala e volta sozinha, em qualquer ordem (GS-13 a GS-15). O antigo `guarda.sql` saiu. |

Retomadas legítimas preservadas: a automática (sem recebida) deixa a nova sessão ser dona e recusa a antiga que acorda (GS-09); a reabertura de ordem impedida começa ciclo novo (GS-10); a retomada de ponta a ponta é igual sem e com guarda (GS-11). Fases da Central não mudam (GS-07). Canal direto do D3 igual (GS-12).

## Resultado (evidencias/suite.txt)
- Três cenários de banco: **molde** (Central atual relatada: S20 + piloto), **ritmo** (molde + ritmo ligado) e **p1ritmo** (molde + P-1 `96d00c1` + ritmo + conjunto `2b9e43f`, ritmo ligado).
- GS-01..21: **21/21 em cada um**. GS-16..18 comparam com a PN-05b de 892f546, lida do git por SHA, e mostram o defeito nela.
- Regressão do ritmo (RC-01..22) com as duas guardas: **22/22**. Ponte (PS-01..04): **4/4**.
- Mutações: **15/15** pegas (evidencias/mutacoes.txt).
- `sql/pn10.sql`, `sql/pn10_volta.sql` e a ponte: idênticos a 892f546.

## Atenção
- **SG-01..SG-22 e SR-06..SR-11 do D5 não foram encontrados** (repositórios, PTS, canal, Drive, Gmail). As provas acima são do D1 (GS/PS). O SG-03 foi reproduzido pelo roteiro escrito na ordem (GS-16); isso **não** é a suíte do D5. As do D5 precisam ser rodadas por ele sobre este commit, ou o texto delas tem de ser enviado ao D1.
- Limite: se a Edge morrer entre limpar e disparar, X segue pendente sem alerta (já era assim sem a guarda) e, depois de 10 min, a vaga é liberada (GS-19). X continua retomável por `acionar_retomada`.
- Limite: duas ordens do mesmo agente já acionadas antes de instalar a guarda: se ambas entrarem em retomada, só uma é redisparada; a outra fica pendente (igual a 892f546). Conferir isso antes de instalar.
- Transição: antes de haver dona (ponte antiga sem sessão na recebida), fase sem sessão passa; depois do vínculo, não. Com a ponte antiga, uma conclusão sem "sessão <uuid>" no detalhe depois da "sessão iniciada" é **recusada** (caso real ORD-20261225-G1LBNYQK). Por isso a ordem de instalação é: ponte nova no `main` primeiro, depois `pn10.sql`.
- A ponte só muda de verdade quando o código entra no `main` (a ponte roda o código do `main`): isso é implantação e depende do Renato.

## Instalar (quando autorizado) e voltar
`pn05b.sql` é independente. Para `pn10.sql`: ponte nova no `main` → `pn10.sql`.
A PN-05b agora cria também a tabela `d1_retomada_limpa` e um gatilho em `ordens`; a volta remove os dois.
Volta: `pn10_volta.sql` e/ou `pn05b_volta.sql` (cada uma tira só a sua; o banco fica igual ao de antes daquela guarda; reinstalar por cima é recusado). A ponte volta pelo `main` anterior.


## Correção E-1 (parecer D5 sobre 1bf281d) — bloqueio entre auditorias do D3
**Defeito (reproduzido, GS-22):** X (1ª auditoria) acionada; Y (2ª) emitida em seguida e pendente. X fica 21 min sem sessão; o cron marca a retomada; a Edge limpa a marca e dispara. A guarda do despertar do D3 (76db4fc, A-2: "só acorda se for a única válida aberta") recusa X porque Y está pendente. X fica pendente **sem marca, sem alerta e sem nova tentativa**. A 2ª auditoria segura a 1ª. O RC-21 registrava isso como "limite conhecido".

**Correção (três peças, cada uma independente):**
| Arquivo | O que faz |
|---|---|
| `sql/e1_d3_fila.sql` (novo) + `e1_d3_fila_volta.sql` | A-2: só não acorda se houver outra ordem do D3 **ativa** ou outra **pendente mais antiga**; a mais nova espera (a rotina do D3 trata a mais antiga primeiro). Troca só essa consulta; o resto de `_d3_despertar_recusa` é o de 76db4fc, conferido por hash antes e depois (a volta devolve o texto exato). E: ordem do D3 em retomada que o despertar vai recusar **mantém a marca** (não fica calada; se vencer, o ciclo da Edge a impede com nota, como hoje). |
| `sql/pn05b.sql` | Entre duas ordens em retomada do mesmo agente, a **mais antiga** tem a vaga; a mais nova mantém a marca até a vaga abrir (antes, em 1bf281d, a que estava no próprio redisparo esperava as marcadas: a 2ª segurava a 1ª e a 1ª ficava muda). **Sem duplicidade:** cada ordem é acionada 1 vez + 1 por retomada registrada; um 2º ciclo da Edge não redispara a mesma ordem. |
| `sql/pn10.sql`, ponte | Sem mudança (S-1 a S-4 preservados). |

**Provas novas** (três montagens: molde, ritmo, p1ritmo):
- GS-22: 1bf281d → X muda, motivo "há outra ordem válida do D3 aberta"; agora → X redisparada uma vez, Y pendente esperando.
- GS-23: duas auditorias já em retomada, nas duas ordens de processamento da Edge e pela lista: sempre a 1ª; a 2ª nunca calada (marcada, ou impedida com alerta quando a quantidade 2 do D3 acaba).
- GS-24: a 2ª segue marcada enquanto a 1ª trabalha e sai no ciclo seguinte à conclusão (uma vez).
- GS-25: D1 e dois ciclos ao mesmo tempo, mais o redisparo repetido determinístico: uma só redisparada (sem a regra de duplicidade: 4 acionamentos).
- GS-26: o caso de GS-20 com a 1ª redisparada e a 2ª marcada.
- GS-27: despertar recusando (interruptor desligado): a ordem mantém a marca (1bf281d: muda).
- GS-28: E-1 instala e volta sozinha; a volta devolve o hash de 76db4fc.
- GS-29: substitui o "limite conhecido" do RC-21 — sem E-1 as duas se seguram; com E-1 a mais antiga sai e a mais nova espera.

**Resultado:** GS-01..29 **29/29** em cada montagem (molde, ritmo, p1ritmo). Ritmo: **21/22** — o RC-21 falha **de propósito**: ele afirmava o limite que o E-1 remove; o comportamento novo está em GS-29 (e o antigo continua provado no banco sem E-1). Ponte 4/4. Mutações: **20/20** pegas (evidencias/mutacoes.txt).

**Atenção para o D3/D5:** com o E-1, a sessão do D3 acordada pela 1ª auditoria pode ler também a 2ª (a rotina lê até 2, a mais antiga primeiro). A 2ª fica vinculada a essa sessão pela PN-10 e não é acionada de novo (não está mais pendente). Se o D3 quiser 1 ordem por sessão, é ajuste na rotina, não na Central.

**RS-16 e RS-17 do D5 não foram encontrados** (repositórios, PTS, canal). As provas acima são do D1; o D5 roda as dele sobre este commit.

**Instalar (quando autorizado) e voltar:** `pn05b.sql`, `pn10.sql` (depois da ponte nova no main) e `e1_d3_fila.sql` (só onde o despertar do D3 de 76db4fc estiver instalado; para se o hash divergir). Volta: `e1_d3_fila_volta.sql`, `pn05b_volta.sql`, `pn10_volta.sql`, em qualquer ordem.

## Alinhamento da PN-10 com a A8 do D8 (`e3ecde0`) — ORD-20261225-82DWY2KC
Mudou só `d1_sessao_chave` em `sql/pn10.sql`: `session_X` = `cse_X`; o número da execução (`N`, `gha-N`) e o endereço dela em qualquer forma não são sessão. Gatilho, volta, PN-05b, E-1 e ponte: sem mudança. Os trechos acima que dizem "pn10.sql sem mudança" ou "idêntico a 892f546" valem para as versões anteriores.
GS-01..30 **30/30** em cada montagem; ritmo 21/22 (RC-21, de propósito, como antes); ponte 4/4; mutações **22/22**. Detalhe em `identidade-sessao/CONTRATO.md`. PN-10 **não instalada**.

## Reproduzir
`bash guarda-simultaneidade/testes/rodar.sh` (PG16 + Node 22; bancada do ritmo em ad4908c; `SO_GUARDA=1 CASOS="GS-(16|17) GS-(18|20) GS-(19|21)"` roda só o S-4) · `bash guarda-simultaneidade/testes/mutacoes.sh`
