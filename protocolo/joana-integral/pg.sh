#!/bin/bash
# PG16 local descartável: pg.sh up|down|psql
PG=/usr/lib/postgresql/16/bin; D=/tmp/pg-joana; P=55433
case $1 in
 up) rm -rf $D; mkdir -p $D; chmod 777 $D; su nobody -s /bin/bash -c "$PG/initdb -D $D/db -A trust -U t --locale=C >/dev/null && $PG/pg_ctl -D $D/db -l $D/log -o '-p $P -k $D -c listen_addresses=' -w start >/dev/null";;
 down) su nobody -s /bin/bash -c "$PG/pg_ctl -D $D/db -m fast -w stop >/dev/null"; rm -rf $D;;
 psql) shift; $PG/psql -h $D -p $P -U t -d postgres -v ON_ERROR_STOP=1 "$@";;
esac
