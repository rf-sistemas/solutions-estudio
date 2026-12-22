#!/bin/bash
# sobe o PG16 local e carrega: prelude (o que o Supabase já tem) → réplica do estudio_joana (HML, só leitura) → Joana integral v1
set -e; cd "$(dirname "$0")"; ./pg.sh down 2>/dev/null || true; ./pg.sh up
./pg.sh psql -q -f sql/prelude-teste-local.sql 2>&1 | grep -v NOTICE || true
./pg.sh psql -q -f "${REPLICA:-replica-estudio-joana.sql}"   # réplica do esquema do HML: fica no solutions-tests (privado)
./pg.sh psql -q -f sql/joana_integral_v1.sql
