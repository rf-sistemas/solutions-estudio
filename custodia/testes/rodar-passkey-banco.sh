#!/bin/bash
# D1 · L-1 — a passkey conferida no banco. PG16 descartável (só socket local). Uso (raiz do repositório): bash custodia/testes/rodar-passkey-banco.sh
# Compara, caso a caso, o veredito do banco (d1_passkey_confere) com o do conferidor oficial (conferir.mjs) e confere a volta exata.
set -euo pipefail; cd "$(dirname "$0")/../.."; R=$PWD
TMP=$(mktemp -d); chmod 755 "$TMP"; PORTA=${PORTA:-55931}; PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}
if [ "$(id -u)" = 0 ]; then chown -R postgres "$TMP"; run_pg() { su postgres -c "$1"; }; PGU=postgres; else run_pg() { bash -c "$1"; }; PGU=$(id -un); fi
run_pg "$PGBIN/initdb -D $TMP/data -A trust -U $PGU >/dev/null && $PGBIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP -c listen_addresses=' -l $TMP/log -w start >/dev/null"
trap 'run_pg "$PGBIN/pg_ctl -D $TMP/data stop -m fast" >/dev/null 2>&1; rm -rf "$TMP"' EXIT
export PSQL="psql -X -q -v ON_ERROR_STOP=1 -h $TMP -p $PORTA -U $PGU -d postgres"
git cat-file -e 3a314c8^{commit} 2>/dev/null || git fetch -q origin main
git show 3a314c8:joana-estudio-d4/testes/apoio/assinar.mjs > "$TMP/assinar.mjs"; export D1_ASSINAR="$TMP/assinar.mjs"
$PSQL -f supabase/testes/janela2/apoio/00_stubs_supabase.sql >/dev/null; $PSQL -c "create schema if not exists pts_hml" >/dev/null
fn() { $PSQL -At -c "select coalesce(md5(string_agg(md5(pg_get_functiondef(p.oid)) || coalesce(p.proacl::text,'-'), '' order by p.oid::regprocedure::text)), '-') from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'pts_hml'"; }
antes=$(fn)
node --input-type=module -e "import { CHAVE_TESTE } from '$TMP/assinar.mjs'; console.log(JSON.stringify(CHAVE_TESTE))" > "$TMP/chave.json"
node custodia/sql/gerar-chave-banco.mjs "$TMP/chave.json" | $PSQL -f - >/dev/null; $PSQL -f custodia/sql/d1_passkey_banco.sql >/dev/null
node --test --test-reporter=spec custodia/testes/passkey-banco.test.mjs 2>&1 | sed '/failing tests/,$d' | grep -E '^(✔|✖)|PB-11 média' | sed -E 's/ \([0-9.]+ms\)$//' | tee "$TMP/r"
$PSQL -f custodia/sql/d1_passkey_banco_volta.sql >/dev/null; depois=$(fn)
echo "== volta: $( [ "$antes" = "$depois" ] && echo 'funções e permissões idênticas às de antes ✔' || echo 'DIFERENTE ✖')"
n=$(grep -c "^✔" "$TMP/r" || true); t=$(grep -cE "^(✔|✖)" "$TMP/r" || true); echo "passkey no banco $n/$t"; [ "$n" = "$t" ] && [ "$t" -gt 0 ] && [ "$antes" = "$depois" ]
