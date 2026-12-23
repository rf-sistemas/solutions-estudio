#!/bin/bash
# PIL-01: testes num Postgres 16 DESCARTÁVEL (só socket local, sem rede, dados fictícios). Nunca aponta para banco real.
# O contrato (tabelas e funções da Central) vem do próprio repositório, do commit fixo que a ORD-20261219-9CZ5E1FS registra como base do HML.
# Uso, na raiz do repositório: bash protocolo/pil01-resumo-noite/testes/rodar.sh
set -euo pipefail
CONTRATO=0011b750426117e8fdf6094fd6c98f7a53f64ac9
T=$(cd "$(dirname "$0")" && pwd); D=$(dirname "$T"); R=$(git -C "$T" rev-parse --show-toplevel); PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}
git -C "$R" cat-file -e "$CONTRATO^{commit}" 2>/dev/null || git -C "$R" fetch -q origin "$CONTRATO"
TMP=$(mktemp -d); chmod 755 "$TMP"; mkdir "$TMP/c"; git -C "$R" archive "$CONTRATO" supabase | tar -x -C "$TMP/c"
if [ "$(id -u)" = 0 ]; then mkdir "$TMP/pg"; chown postgres "$TMP/pg"; pg() { su postgres -c "$1"; }; U=postgres; else mkdir "$TMP/pg"; pg() { bash -c "$1"; }; U=$(id -un); fi
pg "$PGBIN/initdb -D $TMP/pg/d -A trust -U $U >/dev/null && $PGBIN/pg_ctl -D $TMP/pg/d -o '-k $TMP/pg -c listen_addresses= -c fsync=off' -l $TMP/pg/log -w start >/dev/null"
trap 'pg "$PGBIN/pg_ctl -D $TMP/pg/d stop -m immediate" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
export PGOPTIONS='-c client_min_messages=warning'; P="psql -X -q -v ON_ERROR_STOP=1 -h $TMP/pg -U $U"; C="$TMP/c/supabase"
$P -d postgres -c 'create database base'
$P -d base -f "$C/testes/janela2/apoio/00_stubs_supabase.sql" >/dev/null
for f in $(grep -E '^pts_hml' "$C/ORDEM.txt") pts_hml_janela2_g1eb1t.sql; do
  sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "$C/$f" | $P -d base >/dev/null 2>"$TMP/err" || { echo "erro no contrato: $f"; head -3 "$TMP/err"; exit 1; }
done
$P -d base -f "$C/testes/janela2/apoio/05_fixtures.sql" >/dev/null
$P -d base -f "$T/10_ficticios.sql" >/dev/null
echo "== contrato $CONTRATO montado em $($P -d base -Atc 'show server_version')"
estado() { "$PGBIN/pg_dump" -h "$TMP/pg" -U "$U" "$1" | grep -vE '^\\(un)?restrict' | sha256sum | cut -c1-64; }
antes=$(estado base)
$P -d postgres -c 'create database t template base'; $P -d t -f "$D/resumo_noite.sql"; $P -d t -f "$D/resumo_noite.sql"
com=$(estado t); $P -d t -Atc "select pts_hml.resumo_noite(), pts_hml.resumo_noite('2026-12-10 21:00Z','2026-12-11 09:00Z')" >/dev/null
falhas=0; ok() { if [ "$1" = "$2" ]; then echo "OK    $3"; else echo "FALHA $3"; falhas=1; fi; }
ok "$com" "$(estado t)" "L01  chamar a função não muda um byte do banco (pg_dump igual)"
$P -d postgres -c 'create database v template t'; $P -d v -f "$D/resumo_noite_volta.sql"
ok "$antes" "$(estado v)" "V01  a volta devolve o banco ao estado de antes (pg_dump igual)"
$P -d postgres -c 'create database s template t'
$P -d s -f "$T/20_testes.sql" | tee "$TMP/saida"; grep -q '^FALHA' "$TMP/saida" && falhas=1
ok "$(grep -c '^OK' "$TMP/saida")" 29 "T00  os 29 testes SQL rodaram"
echo "== contraprovas: cada regra estragada de propósito tem de ser pega"
mut() { # id, trecho original, trecho trocado
  python3 - "$D/resumo_noite.sql" "$TMP/$1.sql" "$2" "$3" <<'PY' || { echo "FALHA $1 trecho não encontrado"; falhas=1; return; }
import sys; a,b,x,y=sys.argv[1:]; s=open(a).read(); assert x in s; open(b,"w").write(s.replace(x,y))
PY
  $P -d postgres -c "create database $1 template base"; $P -d "$1" -f "$TMP/$1.sql"
  if $P -d "$1" -f "$T/20_testes.sql" >"$TMP/$1.out" 2>&1 && ! grep -q '^FALHA' "$TMP/$1.out"; then echo "FALHA $1 passou despercebida: $2"; falhas=1
  else echo "OK    $1 pega por: $(grep -oE '^FALHA [A-Z0-9]+' "$TMP/$1.out" | cut -d' ' -f2 | paste -sd, || true)$(grep -m1 -o 'ERROR.*' "$TMP/$1.out" || true)"; fi; }
mut m1 "a.em >= ini and a.em < corte" "a.em > ini and a.em < corte"
mut m2 "a.em >= ini and a.em < corte" "a.em >= ini and a.em <= corte"
mut m3 "where o.tipo <> 'controle' and o.criada_em" "where o.criada_em"
mut m4 "where final_id is null or id <= final_id" ""
mut m5 "coalesce(o.expira_em <= corte, false)" "false"
mut m6 "set timezone = 'America/Bahia'" "set timezone = 'UTC'"
mut m7 "where o.estado_corte = s.estado" "where o.estado_registro = s.estado"
mut m8 "from public, anon, authenticated, service_role" "from anon"
mut m9 "stable security invoker" "volatile security definer"
mut m10 "o.estado_corte <> o.estado_registro" "false"
[ $falhas = 0 ] && echo "TUDO OK" || { echo "HÁ FALHAS"; exit 1; }
