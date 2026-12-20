# OD017 · Central × IA própria — CEN-1, CEN-2, CEN-3 e C13-d (D1, 20/12/2026)

**Preparado, não aplicado.** Ramo `claude/d1-od017-cen`, a partir da v14 implantada (`a06ec39`). A candidata v16 (`e68da73`) não foi tocada.
Não houve implantação nem banco real.

## Conferido antes de desenvolver
- **D4 `3a1680c`** (`integracao-d4/PARECER-COMPATIBILIDADE-v0.1.24.md` §4): descreve CEN-1..3 e não implementa nada da Central.
  O envoltório `central-c2-1.1.mjs` é do lado do cliente.
- **D2 `c01bff1`** (`docs/dependencias-d1-c13-cen-v0.1.25.md`): C13-a/b/c fechados no cliente. C13-d, CEN-1, CEN-2 e CEN-3 dependem do D1.
  O documento traz 3 perguntas ao D1, respondidas abaixo.
- **D3 `a2a3e88`**: confirma C13-a/b/c. C13-d "continua (depende do D1, CEN-3)". Sugere conferir `eventos[i].seq === i+1` (W1b).
- **Central vigente:** `registrar_evento` (`pts_hml_v4.sql`), `pts_api` (`pts_hml_v5_1.sql`), `pts_central` (`pts_hml_v5_10_central_impedimentos.sql`).
  Nenhuma tem deduplicação de terminal, campo de completude ou contagem de reaberturas. Nada disso existia antes deste ramo.

## O que muda (`od017_cen.sql`)
| # | Onde | Mudança |
|---|---|---|
| CEN-1 | `pts_hml.registrar_evento`, só para nota nova | Nota que começa com `[MAESTRO/1 entrega\|impedimento] ORD-…` já registrada na MESMA tarefa, para a mesma ordem e o mesmo tipo, **na rodada atual** → `409 {duplicado:true, seq, seq_terminal, ordem, tipo, rodada}`. Nada é gravado. `seq` continua sendo o seq atual da tarefa, como nos outros 409; o seq do terminal vai em `seq_terminal`. A repetição do mesmo corpo continua `409 idempotente` (a regra antiga roda antes). Sem corrida: a trava da tarefa (`for update`) já serializa. |
| CEN-2 | `pts_api` op `tarefa` (GET `/pts/v1/tarefas/{id}`) | Tarefa, TODOS os eventos e cadeia numa leitura só (um comando, um instantâneo), sem paginação. Campos novos: `eventos_total` (N), `eventos_completos` (lista com seq 1..N, sem buraco, e N = `seq`) e `paginado:false`. |
| CEN-3 | `pts_central` op `minhas` (GET `/pts/v1/ordens`) | Cada ordem traz `reaberturas` (int), `reaberta_em` (hora da última reabertura ou null) e `reabertura` (código da última ordem de controle `reabrir` ou null). |
| C13-d | semântica | Ver abaixo. |

Mais: a função auxiliar `pts_hml._od017_rodada(ordem)`, só leitura e sem permissão pública. A configuração das 3 funções no banco (SET search_path)
é preservada na ida e na volta. Nenhuma tabela, gatilho, dado ou política muda.

## Semântica oficial de reabertura (C13-d) — resposta à pergunta 3 do D2
- O `reabrir` continua como está: ordem de controle assinada, que só vale para ordem **impedida** e devolve **a mesma ordem** (mesmo código) a `pendente`.
- **Rodada** = número de reaberturas oficiais da ordem (`reaberturas`). A rodada 0 é a emissão.
- Um terminal MAESTRO/1 (entrega ou impedimento) **vale só para a rodada em que foi gravado**. Para a rodada atual, conta o terminal com
  `gravado_em` posterior a `reaberta_em` (ou qualquer um, se `reaberta_em` é null).
- O executor da IAP, ao ver a ordem de volta com `reaberturas` maior que a do último terminal que conhece, **trabalha de novo** e publica
  **um** terminal novo. A Central recusa o segundo terminal da mesma rodada (CEN-1).
- Não se emite ordem nova para reabrir: a escolha é contar retomadas, entre as duas opções da pergunta 3.
- Implementação de referência do lado do executor (testada em `cen.test.mjs`):
  `terminais da rodada = eventos.filter(e => nota && por = desenvolvedor-2 && texto ~ ^[MAESTRO/1 (entrega|impedimento)] <código>(\s|$) && (!reaberta_em || gravado_em > reaberta_em))`

## Contrato CENTRAL-IAP 1.1.0 (MENOR sobre o 1.0.0 do D4) — o que entra
- §2.1 `GET /pts/v1/ordens`: cada ordem ganha `reaberturas`, `reaberta_em` e `reabertura` (opcionais para quem não usa).
- §2.2 `GET /pts/v1/tarefas/{id}`: a lista `eventos` é **sempre completa e ordenada por `seq`, nunca paginada** (resposta à pergunta 2: confirmado,
  `jsonb_agg` sem limite). Ganha `eventos_total`, `eventos_completos` e `paginado:false`. `cadeia.eventos` = contagem total. Se um dia paginar,
  o contrato vira 2.0 (MAIOR), com total + cursor.
- §2.4 `POST .../eventos`: novo `409 {duplicado:true, seq_terminal, ordem, tipo, rodada}` para terminal repetido na rodada (resposta à pergunta 1:
  checagem no `registrar_evento`, não índice parcial). Um índice falharia ao ser criado se o HML já tiver duplicata, e não conhece a rodada.
  O cliente atual, que trata "409 sem idempotente = refazer com leitura nova", continua correto: na releitura acha o terminal e adota.
- Nenhum campo, rota ou código existente muda (teste de compatibilidade: valores antigos idênticos, só campos novos).

## O que o D2 precisa fazer (versão própria, com teste)
1. Exigir `CENTRAL-IAP/1.1.x` para usar reabertura.
2. Na C13, guardar a rodada no diário e contar só os terminais da rodada atual (regra acima).
3. Com `eventos_completos` presente, usá-lo como prova de completude (ainda dá para conferir `seq` a `seq`, W1b).
4. Tratar `409 duplicado` como "terminal já existe nesta rodada": adotar, sem reenviar.
Enquanto isso, a orientação da Joana continua: não usar `reabrir` em ordem do D2.

## Aplicar e voltar (dependem do Renato)
- Ida: `supabase/od017/od017_cen.sql`, uma transação. Depois, conferir `minhas` e `GET tarefa` com os campos novos.
- Volta: `supabase/od017/od017_cen_volta.sql` recoloca as 3 definições vigentes **byte a byte** e remove a auxiliar. A volta é idempotente.
- A Edge `pts-hml` não muda: ela repassa `minhas` e a tarefa como vêm.
