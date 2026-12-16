# Plano de homologação A1 (servidor) e A3 — transacional

**Ordem `ORD-20261216-Y0LRK9VL` · tarefa `TSK-20261213-DEV102` · homologação · autor: D1 (rotina). Só plano: nada aqui foi
aplicado, implantado ou executado contra banco.** Migração, implantação e janela de teste dependem do parecer do D3 e da
autorização expressa do Renato. Custo: US$ 0 (Postgres 16 local + Supabase de homologação existente). Pré-requisito: A2 (`PACOTE-A2.md`).

Ressalvas da nota 141 tratadas aqui (não reabertas no código): R-03 e E2-01 (TOCTOU) e R-02/R-04 — todas resolvidas pela mesma
ideia: **decidir e reivindicar na MESMA transação no banco**, em vez de arquivo + processo.

## A1 — fila por intervalo no servidor

### Proposta de migração (rascunho para auditoria; NÃO aplicada) — `pts_hml_v5_11_fila_intervalo.sql`
```sql
create table pts_hml.fila_intervalo (
  ordem        text primary key check (ordem ~ '^ORD-\d{8}-[0-9A-Z]{8}$'),
  para         text not null,
  liberada_em  timestamptz not null,
  estado       text not null default 'pendente' check (estado in ('pendente','disparando','disparada','impedida','falha_envio')),
  motivo       text,
  reivindicada_em timestamptz, resultado jsonb,
  criada_em    timestamptz not null default now()
);
-- pts_central: recusa por INTERVALO dentro da janela ⇒ insert ... on conflict (ordem) do nothing (em vez de _central_impedir).
-- Teto, janela, validade e canal continuam impedimento direto (C1).
-- vigia (v5.2), por pendência vencida, numa ÚNICA transação:
--   select ... from pts_hml.fila_intervalo where ordem = $1 and estado = 'pendente' for update skip locked;
--   decisão F0–F7 com o estado de AGORA lido na mesma transação (ordem, janela, canal, acionamentos);
--   'impedir'  ⇒ update estado='impedida', motivo=... (terminal);
--   'aguardar' ⇒ nada (commit);
--   'disparar' ⇒ update estado='disparando', reivindicada_em=now() + registra o acionamento (conta no teto/intervalo) e commit;
--   o envio HTTP acontece DEPOIS do commit; o retorno grava 'disparada' ou 'falha_envio' (terminal, sem nova tentativa automática).
```
- **R-03** (decidir→reivindicar): fechado pelo `for update` + decisão + `update` na mesma transação.
- **R-02** (queda entre reivindicar e disparar): o estado intermediário `disparando` distingue "reivindicada sem retorno" de
  "disparada"; a vigia **não** redispara `disparando` — sinaliza para o Renato (sem disparo duplo; falha fechada).
- **R-04** (código/JSON ruim): o `check` da coluna impede código inválido; uma linha ruim é marcada `impedida` dentro do próprio
  laço (`begin … exception … end` por linha) e não derruba a varredura.

### Testes de homologação (PG16 local primeiro, depois Supabase hml)
| # | Cenário | Esperado |
|---|---|---|
| A1-1 | ordem barrada por intervalo | 1 linha `pendente`, nenhum impedimento na ordem |
| A1-2 | 2 sessões (`psql` em paralelo) varrem a mesma pendência vencida | exatamente 1 `disparando`; a outra pula (`skip locked`) |
| A1-3 | janela revogada / chave retirada / teto atingido / validade < mínimo entre barrar e vencer | `impedida` com o motivo F1–F6 |
| A1-4 | outro acionamento no meio | `aguardar` até o novo intervalo (F7) |
| A1-5 | queda simulada depois do commit `disparando` | não redispara; aparece como pendente de verificação |
| A1-6 | linha com JSON/código ruim | só ela vira `impedida`; as demais seguem |
| A1-7 | volta | `drop table` + função `pts_central` anterior restaurada; o fluxo antigo (intervalo ⇒ impedimento) volta a valer |
Espelho em JS já existente: `etapa2-correcoes.test.mjs` (A1). Os mesmos casos viram SQL.

## A3 — P0.3 completo no servidor e registro durável no banco

### Proposta (rascunho; NÃO aplicada) — `pts_hml_v5_12_registro_maestro.sql`
- `registrar_evento` recebe, além de `p_seq`, a leitura do agente (`p_ordem_estado`, `p_estado_sha256`) e, **na mesma transação**
  com `select … for update` da tarefa, confere: `p_seq = t.seq + 1`, estado atual da ordem = lido, `sha256` do estado canônico = lido;
  qualquer diferença ⇒ 409 sem escrita.
- `pts_hml.eventos_maestro (id text primary key, chave_idempotencia text unique, tarefa, seq, hash_anterior, hash, ancora_seq, ancora_hash, gravado_em)`;
  inserção repetida com a mesma `chave_idempotencia` devolve o registro existente (sem duplicar); cadeia de hash conferida no insert.
- A trava por idade da referência local (E2-01, TOCTOU) deixa de existir: a exclusão passa a ser o lock de linha do Postgres.

### Testes de homologação
| # | Cenário | Esperado |
|---|---|---|
| A3-1 | 2 sessões gravam com o mesmo `seq` | uma 201, outra 409; seq avança 1 |
| A3-2 | ordem muda de estado entre leitura e escrita | 409 sem escrita |
| A3-3 | `estado_sha256` diferente | 409 sem escrita |
| A3-4 | mesma `chave_idempotencia` 2× (também concorrente) | 1 linha; 2ª devolve a 1ª |
| A3-5 | cadeia: hash anterior adulterado | insert recusado |
| A3-6 | âncora (`seq`/`hash` na PTS) confere com a cauda | ok; cauda truncada detectada (E2-03) |
| A3-7 | volta | funções anteriores restauradas; tabela nova fica sem uso (dados preservados para auditoria) |
Referência JS: `registro-duravel.mjs` e seus testes — rodar os mesmos casos contra o banco.

## Ordem e portões
1. A2 (merge autorizado) → 2. D3 audita estes rascunhos SQL → 3. Renato autoriza PG16 local (sem custo) → 4. Renato autoriza
aplicação no Supabase de **homologação** → 5. testes A1-*/A3-* com ids reais → 6. só então A6 (prova E2E numa janela).
Produção, MR/CPE, D2 e qualquer despesa: fora.
