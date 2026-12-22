#!/bin/bash
# D1 · Joana integral v1.5 sobre o canal do D4 v5.5 (375f6f1) num Postgres 16 DESCARTÁVEL (mesmo caminho do banco-d454.sh da v1.3).
# base.sh do próprio D4 → banco d4 (v5.5) → "ji14" = d4 + Joana integral NA ORDEM DA IMPLANTAÇÃO (v1 → implantado → v1.1 → v1.2 → v1.3 → v1.4)
#   "ji"       = ji14 + v1.5                       (o que se propõe)
#   "ji_ordem" = ji + D4 v5.5 reaplicado por cima  (a outra ordem de implantação)
# SIMULADO só aqui: pg_net (vira NOTIFY) e o segredo do Vault. Uso: D4_WT=<worktree 375f6f1> bash v15/bin/banco-d455.sh
set -euo pipefail
: "${D4_WT:?}"; J=$(cd "$(dirname "$0")/../.." && pwd)
export TMPPG=${TMPPG:-/tmp/ji-d455} PORTA=${PORTA:-55831}
[ -d "$TMPPG/data" ] && { su postgres -c "/usr/lib/postgresql/16/bin/pg_ctl -D $TMPPG/data stop -m fast" >/dev/null 2>&1 || true; rm -rf "$TMPPG"; }
( cd "$D4_WT"; source joana-estudio-d4/testes/base.sh >/dev/null; trap - EXIT; echo "$PSQL" > "$TMPPG/psql" )
PSQL=$(cat "$TMPPG/psql")
$PSQL -q -c "create database ji14 template d4"
f() { $PSQL -d "$1" -q -v ON_ERROR_STOP=1 -1 -f "$2" >/dev/null 2>"$TMPPG/err" || { echo "FALHA $1 $2: $(grep -v NOTICE "$TMPPG/err" | head -3)"; exit 1; }; echo "OK    $1 ← $(basename "$2")"; }
f ji14 "$J/sql/joana_integral_v1.sql"
sed -E 's/^create table (prova_eventos\.)/create table if not exists \1/' "$J/v11/apoio-implantado.sql" > "$TMPPG/apoio.sql"; f ji14 "$TMPPG/apoio.sql"
for a in implantado-funcoes.sql implantado-prova_eventos.sql; do
  python3 -c "import sys; t=open(sys.argv[1]).read(); p=[x.strip() for x in t.split('-- ====') if x.strip()]; sys.stdout.write(';\n'.join(p)+';\n')" "$J/v11/$a" > "$TMPPG/$a"; f ji14 "$TMPPG/$a"
done
for a in v11/joana_integral_v1_1_tst.sql v12/joana_integral_v1_2_imagens.sql v13/joana_integral_v1_3_d4.sql v14/joana_integral_v1_4_imagens.sql; do f ji14 "$J/$a"; done
$PSQL -d ji14 -q -c "create or replace function net.http_post(url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb, headers jsonb default '{}'::jsonb, timeout_milliseconds integer default 5000)
  returns bigint language plpgsql as \$\$ declare i bigint := nextval('net.req_seq'); begin perform pg_notify('ji_net', body::text); return i; end \$\$;
  insert into vault.secrets (name, secret) values ('joana_integral_segredo', 'segredo-de-teste') on conflict do nothing;
  update joana_memoria.config set valor = '\"http://local/functions/v1/joana-integral-tst\"' where chave = 'url_funcao';
  update joana_memoria.config set valor = 'true' where chave = 'ligada';
  alter table estudio_joana.eventos enable trigger joana_integral_imediato;" >/dev/null
echo "OK    simulado: pg_net → NOTIFY, segredo de teste no Vault, TST ligado"
$PSQL -q -c "create database ji template ji14"; f ji "$J/v15/joana_integral_v1_5_d4v55.sql"; f ji "$J/v15/joana_integral_v1_5_d4v55.sql"
$PSQL -q -c "create database ji_ordem template ji"; f ji_ordem "$D4_WT/joana-estudio-d4/sql/d4_joana_estudio.sql"
$PSQL -q -c "create database ji_volta template ji"; f ji_volta "$J/v15/joana_integral_v1_5_d4v55_volta.sql"
echo "Postgres no ar: $PSQL"
