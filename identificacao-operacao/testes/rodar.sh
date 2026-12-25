#!/bin/bash
# bash identificacao-operacao/testes/rodar.sh   PostgreSQL 16, Node 22, root; deno e rede para os EX. Banco descartável numa pasta temporária; nenhum existente é tocado.
#   SO=ID | EX = só o banco ou só a Edge · CASOS='ID-0[79]' = só esses · CONTRAPROVA=1 = tira uma regra por vez · HISTORICO=arquivo.csv = inclui o ID-14
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); D=$(mktemp -d /tmp/d8-op.XXXX); B=/usr/lib/postgresql/16/bin; PORTA=${PORTA:-55883}
chown postgres "$D"
su postgres -c "$B/initdb -D $D/data -A trust -U postgres >/dev/null && $B/pg_ctl -D $D/data -o '-p $PORTA -k $D -c listen_addresses= -c max_connections=80' -l $D/log -w start >/dev/null"
trap 'su postgres -c "$B/pg_ctl -D $D/data stop -m fast" >/dev/null; rm -rf "$D"' EXIT
export PSQL="psql -X -h $D -p $PORTA -U postgres"; cd "$AQUI"
[ -z "${CONTRAPROVA:-}" ] || { SO="${SO:-}" python3 contraprovas.py; exit; }
for f in ../sql/operacao.sql laboratorio.sql; do $PSQL -q -v ON_ERROR_STOP=1 -f $f; done
[ -z "${HISTORICO:-}" ] || { cp "$HISTORICO" "$D/historico-sinais.csv"; (cd "$D" && $PSQL -q -v ON_ERROR_STOP=1 -f "$AQUI/replay.sql"); }
N="node --test --experimental-strip-types --no-warnings --test-reporter=spec"; r=0
[ "${SO:-}" = EX ] || $N ${CASOS:+--test-name-pattern="$CASOS"} operacao.test.mjs || r=1
[ "${SO:-}" = ID ] || $N edge.test.mjs || r=1
exit $r
