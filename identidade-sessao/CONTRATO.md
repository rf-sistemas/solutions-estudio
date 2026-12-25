# Identidade de sessão D1/D3 — contrato da ponte nova e A8 de referência (D1, 25/12/2026)

LABORATÓRIO. Nada publicado, implantado ou ativado. Base: guardas `7f3291a` (E-1 e PN-05b sem mudança). Na PN-10 mudou só a leitura da chave, para ficar igual à A8 do D8 (`e3ecde0`): ver o fim deste arquivo. Dados do HML ficam no repositório privado.

## Contrato (o que identifica a sessão em cada fase)
| Agente | Campo `sessao` da fase | Onde está a sessão real |
|---|---|---|
| D3 (canal direto, desde 19/12) | a sessão, estável em todas as fases (`session_…` ou o nome da sessão do canal) | o próprio campo |
| D1 com a **ponte de hoje** | a **execução do GitHub** (`…/actions/runs/N`), diferente a cada fase | só no detalhe, quando a rotina escreve `sessão <uuid>` — hoje em toda `sessao_iniciada` e `conclusao`, mas **não** na `recebida` e em metade das `execucao` |
| D1 com a **ponte nova** (`ponte/v2/sessao.mjs`, 892f546) | `CLAUDE_CODE_SESSION_ID` da conversa, posto pelo `agente.mjs` no pedido **assinado** e repassado pelo `executar.mjs`; sem ele, a execução (como hoje) | o próprio campo, em todas as fases |

Formatos aceitos pela ponte: uuid, `session_…`, `cse_…` (`FORMATO_SESSAO`). A chave (`d1_sessao_chave` na PN-10, escrita igual na A8) usa o campo quando não é execução do GitHub (`…/actions/runs/N`, `N` ou `gha-N`); senão, `sessão|Sessão|sessao <id>` do detalhe; senão, nenhuma.

## Retomada × reabertura × execução duplicada
- **Retomada automática** (`retomada` por `central`): a 1ª sessão não chegou em 20 min; libera **mais um acionamento**, não abre ciclo. Continua 1 sessão por ciclo.
- **Reabertura**: `retomada` gravada por quem não é a Central **depois de um impedimento**. Abre ciclo novo: a nova sessão pode trabalhar.
- **Execução duplicada**: 2 chaves diferentes no mesmo ciclo. A PN-10 recusa a 2ª; sem ela, o registro aceita.

## A8 de referência (`sql/a8_referencia.sql`, só leitura)
**A autoridade de aceite é a A8 do D8** (`claude/d8-criterios-testes-reais` `d67957a`, `testes-reais-hml/conferencias.sql`; a A8 é a mesma de `e3ecde0`). A referência do D1 traz essa consulta letra por letra (AR-01). Se um dia divergirem, vale a do D8.

| Veredito | Leitura |
|---|---|
| `ok` | o único que aprova |
| `ACIONADA A MAIS` · `SESSÃO A MAIS` | reprova |
| `conferir: sessão não identificada` · `conferir: sessão sem acionamento registrado` | inconclusivo: não aprova. Basta **uma** fase do agente sem sessão, mesmo a recebida antes do vínculo |
| `sem acionamento aceito` · `aceita sem sessão` · `acionada, aguardando a sessão` | ninguém trabalhou ainda: não aprova |

**Correção (ORD-20261225-0T6EDG6T; achado médio do D3 no parecer ORD-20261225-S7UCNU16).** A referência anterior (`459e44e`) dava `ok` indevido em cinco dos 22 casos do D8:

| Caso | Situação | Antes | Agora, igual ao D8 |
|---|---|---|---|
| H4 | recebida sem sessão, antes do vínculo | `ok` | `conferir: sessão não identificada` |
| A3 | o acionamento falhou e ninguém trabalhou | `ok` | `sem acionamento aceito` |
| A4 | aceita há uma hora, nenhuma fase | `ok` | `aceita sem sessão` |
| A5 | aceita há cinco minutos, nenhuma fase | `ok` | `acionada, aguardando a sessão` |
| A6 | houve sessão sem acionamento registrado | `ok` | `conferir: sessão sem acionamento registrado` |

Em H3, H5 e H6 só o texto era outro (`conferir: misto` e `conferir: sem identidade`); esses dois vereditos deixaram de existir.

## Provas de laboratório (`evidencias/laboratorio.txt`): **15/15**
IS-01 retomada → ok · IS-02 reabertura → ok (1 chave por ciclo) · IS-03 duplicada → `SESSÃO A MAIS` sem guarda; com PN-10 a 2ª é recusada · IS-04 ponte antiga → `conferir: sessão não identificada`; com PN-10 a execução sem sessão é recusada · IS-05 só recebida sem sessão → `conferir: sessão não identificada` · IS-06 D3 canal → ok · IS-07 só leitura e independente da PN-10 · IS-08 mesma chave na A8, na PN-10 e na ponte · AL-01..04 alinhamento da PN-10 (abaixo) · AR-01 mesma consulta do D8 · AR-02 22/22 casos do D8, nenhum `ok` indevido · AR-03 cinco contraprovas, uma por caso corrigido.

Contraste: nos casos IS-03, IS-04 e IS-05 a A8 corrigida do D5 (f6afb8d) responde `ok` (ela só conta sessões em `sessao_iniciada`, e `sem_nome > 1`). Detalhe no repositório privado.

## Alinhamento da PN-10 com a A8 do D8 (`e3ecde0`) — ORD-20261225-82DWY2KC
Comparadas as duas regras em 176 combinações de campo e detalhe e nos 22 casos do D8 (lidos do git por SHA, sem edição).

| Ponto | Antes (`2ac9cda`) | Agora, igual à A8 |
|---|---|---|
| `session_X` e `cse_X` na mesma ordem | duas sessões: a mesma sessão era recusada (N9) | uma sessão: a chave perde o prefixo |
| Só o número da execução (`N`, `gha-N`) no campo | virava a dona da ordem (H5) | não é sessão; vale o detalhe, senão nenhuma |
| Endereço da execução sem `https://` no começo ou com espaço antes | contava como sessão | é execução (achado do D1 na comparação) |
| Reabertura (retomada por quem não é a Central, depois de um impedimento) | igual | sem mudança: as mesmas linhas abrem ciclo (AL-04) |

Só `d1_sessao_chave` mudou. O gatilho `d1_sessao_efetiva` (vínculo, trava por ordem, recusas, reabertura) é o aprovado, byte a byte; `pn10_volta.sql` também.

**Diferença que fica, de propósito:** a PN-10 aceita fase sem sessão antes do vínculo (guarda aprovada, para não recusar a ponte antiga); a A8 marca essa ordem como `conferir`. A guarda decide se grava; a A8 decide se o teste aprova.

**Limite novo, igual nas duas:** um nome de sessão só com algarismos deixa de identificar a sessão. O canal do D3 não deve usar nome assim.

Provas: AL-01..04 (`testes/alinhamento.test.mjs`), GS-30 e duas mutações novas. Todo caso que a A8 reprova por `SESSÃO A MAIS` (N3, N5, N6, N7, H1) é recusado pela PN-10.

## Reproduzir
`bash identidade-sessao/testes/rodar.sh [<clone do solutions-tests>]` (com o clone, compara com a A8 do D5).
