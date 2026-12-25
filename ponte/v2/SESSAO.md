# Ponte v2 · sessão real nas fases (D1, 25/12/2026) — PUBLICADO no `main` `88d94fd` (PR #23)

Feito no ramo `claude/d1-ponte-sessao`, sobre o `main` de então (`9c1c9fe`). Muda **só a ponte**: nada de banco, Edge, PN-10, guardas, rotinas ou segredos.

## O que muda
| Arquivo | Mudança |
|---|---|
| `ponte/v2/sessao.mjs` (novo) | `sessaoReal` (só uuid, `session_…`, `cse_…`), `sessaoDaFase` e `comSessao` |
| `ponte/v2/agente.mjs` | 1 import + 1 linha: no `pedir`, uma fase sem `sessao` leva a `CLAUDE_CODE_SESSION_ID` da conversa, **dentro do pedido assinado** |
| `ponte/v2/executar.mjs` | 1 import + 1 linha: a fase vai à Central com essa sessão; sem ela, com a execução do GitHub, **como hoje** |
| `ponte/v2/sessao.test.mjs` (novo) | PS-01..04 (`node --test ponte/v2/sessao.test.mjs`) |

Os 3 arquivos de código são byte a byte os de `892f546` (já auditados com S-1..S-4; PN-10 aprovada sobre eles). `agente.mjs` e `executar.mjs` do `main` são os mesmos da base daquela entrega (`ad4908c`): a troca aplica sem conflito.

## Compatibilidade com o main atual
- **Pedido antigo** (sem `sessao`) e conversa sem `CLAUDE_CODE_SESSION_ID`: o campo continua sendo a execução (PS-02). Nada muda para quem não atualizar.
- **D3:** não passa por esta ponte (canal direto); nada muda.
- **Central v2.14-d3 no ar:** já aceita `sessao` texto livre na fase (`index.ts` linha da rota `/fase`); o valor novo cabe. Sem a PN-10, ela não confere; com a PN-10, passa a valer como a dona da ordem.
- **Rastro da execução:** continua no registro do resultado da ponte (`execucao: EXECUCAO`), nas notas de estado e nas evidências do runner.
- **Gatilho do workflow:** o push deste ramo não roda a ponte (ela só roda no `main`, por agenda ou pelo sinal do ramo `ponte-agentes`).
- **Segurança:** o identificador vem no pedido assinado pela chave do agente; formato fora do aceito é descartado (não vai ao banco). Não é segredo.

## Ordem para a homologação real (quando o Renato autorizar)
1. Merge no `main` (é o que publica: a ponte roda o código do `main`). **Feito:** `88d94fd`.
2. Primeira ordem do D1 depois do merge: conferir no HML que **todas** as fases têm `sessao` = uuid/cse da conversa e que a **A8 do D8** dá `ok`.
   - A autoridade de aceite é a A8 do D8 (`claude/d8-criterios-testes-reais` `d67957a`, `testes-reais-hml/conferencias.sql`). `identidade-sessao/sql/a8_referencia.sql` é a mesma consulta, letra por letra.
   - Só `ok` aprova. Qualquer `conferir` é inconclusivo, inclusive por uma única recebida sem sessão; `sem acionamento aceito`, `aceita sem sessão` e `acionada, aguardando a sessão` também não aprovam.
3. Só então, se autorizado, a PN-10 (`guarda-simultaneidade/sql/pn10.sql`).

## Reversão
- Reverter o merge no `main` (`git revert -m 1 <merge>`). A próxima rodada da ponte já usa o código antigo; nenhum estado fica para trás (o campo `sessao` gravado é só texto).
- **Se a PN-10 já estiver instalada, tirar antes a PN-10** (`pn10_volta.sql`): com a ponte antiga, a execução sem sessão seria recusada depois do vínculo.
