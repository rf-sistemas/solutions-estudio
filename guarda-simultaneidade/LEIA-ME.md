# Guardas PN-05b e PN-10 da Central — D1 (correção S-1 a S-4 do parecer D5 sobre 6a17111)

LABORATÓRIO. Nada aplicado no HML, nada implantado, sem despesas. Não toca D6, D7, D8, v29, S20, C-8 nem as guardas existentes.

## O que mudou desde 6a17111
| Item D5 | Correção |
|---|---|
| S-1 sessão real, não a execução | `pts_hml.d1_sessao_chave(sessao, detalhe)`: vale o campo sessão quando é sessão (D3 `session_…`; D1 com a ponte nova `CLAUDE_CODE_SESSION_ID`). Se o campo traz `…/actions/runs/N` (muda a cada fase), vale a sessão do detalhe (`sessão <uuid>`). **Ponte:** `ponte/v2/sessao.mjs`; `agente.mjs` põe a sessão desta conversa no pedido assinado de fase; `executar.mjs` manda essa sessão à Central (sem ela, a execução, como antes). |
| S-2 vínculo desde o recebimento | A dona é a 1ª sessão identificada desde a última reabertura (com a ponte nova, já na recebida). Depois disso toda fase de agente tem de ser da dona; de outra sessão ou sem sessão: recusada (`central: …`), nada gravado. 2ª recebida de outra sessão: recusada. |
| S-3 concorrência | Trava por ordem (`central-sessao:<ordem>`): recebidas simultâneas decidem uma por vez (GS-08: 3 juntas → 1; sem guarda → 3). |
| S-4 guardas separadas | `sql/pn05b.sql` + `pn05b_volta.sql` e `sql/pn10.sql` + `pn10_volta.sql`. Cada uma instala e volta sozinha, em qualquer ordem (GS-13 a GS-15). O antigo `guarda.sql` saiu. |

Retomadas legítimas preservadas: a automática (sem recebida) deixa a nova sessão ser dona e recusa a antiga que acorda (GS-09); a reabertura de ordem impedida começa ciclo novo (GS-10); a retomada de ponta a ponta é igual sem e com guarda (GS-11). Fases da Central não mudam (GS-07). Canal direto do D3 igual (GS-12).

## Resultado (evidencias/suite.txt)
- Cenário de banco **molde** (HML relatado: S20 + piloto): GS-01..15 **15/15**.
- Cenário de banco **ritmo** (molde + ritmo ligado): GS-01..15 **15/15**.
- Regressão do ritmo (RC-01..22) com as duas guardas: **22/22**. Ponte (PS-01..04): **4/4**.
- Mutações: **10/10** pegas (evidencias/mutacoes.txt).

## Atenção
- **SG-01..SG-22 e SR-06..SR-11 do D5 não foram encontrados** (repositórios, PTS, canal, Drive, Gmail). As provas acima são do D1 (GS/PS). As do D5 precisam ser rodadas por ele sobre este commit, ou o texto delas tem de ser enviado ao D1.
- Transição: antes de haver dona (ponte antiga sem sessão na recebida), fase sem sessão passa; depois do vínculo, não. Com a ponte antiga, uma conclusão sem "sessão <uuid>" no detalhe depois da "sessão iniciada" é **recusada** (caso real ORD-20261225-G1LBNYQK). Por isso a ordem de instalação é: ponte nova no `main` primeiro, depois `pn10.sql`.
- A ponte só muda de verdade quando o código entra no `main` (a ponte roda o código do `main`): isso é implantação e depende do Renato.

## Instalar (quando autorizado) e voltar
`pn05b.sql` é independente. Para `pn10.sql`: ponte nova no `main` → `pn10.sql`.
Volta: `pn10_volta.sql` e/ou `pn05b_volta.sql` (cada uma tira só a sua; o banco fica igual ao de antes daquela guarda; reinstalar por cima é recusado). A ponte volta pelo `main` anterior.

## Reproduzir
`bash guarda-simultaneidade/testes/rodar.sh` (PG16 + Node 22; bancada do ritmo em ad4908c) · `bash guarda-simultaneidade/testes/mutacoes.sh`
