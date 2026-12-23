#!/bin/bash
# D1 · L-2 — janela conferida no banco, sobre a Central v5.10 + JANELA/2 (autonomia-d4/testes/base.sh, PG16 descartável).
# Uso (raiz do repositório): bash custodia/testes/rodar-janela-banco.sh   ·  D1_JANELAS_REAIS=<json> D1_CHAVE_REAL=<json> para o JN-07.
set -uo pipefail; cd "$(dirname "$0")/../.."; export PORTA=${PORTA:-55944}; source autonomia-d4/testes/base.sh; set +e
git show 3a314c8:joana-estudio-d4/testes/apoio/assinar.mjs > "$TMP/assinar.mjs"; export D1_ASSINAR="$TMP/assinar.mjs"
node --input-type=module -e "import { CHAVE_TESTE } from '$TMP/assinar.mjs'; console.log(JSON.stringify(CHAVE_TESTE))" > "$TMP/chave.json"
fn() { $PSQL -d $1 -At -c "select md5(string_agg(md5(pg_get_functiondef(p.oid)) || coalesce(p.proacl::text,'-'), '' order by p.oid::regprocedure::text)) from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname in ('pts_hml','public')"; }
ap() { local d=$1; shift; for f in "$@"; do $PSQL -d $d -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>"$TMP/err" || { echo "FALHA ao aplicar $f"; grep -v NOTICE "$TMP/err" | head -5; exit 1; }; done; }
antes=$(fn jbase); [ -n "${D1_JANELAS_REAIS:-}" ] && $PSQL -q -c "create database jreal template jbase"
node custodia/sql/gerar-chave-banco.mjs "$TMP/chave.json" > "$TMP/chave.sql"; ap jbase "$TMP/chave.sql" custodia/sql/d1_passkey_banco.sql custodia/sql/d1_janela_passkey.sql
if [ -n "${D1_JANELAS_REAIS:-}" ]; then
  node custodia/sql/gerar-chave-banco.mjs "$D1_CHAVE_REAL" > "$TMP/real.sql"
  ap jreal "$TMP/real.sql" custodia/sql/d1_passkey_banco.sql custodia/sql/d1_janela_passkey.sql; export PSQL_REAL="$PSQL -d jreal"; fi
export PSQL="$PSQL -d jbase"
node --test --test-reporter=spec custodia/testes/janela-banco.test.mjs 2>&1 | sed '/failing tests/,$d' | grep -E '^(✔|✖|﹣)' | sed -E 's/ \([0-9.]+ms\)$//' | tee "$TMP/r"
PSQL=${PSQL% -d jbase}; ap jbase custodia/sql/d1_janela_passkey_volta.sql custodia/sql/d1_passkey_banco_volta.sql; depois=$(fn jbase)
echo "== volta: $( [ "$antes" = "$depois" ] && echo 'funções e permissões idênticas às de antes ✔' || echo 'DIFERENTE ✖')"
n=$(grep -c "^✔" "$TMP/r"); t=$(grep -cE "^(✔|✖)" "$TMP/r"); echo "janela no banco $n/$t"; [ "$n" = "$t" ] && [ "$antes" = "$depois" ]
