# OD017 · Central × IA própria — CEN-1, CEN-2, CEN-3 e C13-d (D1, 20/12/2026) — rev. 2 (parecer D3 `6b18931`)

> **Rev. 4 (pareceres D3 `fd4149f` e `a39837f`):** N-4, N-1b e D-1 tratados; ver a seção "Rev. 4" no fim. R-1..R-4, C-1, N-1 e N-3 não mudaram.
>
> **Rev. 3 (parecer D3 `ce9f97b`):** C-1, N-3 e N-1 tratados; ver a seção "Rev. 3" no fim. O contrato agora é
> **`CONTRATO-CENTRAL-IAP-1.2.0.md`** (substitui o arquivo 1.1.0 da rev. 2, `f813113`, preservada). R-1..R-4 (rev. 2) não mudaram.
> CEN-2 não mudou: a definição de `pts_api` é byte a byte a da `96b0cb7`, aprovada pelo D3.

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

## Contrato CENTRAL-IAP 1.1.0 (MENOR sobre o 1.0.0 do D4) — HISTÓRICO da rev. 1 (rodada por tempo). Vigente: `CONTRATO-CENTRAL-IAP-1.2.0.md`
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
  **Antes da volta (O-B):** nenhuma ordem com `reaberturas > 0` recebida ou em execução (ver contrato §3).
- A Edge `pts-hml` não muda: ela repassa `minhas` e a tarefa como vêm.

## Rev. 2 — correções do parecer D3 `6b18931` (só `od017_cen.sql`; a volta não muda)
| # | Achado D3 | Correção |
|---|---|---|
| R-1 | a rodada era deduzida pela hora: a chegada atrasada da rodada anterior contava como terminal da nova (Z1, Z2) | o terminal **declara** a rodada: `[MAESTRO/1 <tipo>] <ORD> r<N> <MEV-…>`. A Central recusa com 409 rodada **vencida**, **futura** ou **ausente** (sem `r<N>` só vale na rodada 0). Também recusa terminal com a ordem fora de execução: entrega só em `recebida`/`em_execucao`; impedimento também em `impedida`, porque a fase vem antes da nota. A linha da ordem é travada (`for update`, a mesma trava do `reabrir` e das fases), então o reabrir e uma nota atrasada não se cruzam. A fase devolve `rodada`. |
| R-2 | citação de outro agente com a marca no início bloqueava o terminal real (Z3) | só `ordens.para` registra terminal da ordem. Nota de outro agente que COMECE com a marca → 403 `nao_destinatario`, nada gravado. Citação no meio do texto continua livre. |
| R-3 | entrega e impedimento da mesma ordem na mesma rodada (Z4) | um terminal por (tarefa, ordem, rodada), qualquer tipo → 409 `duplicado` com o `tipo` já gravado |
| R-4 | ordem citada não era conferida (Z5) | a ordem tem de existir, não ser de controle, ser desta tarefa (422 `ordem_invalida`) e ser do autor (R-2). Marca com formato errado → 422 `terminal_invalido`. |
A semântica de reabertura (C13-d) fica: rodada = número de reaberturas oficiais, e a rodada é **declarada** no terminal (não deduzida pela hora).
Até o D2 adotar a 1.2.0, continua valendo não usar `reabrir` em ordem do D2.

## Rev. 3 — achados novos do parecer D3 `ce9f97b` (só `od017_cen.sql` e o contrato; a volta não muda)
| # | Achado D3 | Correção |
|---|---|---|
| C-1 | o rótulo `CENTRAL-IAP/1.1.0` servia a duas semânticas: rodada por tempo (rev. 1, IAP v0.1.27) e rodada declarada (rev. 2) | a semântica da rev. 2/3 passa a ser **`CENTRAL-IAP/1.2.0`** (`CONTRATO-CENTRAL-IAP-1.2.0.md`, §0 compara as duas). A Central **declara** `contrato` em `minhas` e na resposta da `fase`; o 1.1.0 fica reservado à rev. 1. Inclui a ressalva O-1 (`rodada_ausente`: rodada do próprio diário) |
| N-3 | `reabrir`/`cancelar` liam a ordem sem trava: dois concorrentes passavam e a rodada pulava de 0 para 2 | travam a tarefa e depois a ordem (mesma sequência da nota terminal, sem impasse) e releem a ordem já travada; o segundo vê o estado novo → 409 |
| N-1 | variantes da marca no início (espaço/tab/quebra antes ou depois, minúsculas) gravavam como nota comum | variante da marca no início → 422 `terminal_invalido`, de qualquer autor. Citação no meio e textos que não são a marca seguem notas comuns |
`pts_api` (CEN-2) e a volta continuam iguais. R-1..R-4 continuam como na rev. 2.

## Rev. 4 — pendências do D1 nos pareceres D3 `fd4149f` (Central rev. 3) e `a39837f` (IAP v0.1.29) (só `od017_cen.sql` e documentos; a volta não muda)
| # | Achado D3 | Correção |
|---|---|---|
| N-4 | impasse entre o ciclo da Central (`central_ciclo`: ordem → tarefa por KEY SHARE das FKs) e o `reabrir`/nota terminal (tarefa → ordem por `FOR UPDATE`) | as travas da tarefa e da ordem no `registrar_evento` e no `reabrir`/`cancelar` passam a `FOR NO KEY UPDATE`: continuam exclusivas entre si (um evento por vez; reabrir × terminal serializados), mas não esperam o KEY SHARE do ciclo — sem ciclo de espera, sem impasse |
| N-1b | ZWSP dentro da marca, colchetes de largura total e NBSP depois passavam como nota comum | o portão olha o texto normalizado (invisíveis removidos + NFKC); o formato exato continua conferido no original → 422 `terminal_invalido` |
| D-1 | contrato §0 dizia "nenhum cliente" e §2.7 mandava "ramo `-rN`" | §0: IAP v0.1.29 (`919d988`/`037729f`, homologada em `a39837f`); §2.7: ramo da ordem + um arquivo por rodada; §3: O-B (não voltar com ordem reaberta em execução) |
