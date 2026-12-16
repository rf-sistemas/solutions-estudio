#!/bin/bash
# Suíte da ORD-20261216-9B25S04M (A1 fila por intervalo v5.12 + A3 registro MAESTRO v5.13), ampliada na ORD-20261216-RYEKW9NL
# (A-01/A-02/A-03 da nota 151, proposta T3 v5.14, peça da função central_v512.ts). Tudo LOCAL e descartável:
# um PostgreSQL 16 temporário (só socket), sem rede para banco real, sem segredo, custo zero.
#  base = od015 (v1→v5.10, ramo origin/od015) + v5.11 (ramo origin/entrega/ord-20261215-z22cpk2t) + stubs/fixtures da suíte v5.11
#  1 A1   10_testes_a1.sql      (base + v5.12 + v5.13)
#  1b A-01/A-02/A-03 15_testes_a01.sql (mesmo banco: ambíguo 408/500/502/504 sem estorno nem redisparo; recusa 404/429/503/529 estorna; teto; truncate)
#  2 A3   20_testes_a3.sql      (mesmo banco)
#  2b A-03 25_testes_a03_maestro.sql (banco novo: truncate recusado; nota-âncora do PTS detecta perda de cauda e de âncoras)
#  3 volta 30_testes_volta.sql  (P-3: recusa com disparo em voo, sem drop, sem perda; reaplicação)
#  3b T3  60_testes_t3.sql      (banco novo com a v5.14 PROPOSTA: sem redisparo em retorno incerto; volta v5.14 → v5.13 → v5.12)
#  4 concorrência real 2 sessões 40_concorrencia.sh (A1-2, A3-1, A3-4, A-01 corrida de resultados 504 × 503)
#  5 regressão: suíte SQL da v5.11 (126) e a concorrência T1 da v5.11 com a v5.12 + v5.13 aplicadas
#  6 contraprova: 51/52 FALHAM na base sem v5.12/v5.13 e PASSAM com elas; 53 (504) FALHA na v5.12 anterior (ccf8aba1) e PASSA na
#    corrigida; 54 (T3) FALHA sem a v5.14 e PASSA com ela
#  7 node: protocolo/maestro/teste (A2 já no main) + central_v512.test.mjs (unidade e integração com o PG16 local)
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
  case "${2:-}" in
    novo|t3) aplica "$1" "$RAIZ/supabase/pts_hml_v5_12_fila_intervalo.sql" && aplica "$1" "$RAIZ/supabase/pts_hml_v5_13_registro_maestro.sql" || return 1
             if [ "$2" = t3 ]; then aplica "$1" "$RAIZ/supabase/pts_hml_v5_14_t3_sem_redisparo.sql" || return 1; fi ;;
    a5) aplica "$1" "$RAIZ/supabase/pts_hml_v5_12_fila_intervalo.sql" && aplica "$1" "$RAIZ/supabase/pts_hml_v5_13_registro_maestro.sql" &&
        aplica "$1" "$RAIZ/supabase/pts_hml_v5_15_fila_nao_enviado.sql" || return 1 ;;
    a5ant) aplica "$1" "$RAIZ/supabase/pts_hml_v5_12_fila_intervalo.sql" && aplica "$1" "$RAIZ/supabase/pts_hml_v5_13_registro_maestro.sql" || return 1
           git -C "$RAIZ" show "$A5ANT:supabase/pts_hml_v5_15_fila_nao_enviado.sql" > "$TMP/v515_ant.sql" && aplica "$1" "$TMP/v515_ant.sql" || return 1 ;;
    a5r2) aplica "$1" "$RAIZ/supabase/pts_hml_v5_12_fila_intervalo.sql" && aplica "$1" "$RAIZ/supabase/pts_hml_v5_13_registro_maestro.sql" || return 1
          git -C "$RAIZ" show "$A5R2:supabase/pts_hml_v5_15_fila_nao_enviado.sql" > "$TMP/v515_r2.sql" && aplica "$1" "$TMP/v515_r2.sql" || return 1 ;;
    ant) git -C "$RAIZ" show "$ANT:supabase/pts_hml_v5_12_fila_intervalo.sql" > "$TMP/v512_ant.sql" && git -C "$RAIZ" show "$ANT:supabase/pts_hml_v5_13_registro_maestro.sql" > "$TMP/v513_ant.sql" || return 1
         aplica "$1" "$TMP/v512_ant.sql" && aplica "$1" "$TMP/v513_ant.sql" || return 1 ;;
  esac
}
A5R2=0ecb70b   # v5.15 com R-2 e sem R-3 (entrega/a4-assistida, nota 158) — contraprova do R-3 (ORD-20261216-QFJVPEWQ)
A5ANT=2583684e053c3ad6f562b34bc47f0fdb44363e05   # v5.15 antes do R-2 (ORD-20261216-QB798VR7, nota 158)
ANT=ccf8aba1b15447818b981b603735ca00207e98c2   # entrega anterior (ORD-20261216-9B25S04M), auditada na nota 151
roda() {   # $1 banco, $2 arquivo, $3 marca de fim, $4 rótulo
  (cd "$T" && $PSQL -d "$1" -o /dev/null -f "$2") > "$TMP/out" 2>&1
  local n; n=$(grep -c "NOTICE:  ok - " "$TMP/out")
  if grep -q "$3" "$TMP/out"; then marca "ok $4: $n asserções"; else grep -E "FALHOU|ERROR" "$TMP/out" | grep -v "em voo\|aborted" | head -3; marca "FALHOU $4 (depois de $n ok)"; fi
}

# 1-3
if montar t1 novo; then
  marca "ok base PG16 $($PSQL -At -c 'show server_version') (od015 v1→v5.10 + v5.11) + v5.12 + v5.13 aplicadas"
  roda t1 10_testes_a1.sql FIM_A1_OK "A1 fila por intervalo (v5.12)"
  roda t1 15_testes_a01.sql FIM_A01_OK "A-01/A-02/A-03 fila: ambíguo sem estorno nem redisparo, recusa comprovada estorna, teto, truncate"
  roda t1 20_testes_a3.sql FIM_A3_OK "A3 registro transacional MAESTRO (v5.13)"
  roda t1 30_testes_volta.sql FIM_VOLTA_OK "volta sem perda + reaplicação"
else marca "FALHOU ao montar o banco"; fi
if montar t5 novo; then roda t5 25_testes_a03_maestro.sql FIM_A03_MAESTRO_OK "A-03 MAESTRO: truncate recusado + nota-âncora do PTS"; else marca "FALHOU ao montar t5"; fi
if montar t6 t3; then roda t6 60_testes_t3.sql FIM_T3_OK "T3 proposta v5.14: sem redisparo em retorno incerto + volta v5.14→v5.13→v5.12"; else marca "FALHOU ao montar t6 (v5.14)"; fi
# 4
if montar t2 novo; then out=$(PSQL="$PSQL -d t2" "$T/40_concorrencia.sh" 2>&1); echo "$out"; n=$(echo "$out" | grep -c "^ok - ")
  [[ "$out" != *FALHOU* && $n -ge 5 ]] && marca "ok concorrência real 2 sessões: $n/5" || marca "FALHOU concorrência"; fi
# 5 regressão v5.11
if montar t3 novo; then
  (cd "$V5/supabase/testes/v5_11" && $PSQL -d t3 -o /dev/null -f 10_testes_v5_11.sql) > "$TMP/out" 2>&1
  n=$(grep -c "NOTICE:  ok - " "$TMP/out"); grep -q FIM_V511_OK "$TMP/out" && marca "ok regressão: suíte SQL v5.11 com v5.12+v5.13 ($n asserções)" || marca "FALHOU regressão v5.11 (depois de $n)"
fi
if montar t4 novo; then out=$(PSQL="$PSQL -d t4" bash "$V5/supabase/testes/v5_11/30_concorrencia.sh" 2>&1); [[ "$out" == *"ok - T1 concorrência"* ]] && marca "ok regressão: concorrência T1 da v5.11 com v5.12+v5.13" || { echo "$out" | tail -2; marca "FALHOU regressão concorrência v5.11"; }; fi
# 6 contraprova (cada uma em bancos próprios: $1 = antes, $2 = depois)
contra() {   # $1 arquivo, $2 modo "antes", $3 modo "depois", $4 rótulo
  local a="ca_${1%%_*}" d="cd_${1%%_*}"
  montar "$a" "$2" && montar "$d" "$3" || { marca "FALHOU ao montar a contraprova $1"; return; }
  (cd "$T" && $PSQL -d "$a" -o /dev/null -f "$1.sql") > "$TMP/out" 2>&1; local b; b=$(grep -c "FALHOU: CONTRAPROVA" "$TMP/out")
  (cd "$T" && $PSQL -d "$d" -o /dev/null -f "$1.sql") > "$TMP/out" 2>&1; local nv; nv=$(grep -c "FIM_CONTRAPROVA" "$TMP/out")
  [ "$b" = 1 ] && [ "$nv" = 1 ] && marca "ok contraprova $1: $4" || marca "FALHOU contraprova $1 (antes falhou=$b, depois passou=$nv)"
}
contra 51_contraprova_a1 "" novo "FALHA na base v5.11 e PASSA com v5.12/v5.13"
contra 52_contraprova_a3 "" novo "FALHA na base v5.11 e PASSA com v5.12/v5.13"
contra 53_contraprova_a01_504 ant novo "FALHA na v5.12 anterior (ccf8aba1: 504 estornava) e PASSA na corrigida"
contra 54_contraprova_t3 novo t3 "FALHA sem a v5.14 (a v5.11 agenda nova tentativa) e PASSA com a v5.14 proposta"
# 7 node
n7=$(cd "$RAIZ" && node --test protocolo/maestro/teste/*.test.mjs 2>&1 | awk '/^# (pass|fail)/{printf "%s=%s ", $2, $3}')
[[ "$n7" == *"fail=0"* ]] && marca "ok node (regressão A2): $n7" || marca "FALHOU node: $n7"
if montar t7 novo; then
  n8=$(cd "$RAIZ" && PGHOST=$TMP PGPORT=$PORTA PGUSER=$PGU PGDATABASE=t7 node --test supabase/functions/pts-hml/central_v512.test.mjs 2>&1 | tee "$TMP/n8" | awk '/^# (pass|fail|skipped)/{printf "%s=%s ", $2, $3}')
  [[ "$n8" == *"fail=0"* && "$n8" == *"skipped=0"* ]] && marca "ok função central_v512 (assinatura antes do /fire, fila_resultado sempre; unidade + integração PG16): $n8" || { grep -E "not ok|Error|assert" "$TMP/n8" | head -8; marca "FALHOU função central_v512: $n8"; }
else marca "FALHOU ao montar t7"; fi

# 8 A5 (ORD-20261216-QB798VR7): v5.15 proposta + patch da função (O-1 sem falso consumo, O-2 redirect manual, O-3 503/529 sem prova de origem)
if montar t8 a5; then
  roda t8 10_testes_a1.sql FIM_A1_OK "A5 regressão A1 com v5.15"
  roda t8 15_testes_a01.sql FIM_A01_OK "A5 regressão A-01/A-02/A-03 com v5.15"
else marca "FALHOU ao montar t8 (v5.15)"; fi
if montar t9 a5; then
  n9=$(cd "$RAIZ" && PGHOST=$TMP PGPORT=$PORTA PGUSER=$PGU PGDATABASE=t9 A5_V515=1 node --test supabase/functions/pts-hml/central_a5.test.mjs 2>&1 | tee "$TMP/n9" | awk '/^# (pass|fail|skipped)/{printf "%s=%s ", $2, $3}')
  [[ "$n9" == *"fail=0"* && "$n9" == *"skipped=0"* ]] && marca "ok A5 função (O-1/O-2/O-3 unidade + integração PG16 com v5.15 e volta da v5.15): $n9" || { grep -A25 "not ok" "$TMP/n9" | head -30; marca "FALHOU A5 função: $n9"; }
else marca "FALHOU ao montar t9"; fi
if montar t10 a5; then out=$(PSQL="$PSQL -d t10" bash "$T/45_concorrencia_a5.sh" 2>&1); echo "$out"
  [[ "$out" == *"ok - A5 concorrência"* ]] && marca "ok A5 concorrência real 2 sessões (nao_enviado × 504)" || marca "FALHOU A5 concorrência"; fi
# 9 verificação pós-A4 / pós-T3: UMA consulta (R-1, nota 158), 16 linhas, todas ok = true e total "16 de 16"
verif() {   # $1 banco, $2 arquivo, $3 rótulo
  local out nt nf ns; out=$(cd "$T" && $PSQL -d "$1" -At -F ' | ' -v ON_ERROR_STOP=1 -f "$2" 2>&1); echo "$out"
  ns=$(echo "$out" | grep -c ' | [tf] | '); nt=$(echo "$out" | grep -c ' | t | 16 de 16$'); nf=$(echo "$out" | grep -c ' | f | \|ERROR')
  [ "$ns" = 16 ] && [ "$nt" = 16 ] && [ "$nf" = 0 ] && marca "ok $3: 1 consulta, 16/16 linhas true" || marca "FALHOU $3 ($ns linhas, $nt ok, $nf falhas)"
}
if montar t11 novo; then verif t11 70_verificacao_pos_a4.sql "verificação pós-A4"; fi
if montar t12 t3; then verif t12 71_verificacao_pos_t3.sql "verificação pós-T3"; fi
# 9b contraprova R-1 (ORD-20261216-QFJVPEWQ): a MESMA consulta NÃO dá 16/16 onde a etapa não foi aplicada (erro ou false = parar)
verif_contra() {   # $1 banco, $2 arquivo, $3 rótulo
  local out nt; out=$(cd "$T" && $PSQL -d "$1" -At -F ' | ' -v ON_ERROR_STOP=1 -f "$2" 2>&1); nt=$(echo "$out" | grep -c ' | t | 16 de 16$')
  echo "$out" | grep -E "ERROR| \| f \| " | head -2
  [ "$nt" != 16 ] && marca "ok contraprova $3: sem 16/16 ($nt linhas com total 16 de 16)" || marca "FALHOU contraprova $3 (deu 16/16 sem a etapa)"
}
if montar t17 ""; then verif_contra t17 70_verificacao_pos_a4.sql "R-1 pós-A4 na base sem v5.12/v5.13"; fi
if montar t18 novo; then verif_contra t18 71_verificacao_pos_t3.sql "R-1 pós-T3 sem a v5.14"; fi
# 10 R-2 (nota 158): estorno do nao_enviado só com exatamente 1 acionamento pendente; contraprova na v5.15 anterior (2583684)
if montar t13 a5; then out=$(PSQL="$PSQL -d t13" bash "$T/46_teste_r2.sh" 2>&1); echo "$out"
  [[ "$out" == *"ok - R-2"* ]] && marca "ok R-2 v5.15 corrigida: 409 sem escrita" || marca "FALHOU R-2"; fi
if montar t14 a5ant; then out=$(PSQL="$PSQL -d t14" bash "$T/46_teste_r2.sh" 2>&1); echo "$out"
  [[ "$out" == *"FALHOU - R-2"* ]] && marca "ok contraprova R-2: FALHA na v5.15 anterior (2583684) e PASSA na corrigida" || marca "FALHOU contraprova R-2 (a v5.15 anterior não falhou)"; fi
# 10b R-3 (ORD-20261216-QFJVPEWQ): declaração 'nao_enviado' indevida não relaxa o teto; contraprova na v5.15 só com R-2 (0ecb70b)
if montar t15 a5; then out=$(PSQL="$PSQL -d t15" bash "$T/47_teste_r3.sh" 2>&1); echo "$out"
  [[ "$out" == *"ok - R-3"* ]] && marca "ok R-3 v5.15: nao_enviado contraditório 422 sem escrita; 2º nao_enviado em 24 h não estorna" || marca "FALHOU R-3"; fi
if montar t16 a5r2; then out=$(PSQL="$PSQL -d t16" bash "$T/47_teste_r3.sh" 2>&1); echo "$out"
  [[ "$out" == *"FALHOU - R-3"* ]] && marca "ok contraprova R-3: FALHA na v5.15 só com R-2 (0ecb70b) e PASSA na corrigida" || marca "FALHOU contraprova R-3 (a v5.15 sem R-3 não falhou)"; fi

# 11 O-4 · teste REAL no Deno (nota 158): a MESMA peça e os MESMOS testes rodam no runtime da função (Deno 2), sem rede e sem segredo.
#   Só roda onde o Deno estiver instalado e autorizado (ambiente isolado; ver docs/acionamento/a4-assistida.md §5). Sem Deno: PENDENTE, não falha.
if command -v deno >/dev/null 2>&1; then
  dv=$(deno --version | head -1)
  (cd "$RAIZ/supabase/functions/pts-hml" && deno check central_v512.ts) > "$TMP/dc" 2>&1 && marca "ok Deno real: deno check central_v512.ts ($dv)" || { tail -5 "$TMP/dc"; marca "FALHOU Deno real: deno check"; }
  for par in "t15 novo central_v512.test.mjs" "t16 a5 central_a5.test.mjs"; do set -- $par
    if montar "$1" "$2"; then
      (cd "$RAIZ/supabase/functions/pts-hml" && PGHOST=$TMP PGPORT=$PORTA PGUSER=$PGU PGDATABASE=$1 A5_V515=$([ "$2" = a5 ] && echo 1) \
        deno test --no-prompt --allow-run=psql --allow-env --allow-read "$3") > "$TMP/dt" 2>&1
      rd=$?; res=$(grep -E "^(ok|FAILED) \|" "$TMP/dt" | tail -1)
      [ $rd = 0 ] && marca "ok Deno real: deno test $3 → $res" || { tail -15 "$TMP/dt"; marca "FALHOU Deno real: deno test $3 → $res"; }
    else marca "FALHOU ao montar $1 para o Deno"; fi
  done
else marca "PENDENTE Deno real (O-4): deno não instalado neste ambiente — rodar com Deno 2 num ambiente isolado autorizado"; fi

echo; echo "RESUMO 9B25S04M + RYEKW9NL + QB798VR7 (A5) + A4 assistida (R-1/R-2, nota 158):"; printf '  %s\n' "${RES[@]}"
exit $falhou
