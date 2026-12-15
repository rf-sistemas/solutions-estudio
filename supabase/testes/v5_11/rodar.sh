#!/bin/bash
# Suíte completa da ORD-20261215-Z22CPK2T (central v5.11). Tudo LOCAL e descartável: um Postgres 16 temporário, sem rede para o banco real.
#  1 núcleo JS (node:test): 19 testes da SEW4K2EM (F3 com parâmetros reais) + 8 das correções do D3
#  2 ponte v2: token da sessão só em pedido cifrado (2)
#  3 SQL PG16: od015 (v1→v5.10, do ramo od015) + v5.11 + fixtures → 10_testes_v5_11.sql; depois 20_testes_volta.sql (volta e reaplicação)
#  4 SQL PG16: concorrência real de duas sessões (30_concorrencia.sh)
#  5 Deno: peça da função (central_v511.ts) — unidade e integração no mesmo PG16
#  6 o patch do od015 aplica limpo e carrega o mesmo central_v511.ts deste ramo
# Requisitos: PostgreSQL 16 (initdb/pg_ctl/psql), Node 22, Deno 2 (DENO=caminho, opcional: sem Deno a etapa 5 é PULADA e o resultado diz isso),
# git com o ramo origin/od015 (ou OD015_DIR=<pasta com supabase/*.sql do od015>).
# Uso: supabase/testes/v5_11/rodar.sh
set -uo pipefail
RAIZ=$(cd "$(dirname "$0")/../../.." && pwd); T="$RAIZ/supabase/testes/v5_11"
PGBIN=${PGBIN:-$(ls -d /usr/lib/postgresql/16/bin 2>/dev/null || dirname "$(command -v pg_ctl)")}
DENO=${DENO:-$(command -v deno || true)}
TMP=$(mktemp -d /tmp/v511.XXXXXX); chmod 755 "$TMP"; PORTA=${PORTA:-55432}
RES=(); falhou=0
marca() { RES+=("$1"); [[ "$1" == FALHOU* ]] && falhou=1; echo "== $1"; }
limpar() { [ -f "$TMP/data/postmaster.pid" ] && run_pg "$PGBIN/pg_ctl -D $TMP/data -m immediate stop" >/dev/null 2>&1; rm -rf "$TMP"; }
trap limpar EXIT
if [ "$(id -u)" = 0 ]; then chown -R postgres "$TMP"; run_pg() { su postgres -c "$1"; }; PGU=postgres; else run_pg() { bash -c "$1"; }; PGU=$(id -un); fi

# 1-2 Node
n1=$(cd "$RAIZ" && node --test central/teste/*.test.mjs 2>&1 | awk '/^# (pass|fail)/{printf "%s=%s ", $2, $3}')
[[ "$n1" == *"fail=0"* ]] && marca "ok núcleo JS: $n1" || marca "FALHOU núcleo JS: $n1"
n2=$(cd "$RAIZ" && node --test ponte/v2/teste/*.test.mjs 2>&1 | awk '/^# (pass|fail)/{printf "%s=%s ", $2, $3}')
[[ "$n2" == *"fail=0"* ]] && marca "ok ponte: $n2" || marca "FALHOU ponte: $n2"

# od015: arquivos SQL do ramo vigente
OD=${OD015_DIR:-}
if [ -z "$OD" ]; then
  git -C "$RAIZ" fetch -q origin od015 2>/dev/null || true
  OD="$TMP/od015"; mkdir -p "$OD"; git -C "$RAIZ" archive origin/od015 supabase | tar -x -C "$OD" || { marca "FALHOU sem o ramo od015"; exit 1; }
  echo "od015 = $(git -C "$RAIZ" rev-parse origin/od015)"
fi
CADEIA="pts_hml.sql pts_hml_complementos.sql pts_hml_v1_validade.sql pts_hml_joana.sql pts_hml_v2_api.sql pts_hml_v2_complementos.sql pts_hml_v2_motor.sql
 pts_hml_v2_faltantes.sql pts_hml_v2_seguranca.sql pts_hml_v3.sql pts_hml_v4.sql pts_hml_v4_1.sql pts_hml_v5.sql pts_hml_joana_v2.sql pts_hml_v5_1.sql
 pts_hml_v5_2_vigia.sql pts_hml_v5_3_custodia.sql pts_hml_v5_4_custodia_cadeia.sql pts_hml_v5_5_central.sql pts_hml_v5_6_ordens_assinadas.sql
 pts_hml_v5_7_central_autonoma.sql pts_hml_v5_8_janela.sql pts_hml_v5_9_janela_correcoes.sql pts_hml_v5_10_central_impedimentos.sql"

# Postgres 16 temporário (só socket local)
run_pg "$PGBIN/initdb -D $TMP/data -A trust -U $PGU >/dev/null && $PGBIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP -c listen_addresses=' -l $TMP/log -w start >/dev/null" || { marca "FALHOU ao subir o PG16"; exit 1; }
PSQL="psql -X -h $TMP -p $PORTA -U $PGU"
montar() {   # $1 = banco
  $PSQL -q -c "create database $1" >/dev/null || return 1
  $PSQL -d "$1" -q -v ON_ERROR_STOP=1 -f "$T/00_stubs_supabase.sql" >/dev/null || return 1
  for f in $CADEIA; do
    sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- (stub local) &/I' "$OD/supabase/$f" | $PSQL -d "$1" -q -v ON_ERROR_STOP=1 -f - >/dev/null 2>"$TMP/err" || { echo "erro em $f:"; grep -v NOTICE "$TMP/err" | head -3; return 1; }
  done
  $PSQL -d "$1" -q -v ON_ERROR_STOP=1 -f "$RAIZ/supabase/pts_hml_v5_11_central_fila.sql" >/dev/null 2>"$TMP/err" || { grep -v NOTICE "$TMP/err" | head -3; return 1; }
  $PSQL -d "$1" -q -v ON_ERROR_STOP=1 -f "$T/05_fixtures.sql" >/dev/null 2>"$TMP/err" || { grep -v NOTICE "$TMP/err" | head -3; return 1; }
}
# 3 SQL
if montar t1; then
  marca "ok od015 (v1→v5.10) + v5.11 aplicados no PG16 $($PSQL -At -c 'show server_version')"
  (cd "$T" && $PSQL -d t1 -o /dev/null -f 10_testes_v5_11.sql) > "$TMP/sql.out" 2>&1
  n=$(grep -c "NOTICE:  ok - " "$TMP/sql.out"); grep -q "FIM_V511_OK" "$TMP/sql.out" && marca "ok SQL v5.11: $n asserções" || { grep -E "ERROR|FALHOU" "$TMP/sql.out" | head -3; marca "FALHOU SQL v5.11 (depois de $n ok)"; }
  (cd "$T" && $PSQL -d t1 -o /dev/null -f 20_testes_volta.sql) > "$TMP/volta.out" 2>&1
  n=$(grep -c "NOTICE:  ok - " "$TMP/volta.out"); grep -q "FIM_VOLTA_OK" "$TMP/volta.out" && marca "ok volta + reaplicação: $n asserções" || { grep -E "ERROR|FALHOU" "$TMP/volta.out" | head -3; marca "FALHOU volta (depois de $n ok)"; }
else marca "FALHOU ao montar o banco"; fi
# 4 concorrência
if montar t2; then out=$(PSQL="$PSQL -d t2" "$T/30_concorrencia.sh" 2>&1); echo "$out" | tail -2; [[ "$out" == *"ok - T1 concorrência"* ]] && marca "ok concorrência (2 sessões)" || marca "FALHOU concorrência"; fi
# 5 Deno
if [ -n "$DENO" ] && montar t3; then
  out=$(cd "$RAIZ/supabase/functions/pts-hml" && PGHOST=$TMP PGPORT=$PORTA PGUSER=$PGU PGDATABASE=t3 "$DENO" test -A --no-check=remote central_v511.test.ts 2>&1 | grep -vE "Download")
  r=$(echo "$out" | sed 's/\x1b\[[0-9;]*m//g' | grep -E "^ok \||^FAILED|passed" | tail -1)
  [[ "$r" == ok* ]] && marca "ok Deno: $r" || { echo "$out" | tail -15; marca "FALHOU Deno: $r"; }
else marca "PULADO Deno (sem binário: defina DENO=…)"; fi
# 6 patch do od015
W="$TMP/wt"; if git -C "$RAIZ" worktree add -q --detach "$W" origin/od015 2>/dev/null; then
  if git -C "$W" apply "$RAIZ/docs/acionamento/ord-20261215-z22cpk2t-od015.patch" && cmp -s "$W/supabase/functions/pts-hml/central_v511.ts" "$RAIZ/supabase/functions/pts-hml/central_v511.ts"
  then marca "ok patch aplica limpo no od015 $(git -C "$W" rev-parse --short HEAD) e leva o mesmo central_v511.ts"; else marca "FALHOU patch do od015"; fi
  git -C "$RAIZ" worktree remove --force "$W"
else marca "PULADO patch (sem origin/od015)"; fi

echo; echo "RESUMO ORD-20261215-Z22CPK2T:"; printf '  %s\n' "${RES[@]}"
exit $falhou
