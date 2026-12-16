#!/bin/bash
# Suíte da ORD-20261216-9B25S04M (A1 fila por intervalo v5.12 + A3 registro MAESTRO v5.13). Tudo LOCAL e descartável:
# um PostgreSQL 16 temporário (só socket), sem rede para banco real, sem segredo, custo zero.
#  base = od015 (v1→v5.10, ramo origin/od015) + v5.11 (ramo origin/entrega/ord-20261215-z22cpk2t) + stubs/fixtures da suíte v5.11
#  1 A1   10_testes_a1.sql      (base + v5.12 + v5.13)
#  2 A3   20_testes_a3.sql      (mesmo banco)
#  3 volta 30_testes_volta.sql  (P-3: recusa com disparo em voo, sem drop, sem perda; reaplicação)
#  4 concorrência real 2 sessões 40_concorrencia.sh (A1-2, A3-1, A3-4)
#  5 regressão: suíte SQL da v5.11 (126) e a concorrência T1 da v5.11 com a v5.12 + v5.13 aplicadas
#  6 contraprova: 51/52 FALHAM na base sem v5.12/v5.13 e PASSAM com elas
#  7 node: protocolo/maestro/teste (A2 já no main) — nada mudou ali, roda como regressão
# Requisitos: PostgreSQL 16 (initdb/pg_ctl/psql), git com os ramos acima (ou OD015_DIR / V511_DIR com as pastas supabase/), Node 22.
set -uo pipefail
RAIZ=$(cd "$(dirname "$0")/../../.." && pwd); T="$RAIZ/supabase/testes/v5_12"
PGBIN=${PGBIN:-$(ls -d /usr/lib/postgresql/16/bin 2>/dev/null || dirname "$(command -v pg_ctl)")}
TMP=$(mktemp -d /tmp/v512.XXXXXX); chmod 755 "$TMP"; PORTA=${PORTA:-55442}
RES=(); falhou=0
marca() { RES+=("$1"); [[ "$1" == FALHOU* ]] && falhou=1; echo "== $1"; }
limpar() { [ -f "$TMP/data/postmaster.pid" ] && run_pg "$PGBIN/pg_ctl -D $TMP/data -m immediate stop" >/dev/null 2>&1; rm -rf "$TMP"; }
trap limpar EXIT
if [ "$(id -u)" = 0 ]; then chown -R postgres "$TMP"; run_pg() { su postgres -c "$1"; }; PGU=postgres; else run_pg() { bash -c "$1"; }; PGU=$(id -un); fi

pegar() {   # $1 = variável com pasta pronta, $2 = ramo, $3 = destino
  if [ -n "$1" ]; then echo "$1"; return; fi
  git -C "$RAIZ" fetch -q origin "$2" 2>/dev/null || true
  mkdir -p "$3"; git -C "$RAIZ" archive "origin/$2" supabase | tar -x -C "$3" || return 1
  echo "$3"
}
OD=$(pegar "${OD015_DIR:-}" od015 "$TMP/od015") || { marca "FALHOU sem o ramo od015"; exit 1; }
V5=$(pegar "${V511_DIR:-}" entrega/ord-20261215-z22cpk2t "$TMP/v511") || { marca "FALHOU sem o ramo da v5.11"; exit 1; }
echo "od015 = $(git -C "$RAIZ" rev-parse origin/od015 2>/dev/null || echo "$OD")"
echo "v5.11 = $(git -C "$RAIZ" rev-parse origin/entrega/ord-20261215-z22cpk2t 2>/dev/null || echo "$V5")"
echo "este ramo = $(git -C "$RAIZ" rev-parse HEAD)"
CADEIA="pts_hml.sql pts_hml_complementos.sql pts_hml_v1_validade.sql pts_hml_joana.sql pts_hml_v2_api.sql pts_hml_v2_complementos.sql pts_hml_v2_motor.sql
 pts_hml_v2_faltantes.sql pts_hml_v2_seguranca.sql pts_hml_v3.sql pts_hml_v4.sql pts_hml_v4_1.sql pts_hml_v5.sql pts_hml_joana_v2.sql pts_hml_v5_1.sql
 pts_hml_v5_2_vigia.sql pts_hml_v5_3_custodia.sql pts_hml_v5_4_custodia_cadeia.sql pts_hml_v5_5_central.sql pts_hml_v5_6_ordens_assinadas.sql
 pts_hml_v5_7_central_autonoma.sql pts_hml_v5_8_janela.sql pts_hml_v5_9_janela_correcoes.sql pts_hml_v5_10_central_impedimentos.sql"

run_pg "$PGBIN/initdb -D $TMP/data -A trust -U $PGU >/dev/null && $PGBIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP -c listen_addresses=' -l $TMP/log -w start >/dev/null" || { marca "FALHOU ao subir o PG16"; exit 1; }
PSQL="psql -X -h $TMP -p $PORTA -U $PGU"
aplica() { $PSQL -d "$1" -q -v ON_ERROR_STOP=1 -f "$2" >/dev/null 2>"$TMP/err" || { echo "erro em $2:"; grep -v NOTICE "$TMP/err" | head -3; return 1; }; }
montar() {   # $1 = banco, $2 = "novo" para aplicar v5.12 + v5.13
  $PSQL -q -c "create database $1" >/dev/null || return 1
  aplica "$1" "$V5/supabase/testes/v5_11/00_stubs_supabase.sql" || return 1
  for f in $CADEIA; do
    sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- (stub local) &/I' "$OD/supabase/$f" > "$TMP/f.sql"; aplica "$1" "$TMP/f.sql" || { echo "($f)"; return 1; }
  done
  aplica "$1" "$V5/supabase/pts_hml_v5_11_central_fila.sql" && aplica "$1" "$V5/supabase/testes/v5_11/05_fixtures.sql" || return 1
  if [ "${2:-}" = novo ]; then aplica "$1" "$RAIZ/supabase/pts_hml_v5_12_fila_intervalo.sql" && aplica "$1" "$RAIZ/supabase/pts_hml_v5_13_registro_maestro.sql" || return 1; fi
}
roda() {   # $1 banco, $2 arquivo, $3 marca de fim, $4 rótulo
  (cd "$T" && $PSQL -d "$1" -o /dev/null -f "$2") > "$TMP/out" 2>&1
  local n; n=$(grep -c "NOTICE:  ok - " "$TMP/out")
  if grep -q "$3" "$TMP/out"; then marca "ok $4: $n asserções"; else grep -E "FALHOU|ERROR" "$TMP/out" | grep -v "em voo\|aborted" | head -3; marca "FALHOU $4 (depois de $n ok)"; fi
}

# 1-3
if montar t1 novo; then
  marca "ok base PG16 $($PSQL -At -c 'show server_version') (od015 v1→v5.10 + v5.11) + v5.12 + v5.13 aplicadas"
  roda t1 10_testes_a1.sql FIM_A1_OK "A1 fila por intervalo (v5.12)"
  roda t1 20_testes_a3.sql FIM_A3_OK "A3 registro transacional MAESTRO (v5.13)"
  roda t1 30_testes_volta.sql FIM_VOLTA_OK "volta sem perda + reaplicação"
else marca "FALHOU ao montar o banco"; fi
# 4
if montar t2 novo; then out=$(PSQL="$PSQL -d t2" "$T/40_concorrencia.sh" 2>&1); echo "$out"; n=$(echo "$out" | grep -c "^ok - ")
  [[ "$out" != *FALHOU* && $n -ge 4 ]] && marca "ok concorrência real 2 sessões: $n/4" || marca "FALHOU concorrência"; fi
# 5 regressão v5.11
if montar t3 novo; then
  (cd "$V5/supabase/testes/v5_11" && $PSQL -d t3 -o /dev/null -f 10_testes_v5_11.sql) > "$TMP/out" 2>&1
  n=$(grep -c "NOTICE:  ok - " "$TMP/out"); grep -q FIM_V511_OK "$TMP/out" && marca "ok regressão: suíte SQL v5.11 com v5.12+v5.13 ($n asserções)" || marca "FALHOU regressão v5.11 (depois de $n)"
fi
if montar t4 novo; then out=$(PSQL="$PSQL -d t4" bash "$V5/supabase/testes/v5_11/30_concorrencia.sh" 2>&1); [[ "$out" == *"ok - T1 concorrência"* ]] && marca "ok regressão: concorrência T1 da v5.11 com v5.12+v5.13" || { echo "$out" | tail -2; marca "FALHOU regressão concorrência v5.11"; }; fi
# 6 contraprova
if montar cbase && montar cnovo novo; then
  for t in 51_contraprova_a1 52_contraprova_a3; do
    (cd "$T" && $PSQL -d cbase -o /dev/null -f $t.sql) > "$TMP/out" 2>&1; b=$(grep -c "FALHOU: CONTRAPROVA" "$TMP/out")
    (cd "$T" && $PSQL -d cnovo -o /dev/null -f $t.sql) > "$TMP/out" 2>&1; nv=$(grep -c "FIM_CONTRAPROVA" "$TMP/out")
    [ "$b" = 1 ] && [ "$nv" = 1 ] && marca "ok contraprova $t: FALHA na base v5.11 e PASSA com v5.12/v5.13" || marca "FALHOU contraprova $t (base falhou=$b, novo passou=$nv)"
  done
fi
# 7 node
n7=$(cd "$RAIZ" && node --test protocolo/maestro/teste/*.test.mjs 2>&1 | awk '/^# (pass|fail)/{printf "%s=%s ", $2, $3}')
[[ "$n7" == *"fail=0"* ]] && marca "ok node (regressão A2): $n7" || marca "FALHOU node: $n7"

echo; echo "RESUMO ORD-20261216-9B25S04M:"; printf '  %s\n' "${RES[@]}"
exit $falhou
