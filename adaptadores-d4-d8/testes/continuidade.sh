#!/bin/bash
# D7 · só a continuidade (troca de janela, recuperação e avisos). Uso (raiz): DENO=... bash adaptadores-d4-d8/testes/continuidade.sh [filtro]
source "$(dirname "$0")/base.sh"; set +e; F=0; export D7_PARTES=${PARTES:-3} D7_CONTINUO=1; O=$D7/operacao
ok() { if [ "$2" = "$3" ]; then echo "✔ $1"; else echo "✖ $1: esperado '$3', obtido '${2:0:300}'"; F=1; fi; }
q() { $PSQL -d "$1" -At -c "$2" 2>&1; }; ap() { $PSQL -d "$1" -q -v ON_ERROR_STOP=1 -f "$2" 2>&1 >/dev/null | sed -n 's/.*ERROR:  //p' | head -1; }
R="select string_agg(s, E'\n' order by s) from (select p.oid::regprocedure||md5(pg_get_functiondef(p.oid)||coalesce(proacl::text,'')) s from pg_proc p join pg_namespace n on n.oid=p.pronamespace where nspname in ('pts_hml','prova_eventos') and prokind='f' union all select c.oid::regclass||coalesce(relacl::text,'') from pg_class c join pg_namespace n on n.oid=c.relnamespace where nspname='pts_hml' and relkind='r' union all select chave||valor from pts_hml.config union all select jobname||schedule||command from cron.job union all select tgrelid::regclass||tgname from pg_trigger) z"
$PSQL -q -c "create database vi template d7base"; antes=$(q vi "$R")
ok "VI-01 ligar sem instalar é recusado" "$(ap vi $O/vigia_ligar.sql)" "PARAR: falta vigia.sql"
ap vi $O/vigia.sql; ok "VI-02 instalada, nasce desligada e sem agendamento" "$(q vi "select pts_hml.d7_vigia()::text||'/'||(select count(*) from cron.job where jobname like '%d7%')")" '{"ligada": false}/0'
ok "VI-03 ninguém de fora executa nem lê" "$(q vi "select bool_or(has_function_privilege(r, f, 'execute')) from unnest(array['anon','authenticated','service_role']) r, unnest(array['pts_hml.d7_vigia()','pts_hml.d7_situacao()','pts_hml.d7_uso_conector()']) f")" f
ok "VI-04 instalar de novo é recusado" "$(ap vi $O/vigia.sql)" "PARAR: vigia já instalada"
ap vi $O/vigia_ligar.sql; ok "VI-05 ligada: um agendamento de 5 min" "$(q vi "select schedule||' '||command from cron.job where jobname='pts-hml-d7-vigia'")" "*/5 * * * * select pts_hml.d7_vigia()"
ok "VI-06 remover ligada é recusado" "$(ap vi $O/vigia_volta.sql)" "PARAR: desligue antes com vigia_desligar.sql"
ap vi $O/vigia_desligar.sql; ap vi $O/vigia_volta.sql; ok "VI-07 desligar e remover: funções, permissões, configuração e agendamentos idênticos ao de antes" "$([ "$(q vi "$R")" = "$antes" ] && echo igual)" igual
$PSQL -q -c "create database vm template d7base"; q vm "update pts_hml.d4_ac_perfis set ativo=true where agente='desenvolvedor-6'" >/dev/null; ap vm $O/vigia.sql; M="select pts_hml.d7_situacao()->>'parada_da_meia_noite'"
m1=$(q vm "$M"); ap vm acionamento-d4/sql/d4_acionamento.sql; q vm "insert into pts_hml.config (chave, valor) values ('d7_vigia','{\"ligado\": true}')" >/dev/null; q vm "select pts_hml.d7_vigia()" >/dev/null; m2=$(q vm "$M")/$(q vm "select count(*) from pts_hml.alertas where tipo='dia_inteiro_ausente'"); rec=$(ap vm $O/dia_inteiro.sql)
if grep -q 'D7: dia inteiro' acionamento-d4/sql/d4_acionamento.sql; then DI=; DV=; ok "VI-08 no arquivo do D4 com a regra dentro, reaplicá-lo não traz a parada da meia-noite, não há aviso falso e dia_inteiro.sql se recusa a entrar por cima" "$m1 $m2 $rec" "false false/0 PARAR: dia_inteiro.sql já aplicado"
else DI=$O/dia_inteiro.sql; DV=$O/dia_inteiro_volta.sql; ok "VI-08 reaplicar d4_acionamento.sql traz a parada da meia-noite de volta; a vigia percebe, e reaplicar dia_inteiro.sql resolve" "$m1 $m2 $(q vm "$M")" "false true/1 false"; fi
$PSQL -q -c "create database vz template junto"; ap vz "$Q/supabase/prova/prova_eventos_v02.sql"; ap vz "$Q/protocolo/despertar-joana/sql/despertar_joana_v03.sql"; z=$(q vz "$R"); e=""
for f in $DI $D7_SAIDA/cadastro.sql $O/vigia.sql $O/vigia_ligar.sql $O/vigia_desligar.sql $O/vigia_volta.sql $D7_SAIDA/cadastro_volta.sql $DV; do e="$e$(ap vz $f)"; done
ok "VI-09 as peças do D7 na ordem do roteiro e a volta na ordem inversa: nenhuma recusa e banco idêntico" "$e$([ "$(q vz "$R")" = "$z" ] && echo igual)" igual
pids=(); for k in $(seq 0 $((D7_PARTES - 1))); do D7_PARTE=$k node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec ${1:+--test-name-pattern="$1"} $D7/testes/continuidade.test.mjs > "$TMP/sai$k" 2>&1 & pids+=($!); done
for p in "${pids[@]}"; do wait $p || F=1; done
for k in $(seq 0 $((D7_PARTES - 1))); do sed '/failing tests/,$d' "$TMP/sai$k"; done | grep -E '^(✔|✖) CO-' | sed 's/ ([0-9.]*ms)//' | sort -k2 | tee "$TMP/r"
for k in $(seq 0 $((D7_PARTES - 1))); do sed -n '/failing tests/,$p' "$TMP/sai$k" | head -${LINHAS:-60}; done
echo "continuidade: $(grep -c '^✔' "$TMP/r") aprovados, $(grep -c '^✖' "$TMP/r") reprovados"; exit $F
