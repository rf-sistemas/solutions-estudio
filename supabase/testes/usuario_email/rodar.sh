#!/bin/bash
# NZ1PNT · correção 7789ef5 — PG16 descartável. Uso (raiz): ./supabase/testes/usuario_email/rodar.sh [arquivo_aplicar] [arquivo_volta]
set -uo pipefail
R=$(cd "$(dirname "$0")/../../.." && pwd); T="$R/supabase/testes/usuario_email"
AP=${1:-$R/supabase/procedimentos/nz1pnt_usuario_email.sql}; VO=${2:-$R/supabase/procedimentos/nz1pnt_usuario_email_volta.sql}
PGB=/usr/lib/postgresql/16/bin; D=$(mktemp -d /tmp/ue.XXXX); PORTA=${PORTA:-55611}
if [ "$(id -u)" = 0 ]; then chmod 755 "$D"; chown -R postgres "$D"; run_pg() { su postgres -c "$1"; }; else run_pg() { bash -c "$1"; }; fi
run_pg "$PGB/initdb -D $D/db -U postgres -A trust >/dev/null && $PGB/pg_ctl -D $D/db -o '-p $PORTA -k $D -c listen_addresses=' -l $D/log -w start >/dev/null" || exit 2
P="psql -X -q -h $D -p $PORTA -U postgres -d postgres"
$P -v ON_ERROR_STOP=1 -f "$T/base.sql" >/dev/null 2>&1 || { echo "base falhou"; exit 2; }
saida=$($P -v aplicar="$AP" -v volta="$VO" -f "$T/testes.sql" 2>&1 | grep -v -E "^(BEGIN|COMMIT|ROLLBACK|DO|INSERT|UPDATE|DELETE|CREATE)" )
echo "$saida" | grep -E "ok  |FALHA|TOTAL|ERROR" | grep -v "conferência falhou\|já existe OUTRA conta\|current transaction is aborted" 
run_pg "$PGB/pg_ctl -D $D/db stop -m fast" >/dev/null; rm -rf "$D"
echo "$saida" | grep -q "TOTAL 11/11"
