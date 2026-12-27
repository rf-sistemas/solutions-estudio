#!/bin/bash
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; N="node --experimental-strip-types --no-warnings $CQ/reinicio.mjs"; DIR=$($PSQL -tAc 'show data_directory'); U0=$($PSQL -tAc 'select pg_postmaster_start_time()')
$N antes "$X/estado.json" || exit 1
run_pg "$PGBIN/pg_ctl -D $DIR restart -w -m fast" > /dev/null || exit 1
U1=$($PSQL -tAc 'select pg_postmaster_start_time()'); [ "$U0" != "$U1" ] || { echo "FALHA: o banco não reiniciou"; exit 1; }; echo "banco reiniciado: $U0 -> $U1"; $N depois "$X/estado.json" && echo "REINÍCIO OK"
