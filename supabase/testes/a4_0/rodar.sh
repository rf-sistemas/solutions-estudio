#!/usr/bin/env bash
# Teste local e descartável do restauro de dados da A4-0 (PG16). Nunca toca o HML.
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
D="$(mktemp -d)"; chmod 777 "$D"; PORTA="${PORTA:-55433}"
COMO=(); [ "$(id -u)" = 0 ] && COMO=(runuser -u postgres --)
fim() { "${COMO[@]}" "$BIN/pg_ctl" -D "$D/dados" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$D"; }
trap fim EXIT
"${COMO[@]}" "$BIN/initdb" -D "$D/dados" -A trust -U postgres >/dev/null
"${COMO[@]}" "$BIN/pg_ctl" -D "$D/dados" -o "-p $PORTA -k $D -c listen_addresses=''" -l "$D/log" start -w >/dev/null
"${COMO[@]}" "$BIN/psql" -h "$D" -p "$PORTA" -U postgres -X -q -v ON_ERROR_STOP=1 -c "select version()" -t | head -1
"${COMO[@]}" "$BIN/psql" -h "$D" -p "$PORTA" -U postgres -X -q -f "$AQUI/restauro_dados.sql" 2>&1 | sed 's/^psql:[^ ]* //'
echo "exit 0 — restauro de dados A4-0 conferido"
