#!/bin/bash
# Uso (raiz do repositório): bash coordenacao-d4/testes/conjunto/rodar.sh [filtro]   Só laboratório. SO_NODE=1 pula instalação e volta.
source "$(dirname "$0")/base.sh"; set +e; F=0
ok() { if [ "$2" = "$3" ]; then echo "✔ $1"; else echo "✖ $1: esperado '${3:0:200}', obtido '${2:0:500}'"; F=1; fi; }
retrato() { q $1 "select n.nspname||'.'||p.oid::regprocedure||' '||md5(pg_get_functiondef(p.oid))||' '||coalesce(p.proacl::text,'-') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('pts_hml','public','estudio_joana') and p.prokind='f' order by 1"
  q $1 "select tgrelid::regclass||' '||tgname||' '||tgenabled::text||' '||md5(pg_get_triggerdef(oid)) from pg_trigger where not tgisinternal order by 1"
  q $1 "select c.oid::regclass||' '||c.relrowsecurity||' '||coalesce(c.relacl::text,'-') from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('pts_hml','public','estudio_joana') order by 1"
  q $1 "select conrelid::regclass||' '||conname||' '||pg_get_constraintdef(oid) from pg_constraint order by 1"; q $1 "select chave||' '||valor from pts_hml.config order by 1"; q $1 "select jobname||' '||schedule||' '||command from cron.job order by 1"; }
novo() { $PSQL -q -c "create database $1 template $2"; }; igual() { diff <(retrato $1) <(retrato $2) | head -5; }
if [ -z "${SO_NODE:-}" ]; then
  novo d4_d1 hoje; ok "JI-01 coordenação antes, P-1 + ritmo + conjunto depois: tudo entra" "$(aplicar d4_d1 "$NOVOS"; varios d4_d1 $D1_IDA)" ""
  ok "JI-02 as duas ordens de instalação dão o mesmo banco" "$(igual d1_d4 d4_d1)" ""
  novo x1 d1_d4; ok "JI-03 CX-1: repetir o S20 depois do ritmo é recusado" "$(um x1 autonomia-d4/sql/d4_central_seguro.sql | grep -c 'PARAR: o ritmo da Central')" 1; ok "JI-04 CX-1: a volta do S20 com o ritmo instalado também" "$(um x1 autonomia-d4/sql/d4_s20_volta.sql | grep -c 'PARAR: o ritmo da Central')" 1; ok "JI-05 e as recusas não mudam nada" "$(igual x1 d1_d4)" ""
  novo x2 d1_d4; ok "JI-06 volta da coordenação, com as peças do D1 no lugar" "$(voltar x2 "$NOVOS")" ""; novo x3 hoje; varios x3 $D1_IDA; ok "JI-07 e fica o banco só com as peças do D1" "$(igual x2 x3)" ""
  ok "JI-08 depois, volta das peças do D1: o banco de hoje, idêntico" "$(varios x2 $D1_VOLTA; igual x2 hoje)" ""
  novo x4 junto; ok "JI-09 com o ritmo ligado, volta só das peças do D1: fica a coordenação sozinha" "$(varios x4 $RI/desligar.sql $D1_VOLTA)" ""; novo x5 hoje; aplicar x5 "$NOVOS" >/dev/null; ok "JI-10 idêntica à instalada sem elas" "$(igual x4 x5)" ""
fi
export D4_PARTES=${PARTES:-3}; pids=(); for k in $(seq 0 $((D4_PARTES - 1))); do D4_PARTE=$k node --test --experimental-strip-types --no-warnings --test-reporter=spec ${1:+--test-name-pattern="$1"} coordenacao-d4/testes/conjunto/conjunto.test.mjs > "$TMP/p$k" 2>&1 & pids+=($!); done
for p in "${pids[@]}"; do wait $p || F=1; done
for k in $(seq 0 $((D4_PARTES - 1))); do sed '/failing tests/,$d' "$TMP/p$k"; done | grep -E '^(✔|✖) JC-' | sed 's/ ([0-9.]*ms)//' | sort -k2 | tee "$TMP/r"; for k in $(seq 0 $((D4_PARTES - 1))); do sed -n '/failing tests/,$p' "$TMP/p$k"; done
echo "casos aprovados: $(grep -c '^✔' "$TMP/r"); reprovados: $(grep -c '^✖' "$TMP/r")"; exit $F
