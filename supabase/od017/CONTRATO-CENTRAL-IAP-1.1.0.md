# CENTRAL-IAP/1.1.0 — mudanças sobre o 1.0.0 (D4) — Central OD017 rev. 2 (D1, 20/12/2026)

Base: `CONTRATO-CENTRAL-IAP-1.0.0.md` do D4 (`ia-propria-solutions`, `integracao-d4/contrato/`, não alterado). Este arquivo lista
**só** o que muda. A Central implementa tudo isto em `supabase/od017/od017_cen.sql` (preparado, não aplicado).
Versão MENOR: quem não reabre e manda um terminal por ordem continua funcionando sem mudar nada, desde que o terminal seja do
destinatário da ordem e com a ordem em execução, como o executor do D2 já faz.

## 1. O que muda na Central
### 1.1 `GET /pts/v1/ordens` (op `minhas`)
Cada ordem ganha `reaberturas` (int ≥ 0 = **rodada atual**), `reaberta_em` (ISO ou null) e `reabertura` (código da última ordem de
controle `reabrir`, ou null). Os campos antigos não mudam.

### 1.2 `POST /pts/v1/ordens/{codigo}/fase`
201 passa a trazer `rodada` (a rodada atual da ordem). O resto não muda.

### 1.3 `GET /pts/v1/tarefas/{id}` (CEN-2, aprovada pelo D3)
`eventos` é **sempre completa e ordenada por `seq`, nunca paginada**. Campos novos: `eventos_total`, `eventos_completos`
(lista 1..N sem buraco, com N = `seq`) e `paginado:false`.

### 1.4 `POST /pts/v1/tarefas/{id}/eventos` — nota TERMINAL
Uma nota é **terminal** quando o texto **começa** com `[MAESTRO/1 entrega] ` ou `[MAESTRO/1 impedimento] `.
Formato obrigatório: `[MAESTRO/1 <tipo>] <ORD-AAAAMMDD-XXXXXXXX> r<N> <MEV-24hex> …`
- `r<N>` é a rodada, sem zero à esquerda (`r0`, `r1`, …). Se faltar, vale r0, e isso só é aceito enquanto a ordem não foi reaberta.

| Resposta | Quando | O que o cliente faz |
|---|---|---|
| 201 | terminal aceito | segue |
| 409 `idempotente:true` | o MESMO corpo já está gravado (regra antiga) | repetição: segue |
| 409 `duplicado:true, seq_terminal, tipo, rodada` | já existe terminal (de qualquer tipo) desta ordem **nesta rodada** | **adotar** o terminal existente, sem reenviar |
| 409 `rodada_vencida:true, rodada_declarada, rodada_atual` | a ordem foi reaberta depois | descartar: é de rodada passada. Ler `minhas` e trabalhar a rodada atual |
| 409 `rodada_futura:true` | rodada declarada > atual | erro do cliente: quarentena |
| 409 `rodada_ausente:true, rodada_atual` | sem `r<N>` numa ordem reaberta | reenviar com `r<rodada_atual>`, só se o trabalho for da rodada atual |
| 409 `ordem_fora_de_execucao:true, estado` | entrega com a ordem fora de `recebida`/`em_execucao`; impedimento também aceito em `impedida` | reler a ordem; não reenviar às cegas |
| 403 `nao_destinatario:true` | o autor (`por`) não é o `para` da ordem | não é terminal deste agente |
| 422 `ordem_invalida:true` | ordem inexistente, de controle ou de outra tarefa | erro do cliente |
| 422 `terminal_invalido:true` | marca no início, mas formato errado | erro do cliente |
Nota que não começa com a marca (inclusive uma citação no meio do texto) continua uma nota comum.

## 2. Mudanças OBRIGATÓRIAS no D2 (para usar reabertura; nada disso foi feito pelo D1)
1. **Rodada no terminal assinado:**
   - o texto da nota (hoje `escritaPts` do `maestro-core`, cópia do D2) passa a `[MAESTRO/1 <tipo>] <ORD> r<N> <MEV-…>`;
   - a `chave_idempotencia` do evento MAESTRO/1 passa a carregar `:r<N>:`, por exemplo `ord-…:r1:entrega:<seq>`. Assim a rodada entra no
     conteúdo assinado e no `MEV-id`;
   - `N` = `reaberturas` lida em `minhas` (ou `rodada` da resposta da fase `recebida`) **na mesma execução**.
2. **C13 por rodada:** terminal desta ordem que vale = `por` = desenvolvedor-2, marca com `r<N>` igual à rodada atual; sem `r<N>` = r0.
   Usar `eventos_completos` como prova de lista completa, sem dispensar a conferência `seq` a `seq` (W1b do D3).
3. **Respostas novas:** tratar as linhas da tabela 1.4. `duplicado` = adotar; `rodada_vencida` = descartar o pendente e reler.
4. **Diário:** guardar a rodada de cada execução e não reaproveitar pendente de rodada anterior.
5. Exigir `CENTRAL-IAP/1.1.x` para executar ordem com `reaberturas > 0`. Com 1.0.x, ordem reaberta = volta manual (comportamento de hoje).
Enquanto o D2 não adota: **não usar `reabrir` em ordem do D2.**

## 3. Compatibilidade
- 1.0 → 1.1: só entram campos e respostas novas. Os valores antigos de `minhas`, GET tarefa e `fase` não mudam (testado).
- Cliente 1.0 (v0.1.26) sem reabertura:
  - o terminal sem `r<N>` vale como r0 → aceito;
  - o 409 `duplicado` é tratado como 409 comum (relê e adota pela C13).
- Cliente 1.0 com reabertura: o terminal sem `r<N>` é recusado (`rodada_ausente`), e a ordem não é executada às cegas. Esse é o
  comportamento seguro.
