#!/bin/bash
# Roda TODOS os testes da janela personalizada (TSK-20261217-G1EB1T) num Postgres 16 DESCARTÁVEL (só socket local, sem rede).
# Nunca aponta para o banco real. Uso: ./supabase/testes/janela2/rodar.sh   (a partir da raiz do repositório)
# apoio/: 00_stubs_supabase.sql e 05_fixtures.sql copiados de 6ed7b24:supabase/testes/v5_11/; prova_eventos_p0.sql de prova-eventos-p0.
set -euo pipefail
R=$(cd "$(dirname "$0")/../../.." && pwd); T="$R/supabase/testes/janela2"; TMP=${TMPPG:-$(mktemp -d)}; PORTA=${PORTA:-55511}
PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}; mkdir -p "$TMP"; chmod 755 "$TMP"
if [ "$(id -u)" = 0 ]; then chown -R postgres "$TMP"; run_pg() { su postgres -c "$1"; }; PGU=postgres; else run_pg() { bash -c "$1"; }; PGU=$(id -un); fi
run_pg "$PGBIN/initdb -D $TMP/data -A trust -U $PGU >/dev/null && $PGBIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP -c listen_addresses=' -l $TMP/log -w start >/dev/null"
trap 'run_pg "$PGBIN/pg_ctl -D $TMP/data stop -m fast" >/dev/null 2>&1 || true' EXIT
export PSQL="psql -X -h $TMP -p $PORTA -U $PGU"
$PSQL -q -c "create database base"
$PSQL -d base -q -v ON_ERROR_STOP=1 -f "$T/apoio/00_stubs_supabase.sql" >/dev/null
for f in $(grep -E '^pts_hml' "$R/supabase/ORDEM.txt"); do
  sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "$R/supabase/$f" | $PSQL -d base -q -v ON_ERROR_STOP=1 -f - >/dev/null 2>"$TMP/err" || { echo "erro em $f"; grep -v NOTICE "$TMP/err" | head -3; exit 1; }
done
$PSQL -d base -q -v ON_ERROR_STOP=1 -f "$T/apoio/prova_eventos_p0.sql" >/dev/null 2>"$TMP/p0.err" || { echo "erro em prova_eventos_p0"; grep -v NOTICE "$TMP/p0.err" | head -5; exit 1; }
$PSQL -d base -q -v ON_ERROR_STOP=1 -f "$T/apoio/05_fixtures.sql" >/dev/null 2>&1
echo "== base montada (cadeia v5.10 do ORDEM.txt + prova_eventos_p0)"
imp() { $PSQL -d "$1" -At -c "select md5(string_agg(n.nspname||p.proname||pg_get_function_identity_arguments(p.oid)||pg_get_functiondef(p.oid), '' order by n.nspname, p.proname, pg_get_function_identity_arguments(p.oid))) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('pts_hml','public')"; }
$PSQL -q -c "create database jbase template base"
# janela2 (0011b75) e, por cima, o delta G-2b — a mesma ordem do HML (janela2 aplicada em 18/12; G-2b depois)
$PSQL -q -c "create database jsem template base"; $PSQL -d jsem -q -v ON_ERROR_STOP=1 -f "$R/supabase/pts_hml_janela2_g1eb1t.sql" >/dev/null 2>&1
$PSQL -d jbase -q -v ON_ERROR_STOP=1 -f "$R/supabase/pts_hml_janela2_g1eb1t.sql" >/dev/null 2>&1; $PSQL -d jbase -q -v ON_ERROR_STOP=1 -f "$R/supabase/pts_hml_janela2_g2b.sql" >/dev/null 2>&1; a=$(imp jbase)
$PSQL -d jbase -q -v ON_ERROR_STOP=1 -f "$R/supabase/pts_hml_janela2_g1eb1t.sql" >/dev/null 2>&1; $PSQL -d jbase -q -v ON_ERROR_STOP=1 -f "$R/supabase/pts_hml_janela2_g2b.sql" >/dev/null 2>&1; b=$(imp jbase)
[ "$a" = "$b" ] && echo "J2-M1 migração idempotente ($a)" || { echo "J2-M1 FALHA: reaplicar mudou"; exit 1; }
# J2-M2 (G-8, sem circularidade): a volta é comparada com a BASE (v5.10 do ORDEM.txt), função a função. A única diferença aceita é
# pts_central_janela, que a volta grava com o texto exato do ar (sem comentários): a lógica tem de ser a mesma da base (sem comentários).
lista() { $PSQL -d "$1" -At -c "select n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') '||md5(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('pts_hml','public') order by 1"; }
# J2-M5 (G-2b): a volta do G-2b devolve EXATAMENTE a janela2 0011b75 (md5 de cada função = banco só com a janela2)
$PSQL -q -c "create database volta_g2b template jbase"; $PSQL -d volta_g2b -q -v ON_ERROR_STOP=1 -f "$R/supabase/procedimentos/g2b_volta.sql" >/dev/null
[ "$(imp volta_g2b)" = "$(imp jsem)" ] && echo "J2-M5 volta do G-2b = janela2 0011b75 função a função ($(imp jsem))" || { echo "J2-M5 FALHA"; diff <(lista jsem) <(lista volta_g2b); exit 1; }
[ "$($PSQL -d jsem -At -c "select md5(pg_get_functiondef('pts_hml._acionamento_imutavel()'::regprocedure))")" = 3f49c3db0a907388ac9f7d44e507b0a8 ] && echo "J2-M6 _acionamento_imutavel da janela2 = md5 do HML antes do G-2b (3f49c3db…)" || echo "J2-M6 AVISO: md5 local difere do HML (PG16 local × PG17 no ar)"
$PSQL -q -c "create database volta template jbase"; $PSQL -d volta -q -v ON_ERROR_STOP=1 -f "$R/supabase/procedimentos/g2b_volta.sql" >/dev/null; $PSQL -d volta -q -v ON_ERROR_STOP=1 -f "$R/supabase/procedimentos/g1eb1t_volta_janela2.sql" >/dev/null
dif=$(diff <(lista base) <(lista volta) | grep -E '^[<>]' | grep -v 'public.pts_central_janela(op text, p jsonb)' || true)
[ -z "$dif" ] && echo "J2-M2 volta = base função a função (fora pts_central_janela)" || { echo "J2-M2 FALHA:"; echo "$dif" | head; exit 1; }
semcom() { $PSQL -d "$1" -At -c "select regexp_replace(regexp_replace(pg_get_functiondef('public.pts_central_janela(text,jsonb)'::regprocedure), '--[^\n]*', '', 'g'), '\s+', '', 'g')" | md5sum | cut -c1-32; }
[ "$(semcom base)" = "$(semcom volta)" ] && echo "J2-M2b pts_central_janela da volta = base, sem comentários" || { echo "J2-M2b FALHA"; exit 1; }
# J2-M4 (G-1): a volta RECUSA rodar com janela aberta; depois de encerrar, passa
$PSQL -q -c "create database volta_aberta template jbase"
$PSQL -d volta_aberta -q -At -c "update pts_hml.canais set tipo='claude_code_api' where agente='dev1-claude'; select public.pts_central_janela('abrir', jsonb_build_object('versao','JANELA/2','ord',jsonb_build_object('ordem_id','ORD-20261217-VOLTAAB1'),'assinatura','{}'::jsonb,'humano','renato.couto','agentes','{\"dev1-claude\":1}'::jsonb,'teto24','{\"dev1-claude\":12}'::jsonb,'fim',now()+interval '1 hour'))->>'status'" | grep -q 201 || { echo "J2-M4 FALHA: não abriu"; exit 1; }
if $PSQL -d volta_aberta -q -v ON_ERROR_STOP=1 -f "$R/supabase/procedimentos/g1eb1t_volta_janela2.sql" >/dev/null 2>"$TMP/volta.err"; then echo "J2-M4 FALHA: volta rodou com janela aberta"; exit 1; fi
grep -q 'volta recusada: há janela aberta' "$TMP/volta.err" && [ "$($PSQL -d volta_aberta -At -c "select count(*) from pg_trigger where tgname='acionamento_guarda'")" = 1 ] || { echo "J2-M4 FALHA: mensagem ou estado"; cat "$TMP/volta.err"; exit 1; }
$PSQL -d volta_aberta -q -At -c "select public.pts_central_janela('encerrar','{}')" >/dev/null
$PSQL -d volta_aberta -q -v ON_ERROR_STOP=1 -f "$R/supabase/procedimentos/g1eb1t_volta_janela2.sql" >/dev/null && echo "J2-M4 volta recusada com janela aberta (nada mudou); depois de encerrar, aplica"
[ "$($PSQL -d volta -At -c "select md5(pg_get_functiondef('public.pts_central_janela(text,jsonb)'::regprocedure))")" = 1d8882fd65d8094b28a65ab310ced0e5 ] && echo "J2-M3 pts_central_janela da volta = md5 do ar (1d8882fd…)" || { echo "J2-M3 FALHA"; exit 1; }
$PSQL -q -c "create database cenarios template jbase"
out=$($PSQL -d cenarios -q -f "$T/10_testes.sql" 2>&1); echo "$out" | grep -E '^ +[0-9]+ \| ' ; tot=$(echo "$out" | grep -o 'TOTAL [0-9]*/[0-9]*')
echo "== cenários: $tot"; echo "$out" | grep -q FALHA && exit 1; [ -n "$tot" ] || { echo "$out" | tail -5; exit 1; }
$PSQL -q -c "create database cenarios_g2b template jbase"   # G-2b em banco limpo (o 10_testes.sql esgota o teto de 24 h)
out=$($PSQL -d cenarios_g2b -q -f "$T/15_g2b.sql" 2>&1); echo "$out" | grep -E '^ +[0-9]+ \| ' ; tot=$(echo "$out" | grep -o 'TOTAL [0-9]*/[0-9]*')
echo "== cenários G-2b: $tot"; echo "$out" | grep -q FALHA && exit 1; [ -n "$tot" ] || { echo "$out" | grep -m3 ERROR; exit 1; }
BASE=jbase bash "$T/20_concorrencia.sh"
BASE=jbase BASE_SEM=jsem bash "$T/25_concorrencia_g2b.sh"
echo "== contraprova por mutação (cada regra desligada tem de ser pega)"; BASE=base R="$R" bash "$T/30_mutacoes.sh"
echo "== JS (formato assinado e passkey simulada)"; node --test "$T/janela2.test.mjs" 2>&1 | grep -E '^(ok|not ok)|^# (pass|fail)'
node --test "$T/janela2.test.mjs" >/dev/null 2>&1 && echo "TUDO OK"
