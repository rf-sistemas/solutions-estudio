#!/bin/bash
# D4 · DEV102 (segunda missão) — roda TODOS os testes do D4 num Postgres 16 descartável. Nunca aponta para o banco real.
# Uso (raiz do repositório): bash autonomia-d4/testes/rodar.sh
set -euo pipefail
R=$(cd "$(dirname "$0")/../.." && pwd); T="$R/autonomia-d4/testes"; cd "$R"
source "$T/base.sh"
OUT=$(mktemp -d); chmod 755 "$OUT"

# ---- Entrega 1: fila (cenário real + paridade JS × SQL) ----
$PSQL -q -c "create database fila template jbase"
$PSQL -d fila -q -v ON_ERROR_STOP=1 -f "$R/autonomia-d4/sql/d4_fila_classificada.sql" >/dev/null
$PSQL -d fila -q -v ON_ERROR_STOP=1 -f "$T/apoio/10_cenario_fila.sql" >/dev/null
$PSQL -d fila -At -c "select now()" > "$OUT/agora"
$PSQL -d fila -At -c "select public.pts_central('painel', '{\"dias\":3}')" > "$OUT/painel.json"
$PSQL -d fila -At -c "select coalesce(jsonb_agg(to_jsonb(f)), '[]') from pts_hml.d4_fila_classificada('$(cat "$OUT/agora")') f" > "$OUT/fila_sql.json"
$PSQL -d fila -At -c "select public.pts_central('minhas', '{\"emissor\":\"dev1-claude\"}')" > "$OUT/minhas.json"
# a proposta não escreve nada: md5 de ordens + atividade antes e depois de ler a fila 3 vezes
md5() { $PSQL -d fila -At -c "select md5((select string_agg(o::text, '|' order by id) from pts_hml.ordens o) || (select string_agg(a::text, '|' order by id) from pts_hml.ordem_atividade a))"; }
a=$(md5); for i in 1 2 3; do $PSQL -d fila -At -c "select public.pts_central_fila('{}')" >/dev/null; done; b=$(md5)
[ "$a" = "$b" ] && echo "F-S1 leitura da fila não altera ordens nem atividade ($a)" || { echo "F-S1 FALHA: a leitura alterou dados"; exit 1; }
$PSQL -d fila -At -c "select public.pts_central_fila('{\"agente\":\"dev1-claude\"}')->'contagem'" | grep -q '"vencida": 2' && echo "F-S2 pts_central_fila filtra por agente e conta 2 vencidas do D1" || { echo "F-S2 FALHA"; exit 1; }
# idempotência e volta da proposta
$PSQL -d fila -q -v ON_ERROR_STOP=1 -f "$R/autonomia-d4/sql/d4_fila_classificada.sql" >/dev/null && echo "F-S3 proposta reaplicável (idempotente)"
$PSQL -q -c "create database fila_volta template fila"
$PSQL -d fila_volta -q -v ON_ERROR_STOP=1 -c "drop function public.pts_central_fila(jsonb); drop function pts_hml.d4_fila_classificada(timestamptz); drop function pts_hml.d4_finalidade(text, text);"
lista() { $PSQL -d "$1" -At -c "select n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') '||md5(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('pts_hml','public') order by 1"; }
[ -z "$(diff <(lista jbase) <(lista fila_volta))" ] && echo "F-S4 volta = Central sem a proposta, função a função" || { echo "F-S4 FALHA"; exit 1; }

D4_PAINEL="$OUT/painel.json" D4_FILA_SQL="$OUT/fila_sql.json" D4_MINHAS="$OUT/minhas.json" D4_AGORA="$(cat "$OUT/agora")" \
  node --test --test-reporter=spec "$T/fila.test.mjs" "$T/mcp.test.mjs" "$T/coordenacao.test.mjs" "$T/disparador.test.mjs" "$T/autoria-github.test.mjs" "$T/v1b.test.mjs" 2>&1 | grep -E '^(✔|✖|ℹ (tests|pass|fail|skipped))' | sed -E 's/ \([0-9.]+ms\)$//'

# ---- Entrega 2/3: ciclo autônomo, retomada, duplicidade, vencimento e continuidade ----
source "$T/ciclo.sh"

# ---- 3ª missão: cenários do laboratório do D8 (sem copiar o laboratório) ----
bash "$T/d8.sh" 2>&1 | grep -E '^(✔|✖|﹣)' | sed -E 's/ \([0-9.]+ms\)$//'

# ---- mutações (a suíte de unidade pega cada regra quebrada) ----
bash "$T/mutacoes.sh"
