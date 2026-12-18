# Contraprovas no HML real — G-2b e condições C1/C2 do piloto SOL (K4K2A3)

Preparado pelo D1 em 18/12/2026. **Nada daqui foi executado no banco real.**

Cada etapa abaixo precisa de:
- parecer do D3;
- autorização específica do Renato;
- execução pela Joana (MCP).

O D1 só leu o banco.

## Estado lido em 18/12, ~14h UTC (somente leitura)
**Central:**
- v5.10 no ar;
- `_recusa_comprovada` e `pts_central_v511` ausentes.

**Janela2 0011b75:** aplicada.
- `_acionamento_imutavel` com md5 `3f49c3db0a907388ac9f7d44e507b0a8`.
- Gatilhos `acionamento_guarda`, `acionamento_imutavel` e `acionamento_sem_truncate` habilitados.
- Postgres 17.12.

**Emissores:**
- dev1-claude e revisor-auto em `{teste}`, sem poderes;
- `solutions-estudio` em `{teste, iap, sol}`.

**Janela do K4K2A3 (`ORD-20261218-RH7CRE3C`):**
- aberta 13:29 UTC, encerrada 13:51;
- nenhum acionamento;
- ordem `ORD-20261218-C7ESHGCJ` (informar) pendente.

---

## Etapa G2B-1 — aplicar o delta G-2b (só depois do parecer do D3 sobre o delta)

**Arquivo:** `supabase/pts_hml_janela2_g2b.sql`, no ramo `entrega/g2b-imutavel`.

| Referência | Valor |
|---|---|
| SHA-256 | `e921237fdcfc9844fb665d0ab5e0002c1cdd02ac58e3bfa916ec9442cf5abb1f` |
| Blob | `ead076c194d8621fb522ec809706d9a52974a15f` |

**Antes de aplicar.** A aplicação é **recusada** se a função não estiver com o md5 abaixo:

```sql
select md5(pg_get_functiondef('pts_hml._acionamento_imutavel()'::regprocedure));   -- 3f49c3db0a907388ac9f7d44e507b0a8
select tgname, tgenabled from pg_trigger
 where tgrelid = 'pts_hml.acionamentos_central'::regclass and not tgisinternal order by 1;   -- 3 linhas, 'O'
```

**Aplicar:** `apply_migration`, nome `pts_hml_janela2_g2b`, com o conteúdo integral do blob.

- Não muda contador, janela, política, canal nem gatilho; troca só o corpo de uma função e cria um auxiliar.
- **Pode** rodar com janela aberta.

**Depois, conferência só de leitura:**
```sql
select md5(pg_get_functiondef('pts_hml._acionamento_imutavel()'::regprocedure));            -- PG16 local: f54fdeb067caefdbc3dfbf1368cb59a6 (anotar o do PG17)
select to_regprocedure('pts_hml._acionamento_desta_transacao(bigint)') is not null;          -- true
```

**Contraprova real sem deixar rastro.** Tudo numa transação desfeita.

Na v5.10 nada consome menos, então aqui valem as regras R1 a R3. A R4 está provada na cadeia v5.15 descartável.

```sql
begin;
  select id from pts_hml.acionamentos_central where resultado <> 'pendente' and concluido_em is not null order by id desc limit 1;  -- anotar :id
  savepoint s1; update pts_hml.acionamentos_central set resultado = 'pendente' where id = :id;     -- ERRO esperado: "não volta a pendente"
  rollback to s1;
  savepoint s2; update pts_hml.acionamentos_central set concluido_em = now() where id = :id;      -- ERRO esperado: "concluido_em ... não muda"
  rollback to s2;
rollback;
```

**Volta:** `supabase/procedimentos/g2b_volta.sql`. Ela devolve o corpo exato da 0011b75; o teste J2-M5 provou função a função, e o J2-M6 bate o md5 do ar.

---

## Etapa C1 — volta de emergência do escopo sol (antes de aplicar `proposta-escopo-sol.sql`)

**Arquivo:** `entregas/k4k2a3-preparo/volta-emergencia-escopo-sol.sql`.

- Uso exclusivo do Renato.
- Tira `sol` dos dois emissores mesmo com NZ1PNT e G1EB1T abertas.
- Lista as tarefas que ficam órfãs e grava um alerta `piloto_sol_orfa` para cada uma.
- Não mexe em tarefa nenhuma.
- **Fica pronta e não aplicada.** Só é usada se for preciso cortar o acesso.

**Decisão pendente (C1):** o que fazer com NZ1PNT e G1EB1T antes da proposta. É decisão do Renato.

### K-1 (parecer D3 5f37055) — CORTE COMPLETO de emergência, numa sequência só

A volta de emergência corta **só o PTS**. O corte completo também fecha a janela, cancela a ordem pendente e tira o `sol` do Motor.

**Ordem:** fechar a porta (janela) → cortar o escopo → cancelar o que já está em curso → Motor.

| # | O quê | Como | Quem | Conferência (só leitura) |
|---|---|---|---|---|
| 1 | **Encerrar a janela aberta.** Sem janela, nenhum /fire passa pelo `acionamento_guarda`. | Painel: "Encerrar janela" (`POST /pts/v1/painel/central/janela/encerrar`, livre, desliga) ou SQL `select public.pts_central_janela('encerrar', '{"motivo":"corte de emergência K-1"}');` | Renato (ou Joana com a ordem dele) | `select count(*) from pts_hml.janelas where encerrada_em is null` → **0** |
| 2 | **Tirar o `sol` do PTS.** | `entregas/k4k2a3-preparo/volta-emergencia-escopo-sol.sql` | Renato | `select id, projetos from pts_hml.emissores where id in ('dev1-claude','revisor-auto')` → `{teste}`; alertas `piloto_sol_orfa` |
| 3 | **Cancelar a ordem pendente do D1** (acionada ou recebida, ainda não concluída). | Ordem assinada de classe **cancelar** pelo painel, com a passkey do Renato (retomar e cancelar são ordens assinadas desde a OD 016) | Renato | `select ordem_id, estado from pts_hml.ordens where para = 'dev1-claude' and estado not in ('concluida','cancelada','impedida')` → **nenhuma** |
| 4 | **Tirar o `sol` do Motor** (P-6). | Hoje, com o Motor no ar sem a trava do K4K2A3: `update public.projetos set ativo = false where id = 'sol';`. Depois de implantar o `estudio-motor` do ramo `entrega/k4k2a3-f2`, a recusa já é automática (403), e este passo vira só conferência. | Renato | `select id, ativo from public.projetos where id = 'sol'` → `false`, ou o Motor responde 403 a `{acao:"pedido", projeto:"sol"}` |

**Se só der tempo de um passo, é o 1:** sem janela, nada é acionado.

**Volta do corte:**
- reabrir janela exige nova JANELA/2 assinada;
- devolver o `sol` = `proposta-escopo-sol.sql`;
- religar o Motor = `ativo = true`.

Nenhum passo apaga tarefa, ordem ou evento.

**K-2:** "só o Renato" é procedimento. Esses SQL rodam com qualquer papel que tenha UPDATE. Aceito em HML (parecer D3).

**K-3:** a contraprova **C2-b** (JANELA/2 com o D3 recusada pela política) roda **antes** de qualquer desbloqueio do D3 para o canal segregado (passo 5 do §5 do 5f37055).

---

## Etapa C2 / I4 — contraprovas reais do G1EB1T (antes do ensaio SOL)

**Pré-requisito:** a passkey do Renato numa JANELA/2 com `dev1-claude = 1` e escopo = **uma** tarefa X.

Nenhuma contraprova gera /fire: a recusa vem do gatilho `acionamento_guarda`, antes do envio.

| # | Ação (Joana, MCP) | Esperado | Evidência |
|---|---|---|---|
| C2-a | Ordem `executar` para D1 numa tarefa **Y ≠ X**, com a janela aberta | Impedimento `escopo` ("fora do escopo assinado da janela"); `usados_janela` continua 0 | `ordem_atividade` da ordem + `_central_saldo('dev1-claude')` antes e depois |
| C2-b | Abrir JANELA/2 com `desenvolvedor-2` ou `desenvolvedor-3` | Recusa (política bloqueada); nenhuma janela criada | Resposta da função + `select count(*) from pts_hml.janelas where …` |
| C2-c | Com a janela de 1 já usada pela ordem legítima do ensaio, uma 2ª ordem em X | Impedimento `janela` ("quantidade autorizada na janela já usada (1 de 1)") | Igual a C2-a |
| C2-d | Leitura: `_central_saldo` para D1, D2 e D3 | D2 e D3 `bloqueado`; D1 dentro do teto 24 h | Saída anexada |

A C2-c só acontece depois do ensaio SOL autorizado, porque a 1ª ordem gasta o acionamento.

As C2-a, C2-b e C2-d podem rodar antes, sem custo.
