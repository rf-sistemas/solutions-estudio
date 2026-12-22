#!/bin/bash
# D4 · S20-6 — suíte da publicação do Motor, com contraprova, reversão e mutações, em Postgres 16 descartável (só socket local).
# Uso (raiz do repositório): bash joana-estudio-d4/testes/publicacao.sh [--sem-mutacoes]
set -euo pipefail; R=$(cd "$(dirname "$0")/../.." && pwd); cd "$R"; export PORTA=${PORTA:-55681}
source joana-estudio-d4/testes/base.sh >/dev/null; S=joana-estudio-d4/sql; T=joana-estudio-d4/testes; ANT=9835cf8
export D4_PSQL="$PSQL" D4_PASSKEY_MAIN="$(git show origin/main:custodia/renato-passkey.json)"
ap() { $PSQL -d $1 -q -v ON_ERROR_STOP=1 -f $2 >/dev/null 2>&1; }; novo() { $PSQL -q -c "create database $1 template $2"; }
ok() { [ "$2" = "$3" ] && echo "✔ $1" || { echo "✖ $1: esperado '$3', obtido '$2'"; exit 1; }; }
# como no Supabase: service_role lê e grava as tabelas do Motor (o descartável não traz os grants padrão)
$PSQL -d d4 -q -v ON_ERROR_STOP=1 -c "alter role service_role bypassrls; grant usage on schema public to service_role, anon, authenticated; grant all on all tables in schema public to service_role; grant all on all sequences in schema public to service_role"
novo pub d4; ap pub $S/d4_motor_publicacao.sql; ap pub $S/d4_motor_publicacao.sql; novo pub_molde pub; novo pub_antes d4
X=$(mktemp -d); git archive $ANT joana-estudio-d4 custodia | tar -x -C "$X"
limpa() { sed -E 's/ \([0-9.]+ms\)$//; /^\s*$/d; /duration_ms|suites|cancelled/d'; }
D4_DB=pub node --test --test-reporter=spec $T/publicacao.test.mjs | limpa
ANTES=1 D4_DB=pub_antes D4_MOTOR_INDEX="$X/joana-estudio-d4/implantacao/estudio-motor/index.ts" node --test --test-reporter=spec $T/publicacao.test.mjs | grep -E '^[✔✖]' | limpa
cat_() { $PSQL -d $1 -At -c "select p.oid::regprocedure||md5(pg_get_functiondef(p.oid)) from pg_proc p where pronamespace='public'::regnamespace and prokind='f' order by 1; " -c "select oid::regclass from pg_class where relnamespace='public'::regnamespace order by 1::text" -c "select tgrelid::regclass||tgname from pg_trigger where not tgisinternal order by 1"; }
novo pub_v pub_molde; ap pub_v $S/d4_motor_publicacao_volta.sql; ap pub_v $S/d4_motor_publicacao_volta.sql; ok "REV-1 volta sem prova gravada: banco idêntico ao de antes (e repetir é inofensivo)" "$(cat_ pub_v | md5sum)" "$(cat_ d4 | md5sum)"
n=$($PSQL -d pub -At -c "select count(*) from public.motor_publicacoes"); ap pub $S/d4_motor_publicacao_volta.sql
ok "REV-2 volta com provas: a função sai, as provas e a proteção ficam" "$($PSQL -d pub -At -c "select count(*)>0, count(*)=$n, to_regprocedure('public.motor_publicacao(text,jsonb)') is null, (select count(*) from pg_trigger where tgname='motor_publicacoes_imutavel') from public.motor_publicacoes")" "t|t|t|1"
ap pub $S/d4_motor_publicacao.sql; ok "REV-3 reaplicar depois da volta conserva as provas" "$($PSQL -d pub -At -c "select count(*) from public.motor_publicacoes")" "$n"
bash joana-estudio-d4/implantacao/estudio-motor/conferir.sh
[ "${1:-}" = --sem-mutacoes ] || node $T/publicacao-mutacoes.mjs
