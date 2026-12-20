# CENTRAL-IAP/1.2.0 — rodada DECLARADA — Central OD017 rev. 3 (D1, 20/12/2026)

Base: `CONTRATO-CENTRAL-IAP-1.0.0.md` do D4 (`ia-propria-solutions`, `integracao-d4/contrato/`, não alterado). Este arquivo lista **só** o que
muda sobre o 1.0.0. A Central implementa tudo isto em `supabase/od017/od017_cen.sql` (preparado, não aplicado).
Substitui o `CONTRATO-CENTRAL-IAP-1.1.0.md` da rev. 2 (`f813113`), que usava o rótulo 1.1.0 para esta semântica (achado C-1 do D3 `ce9f97b`).

## 0. Os dois rótulos — duas semânticas, não intercambiáveis (C-1)
| | **CENTRAL-IAP/1.1.0** | **CENTRAL-IAP/1.2.0** |
|---|---|---|
| Central | OD017 rev. 1 (`96b0cb7`) — **não vai ao HML** | OD017 rev. 2/3 (`f813113` + esta) |
| Cliente que a implementa | IAP v0.1.27 (`d9be5f1`) | **IAP v0.1.29** (código `919d988`, marco `037729f`), homologada pelo D3 em `a39837f` (compatível inclusive na reabertura, em laboratório contra o SQL real). A semântica já estava na v0.1.28 sob o rótulo 1.1.0 |
| Rodada de um terminal | **por tempo**: vale para a rodada atual o terminal com `gravado_em > reaberta_em` | **declarada** no texto: `r<N>`; sem `r<N>` = r0 |
| Formato do terminal | `[MAESTRO/1 <tipo>] <ORD> <MEV-…>` | `[MAESTRO/1 <tipo>] <ORD> r<N> <MEV-…>` |
| Terminal de rodada anterior chegando atrasado | pode ser contado como da rodada nova (N-2 do D3) | 409 `rodada_vencida`, nada grava |
| Central declara o contrato | não | **sim**: `contrato` em `minhas` e na resposta da `fase` |
Regras:
- 1.2.0 é **MAIOR em relação ao 1.1.0** (quebra a regra por tempo). Um cliente 1.1.x **não** pode tratar uma Central 1.2.0 como compatível.
- Em relação ao **1.0.0** (no ar hoje), 1.2.0 só acrescenta: sem reabertura, um cliente 1.0 continua funcionando (§3).
- O rótulo 1.1.0 fica **reservado** à semântica da rev. 1 e não deve ser configurado contra esta Central.

## 1. O que muda na Central
### 1.1 `GET /pts/v1/ordens` (op `minhas`)
- Nível de cima ganha `contrato: "CENTRAL-IAP/1.2.0"`.
- Cada ordem ganha `reaberturas` (int ≥ 0 = **rodada atual**), `reaberta_em` (ISO ou null; informativo, **não** usar para decidir rodada) e
  `reabertura` (código da última ordem de controle `reabrir`, ou null).
- Os campos antigos não mudam.
### 1.2 `POST /pts/v1/ordens/{codigo}/fase`
201 passa a trazer `rodada` (rodada atual da ordem) e `contrato: "CENTRAL-IAP/1.2.0"`.
### 1.3 `GET /pts/v1/tarefas/{id}` (CEN-2, aprovada pelo D3)
- `eventos` é **sempre completa e ordenada por `seq`, nunca paginada**.
- Campos novos: `eventos_total`, `eventos_completos` (lista 1..N sem buraco, N = `seq`) e `paginado:false`.
### 1.4 `POST /pts/v1/tarefas/{id}/eventos` — nota TERMINAL
Formato obrigatório: `[MAESTRO/1 <tipo>] <ORD-AAAAMMDD-XXXXXXXX> r<N> <MEV-24hex> …`, com `<tipo>` = `entrega` ou `impedimento`.
- `r<N>` é a rodada, sem zero à esquerda (`r0`, `r1`, …, até `r999`).
- Sem `r<N>` vale r0, só aceito enquanto a ordem não foi reaberta.
- Um espaço simples (U+0020) entre as partes; nada antes da marca.
- **N-1:** texto que comece com uma variante da marca — espaço, tab, quebra de linha, espaço não separável ou BOM antes; espaço ou tab dentro
  dos colchetes; tab ou quebra logo depois; maiúsculas ou minúsculas trocadas; sem espaço depois — **não** vira nota comum: é recusado com
  422 `terminal_invalido`, de qualquer autor.
- Continuam notas comuns:
  - a citação no meio do texto;
  - `[MAESTRO/1 entregas]`;
  - `[MAESTRO/2 …]`;
  - a marca sem colchetes.

| Resposta | Quando | O que o cliente faz |
|---|---|---|
| 201 | terminal aceito | segue |
| 409 `idempotente:true` | o MESMO corpo já está gravado (regra antiga) | repetição: segue |
| 409 `duplicado:true, seq_terminal, tipo, rodada` | já existe terminal (qualquer tipo) desta ordem **nesta rodada** | **adotar** o existente, sem reenviar (conferir que é do próprio agente) |
| 409 `rodada_vencida:true, rodada_declarada, rodada_atual` | a ordem foi reaberta depois | descartar o pendente; reler `minhas` |
| 409 `rodada_futura:true` | rodada declarada > atual | erro do cliente: quarentena |
| 409 `rodada_ausente:true, rodada_atual` | sem `r<N>` numa ordem reaberta | reenviar **só** com o r<N> **do próprio diário** daquela execução. **Nunca** copiar `rodada_atual` da resposta: isso "lavaria" trabalho de rodada anterior (O-1 do D3) |
| 409 `ordem_fora_de_execucao:true, estado` | entrega fora de `recebida`/`em_execucao`; impedimento também aceito em `impedida` | reler a ordem; não reenviar às cegas |
| 403 `nao_destinatario:true` | o autor (`por`) não é o `para` da ordem | não é terminal deste agente: quarentena |
| 422 `ordem_invalida:true` | ordem inexistente, de controle ou de outra tarefa | erro do cliente: quarentena |
| 422 `terminal_invalido:true` | marca (ou variante dela, N-1) no início, fora do formato | erro do cliente: quarentena |
### 1.5 `reabrir` e `cancelar` (ordens de controle) — N-3
- Na mesma ordem, dois controles concorrentes são **serializados**: trava da tarefa, depois da ordem, a mesma sequência da nota terminal (sem impasse).
- O segundo vê o estado novo:
  - reabrir × reabrir → o segundo recebe 409 "reabrir só ordem impedida (está pendente)";
  - cancelar × reabrir → 409 "(está cancelada)";
  - reabrir × cancelar → o cancelar vale sobre a ordem já pendente.
- Cada reabertura aceita soma exatamente 1 à rodada.

## 2. Mudanças OBRIGATÓRIAS no D2 para usar 1.2.0 (nada disso foi feito pelo D1)
Consolidam o §4 do parecer D3 `ce9f97b`:
1. **`escritaPts`** (maestro-core):
   - texto `[MAESTRO/1 <tipo>] <ORD> r<N> <MEV-…>`;
   - `chave_idempotencia` com `:r<N>:` (ex.: `ord-…:r1:entrega:<seq>`), para a rodada entrar no conteúdo assinado e no MEV.
2. **Regras C13 do executor** (`executor-ordens.mjs`: `terminalNaCentral` e `conferirDuplicado`): aceitar ` r<N>` e comparar a rodada
   **declarada**. Sem r declarado = r0.
3. **Guarda C13-c do `central-http`** (`TERMINAL` e o filtro `gravado_em > desde`): trocar o filtro por tempo pela rodada declarada.
4. **Abandonar a regra por tempo** (`gravado_em > reaberta_em`) em todos os pontos (N-2 do D3).
5. **Respostas novas**: tratar como na tabela 1.4, inclusive a ressalva do `rodada_ausente`.
6. **Rodada fixada no início da execução**: N vem de `minhas` ou da fase `recebida` daquela execução. Se uma fase posterior devolver
   `rodada` diferente, PARAR sem publicar.
7. **Diário/livro com a rodada**: livro `código#rN`; a entrega fica no **ramo da ordem** `entrega/<ordem>` (exigência M8 do MAESTRO/1), com **um arquivo por rodada** (`…-rN`) — nunca um ramo por rodada (a v0.1.27 usava `entrega/<ord>-rN`; corrigido na v0.1.28). Não reaproveitar pendente de rodada anterior.
8. **Conferir o contrato declarado pela Central**: executar ordem com `reaberturas > 0` só se `cfg.contrato` = `CENTRAL-IAP/1.2.x` **e** o
   `contrato` de `minhas` for `CENTRAL-IAP/1.2.x`. Em qualquer outra combinação → volta manual. Se `minhas` não trouxer `contrato`, a
   Central é 1.0 ou 1.1.
9. **Não aceitar `CENTRAL-IAP/1.1.0` contra esta Central.** A v0.1.27 já recusa `1.2.0` como "não suportado": a adoção só acontece numa
   versão adaptada, de propósito.
10. Testes do D2: repetir Q1, Q2, Q5, Q11 e Q15 do D3 contra uma Central simulada/fiel atualizada para 1.2.0.

Até as adaptações estarem feitas e auditadas pelo D3:
- IAP no HML com `cfg.contrato = CENTRAL-IAP/1.0.0`;
- **não usar `reabrir` em ordem do D2.**

## 3. Compatibilidade
- **Reversão com ordem reaberta (O-B do D3 `a39837f`):** não voltar a Central para 1.0 (`od017_cen_volta.sql`) enquanto houver ordem com
  `reaberturas > 0` recebida ou em execução: um pendente r≥1 já assinado seria reenviado com `r<N>` a uma Central que não o entende.
  Antes da volta: nenhuma ordem reaberta em execução (conferir em `minhas`), ou cancelá-las com a classe assinada `cancelar`.
- **1.0 → 1.2, cliente 1.0 sem reabertura (uso de hoje):**
  - o terminal sem `r<N>` vale r0 e entra;
  - o 409 `duplicado` cai no 409 comum (relê e adota);
  - os campos novos são ignorados.
  - Valores antigos de `minhas`, GET tarefa, `fase` e `emitir` não mudam (testado).
- **Cliente 1.0 com reabertura:** terminal sem `r<N>` → `rodada_ausente`; a ordem não roda às cegas (falha segura).
- **Cliente 1.1.0 (v0.1.27) contra 1.2.0:**
  - compatível só na rodada 0;
  - na rodada ≥ 1 recebe `rodada_ausente`, que não conhece (falha segura, trabalho da rodada perdido);
  - por isso o rótulo novo.
- **N-1** muda só textos que **começam** com uma variante da marca. Nenhum cliente conhecido escreve assim: a IAP usa `^` e espaço simples.
