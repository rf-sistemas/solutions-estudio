#!/bin/bash
# bash leitura-ritmo-d4/testes/rodar.sh   Node 22 e PostgreSQL 16; sem rede além do git. Só laboratório.
source "$(dirname "${BASH_SOURCE[0]}")/base.sh"
for f in "public.pts_central_leitura(text,jsonb)" "public.pts_central(text,jsonb)" "public.pts_central_d4(text,jsonb)" "pts_hml.d1_sessao_encerrada(text)" "pts_hml.d1_no_intervalo(text,timestamptz,integer)"; do
  echo "md5 na bancada, antes da correção: $f $($PSQL -d hoje -At -c "select md5(prosrc) from pg_proc where oid = '$f'::regprocedure")"; done
node --test --experimental-strip-types --no-warnings --test-reporter=spec ${FILTRO:+--test-name-pattern="$FILTRO"} "$RAIZ_LR/leitura-ritmo-d4/testes/leitura.test.mjs"
