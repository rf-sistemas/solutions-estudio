#!/bin/bash
# D8 · avisos da vigia: PostgreSQL 16 DESCARTÁVEL (só socket local) montado pelo laboratório do D7, sem alterá-lo. Nada alcança o HML.
# Uso (raiz): DENO=<deno 2.1+> DEPS=<pasta com npm i http_ece> bash alertas-vigia-d8/testes/rodar.sh [filtro]      SO=banco|tela|mutacoes para uma parte
: "${DEPS:?informe DEPS}"; export PORTA=${PORTA:-56391}; source "$(dirname "$0")/../../adaptadores-d4-d8/testes/base.sh"; set +e; F=0; A=alertas-vigia-d8; export DEPS NODE_PATH=${NODE_PATH:-$(npm root -g)}
SQL=${SQL:-$A/sql/avisos_vigia.sql}; D1=e085645:protocolo/despertar-joana/funcao/nucleo.ts; q() { $PSQL -d "$1" -At -c "$2" 2>&1; }; aplica() { $PSQL -d "$1" -q -v ON_ERROR_STOP=1 ${3:+-v "$3"} -f "$2" 2>&1 >/dev/null | sed -n 's/.*ERROR:  //p' | head -1; }
ok() { if [ "$2" = "$3" ]; then echo "✔ $1"; else echo "✖ $1: esperado '$3', obtido '${2:0:300}'"; F=1; fi; }
git show $D1 > "$TMP/nucleo-d1.ts"; node $A/proposta-d1/encaixar-eventos.mjs "$TMP/nucleo-d1.ts" "$TMP/nucleo-novo.ts" || exit 1; export D8_NUCLEO_D1=$TMP/nucleo-novo.ts; chmod a+r "$TMP"/nucleo*
retrato() { run_pg "$PGBIN/pg_dump -h $TMP -p $PORTA --schema-only -d $1" | grep -vE '^\\(un)?restrict' | sha256sum; q $1 "select md5(string_agg(chave||valor, ',' order by chave)) from pts_hml.config; select md5(coalesce(string_agg(jobname||schedule||command, ',' order by jobname),'')) from cron.job"; }
$PSQL -q -c "create database d8vigia template d7base"; ap d8vigia $D7/operacao/vigia.sql
if [ -n "${NOVAS:-}" ]; then   # NOVAS=1: com as versões novas, ainda não aplicadas, do despertar (D1 22f6d1d) e da comunicação contínua (D4 43364dd)
  for f in 22f6d1d:protocolo/despertar-joana-v031/sql/despertar_joana_v031.sql 43364dd:comunicacao-continua-d4/sql/canal_continuo.sql 43364dd:integracao-comunicacao-d4/sql/ajuste_comunicacao.sql; do git show $f > "$TMP/n.sql"; chmod a+r "$TMP/n.sql"; ap d8vigia "$TMP/n.sql"; done; $PSQL -d d8vigia -Atq -c "select 'canal contínuo: ' || public.prova_eventos_canal('ligar')::text"; fi
if [ "${SO:-banco}" = banco ]; then
  if [ -z "${1:-}" ]; then
    $PSQL -q -c "create database i1 template d8vigia" -c "create database i2 template d7base"; antes=$(retrato i1)
    ok "IN-01 sem a vigia do D7, não instala" "$(aplica i2 $SQL)" "PARAR: falta a vigia do D7 (vigia.sql)"
    ok "IN-02 ligar sem instalar é recusado" "$(aplica i1 $A/sql/avisos_vigia_ligar.sql chave_push=)" "PARAR: falta avisos_vigia.sql"
    aplica i1 $SQL; ok "IN-03 instala desligado: sem agenda e o ciclo não faz nada" "$(q i1 "select vigia_d8.ciclo()::text || (select count(*) from cron.job where jobname like 'd8%')")" '{"ligado": false}0'
    ok "IN-04 instalar de novo é recusado" "$(aplica i1 $SQL)" "PARAR: avisos da vigia já instalados"
    aplica i1 $A/sql/avisos_vigia_ligar.sql chave_push=Babc; ok "IN-05 ligado: uma agenda de 1 min e a chave gravada" "$(q i1 "select schedule||command||(pts_hml.cfg('d8_avisos_vigia')->>'chave_push') from cron.job where jobname='d8-avisos-vigia'")" "* * * * *select vigia_d8.ciclo()Babc"
    ok "IN-06 remover ligado é recusado" "$(aplica i1 $A/sql/avisos_vigia_volta.sql)" "PARAR: desligue antes com avisos_vigia_desligar.sql"
    aplica i1 $A/sql/avisos_vigia_desligar.sql; aplica i1 $A/sql/avisos_vigia_volta.sql; ok "IN-07 desligar e remover: estrutura, permissões, configuração e agendas idênticas às de antes" "$([ "$(retrato i1)" = "$antes" ] && echo igual)" igual
    (cd $A/edge && NO_COLOR=1 "$DENO" check index.ts >"$TMP/check" 2>&1); ok "IN-08 a borda do tablet passa na checagem do Deno" "$?" 0
    cp "$TMP/nucleo-novo.ts" "$TMP/n.ts"; node $A/proposta-d1/encaixar-eventos.mjs "$TMP/n.ts" "$TMP/n2.ts" 2>/dev/null; ok "IN-09 a proposta ao D1 recusa um arquivo que não é o v0.3" "$?" 1
    cp index.html "$TMP/index.html"; patch -s "$TMP/index.html" < $A/proposta-d7/index-html.patch; ok "IN-10 as três linhas do index.html aplicam, desligadas" "$?$(grep -c 'avisos-vigia.js" data-ligado="0"' "$TMP/index.html")" 01
    ok "IN-11 nenhum arquivo fora de $A mudou" "$(git status --porcelain | grep -v " $A/" | head -3)$(git diff --name-only 9f98387 | grep -v "^$A/" | head -3)" ""
  fi
  $PSQL -q -c "create database d8base template d8vigia"; ap d8base $A/testes/base.sql $SQL; export PARTES=${PARTES:-4}; pids=()
  for k in $(seq 0 $((PARTES - 1))); do PARTE=$k node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec ${1:+--test-name-pattern="$1"} $A/testes/avisos.test.mjs > "$TMP/s$k" 2>&1 & pids+=($!); done; for p in "${pids[@]}"; do wait $p || F=1; done
  for k in $(seq 0 $((PARTES - 1))); do sed '/failing tests/,$d' "$TMP/s$k"; done | grep -E '^(✔|✖) AV-' | sed 's/ ([0-9.]*ms)//' | sort -k2 | tee "$TMP/r"
  for k in $(seq 0 $((PARTES - 1))); do sed -n '/failing tests/,$p' "$TMP/s$k" | head -${LINHAS:-40}; done; echo "banco e bordas: $(grep -c '^✔' "$TMP/r") aprovados, $(grep -c '^✖' "$TMP/r") reprovados"
fi
if [ "${SO:-}" = mutacoes ]; then . $A/testes/mutacoes.sh; fi
if [ "${SO:-tela}" = tela ]; then
  [ "$SO" != tela ] || { $PSQL -q -c "create database d8base template d8vigia"; ap d8base $A/testes/base.sql $SQL; }
  cp index.html "$TMP/tela.html"; patch -s "$TMP/tela.html" < $A/proposta-d7/index-html.patch || exit 1; export D8_INDEX=$TMP/tela.html
  node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec ${1:+--test-name-pattern="$1"} $A/testes/tela.test.mjs > "$TMP/t" 2>&1 || F=1
  sed '/failing tests/,$d' "$TMP/t" | grep -E '^(✔|✖) TL-' | sed 's/ ([0-9.]*ms)//'; sed -n '/failing tests/,$p' "$TMP/t" | head -${LINHAS:-60}; [ -s "$TMP/t" ] && grep -q '^✔\|^✖' "$TMP/t" || head -30 "$TMP/t"
fi
exit $F
