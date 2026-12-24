#!/bin/bash
# DESPERTAR DA JOANA v0.3.1 — laboratório: PG16 descartável, só socket local, dados fictícios. Nunca aponta para banco real.
# Monta uma vez a base (Central v5.10 + JANELA/2 + eventos v0.2 + despertar v0.3, dos commits fixos) e clona um banco por prova; as provas rodam juntas.
# Uso (raiz do repositório): bash protocolo/despertar-joana-v031/testes/rodar.sh          requer deno (DENO=caminho) e PostgreSQL 16 (PGBIN)
set -uo pipefail; Q=$(cd "$(dirname "$0")/.." && pwd); R=$(git -C "$Q" rev-parse --show-toplevel); cd "$R"
V02=3ff0307; CENTRAL=4b4bd02; MAIN=3a314c8; V03=e085645aade95c904f573e3e745fecafbda7ba8b; DENO=${DENO:-deno}; PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}
for c in $V02 $CENTRAL $MAIN $V03; do git cat-file -e "$c^{commit}" 2>/dev/null || git fetch -q origin "$c" || { echo "falta o commit $c"; exit 1; }; done
T=$(mktemp -d); chmod 755 "$T"; mkdir "$T/c" "$T/e" "$T/d" "$T/pg" "$T/m"
if [ "$(id -u)" = 0 ]; then chown postgres "$T/pg"; pg() { su postgres -c "$1"; }; U=postgres; else pg() { bash -c "$1"; }; U=$(id -un); fi
trap 'pg "$PGBIN/pg_ctl -D $T/pg/d stop -m immediate" >/dev/null 2>&1; rm -rf "$T"' EXIT
pg "$PGBIN/initdb -D $T/pg/d -A trust -U $U >/dev/null && $PGBIN/pg_ctl -D $T/pg/d -o '-k $T/pg -c listen_addresses= -c fsync=off' -l $T/pg/log -w start >/dev/null" || exit 1
B="psql -X -h $T/pg -U $U -d"; ap() { local db=$1 f; shift; for f in "$@"; do $B "$db" -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>"$T/err.$db" || { echo "FALHA ao aplicar $f em $db"; grep -v NOTICE "$T/err.$db" | head -3; return 1; }; done; }
git archive $CENTRAL supabase | tar -x -C "$T/c"; git archive $MAIN joana-estudio-d4/testes/apoio/01_stubs_storage.sql | tar -x -C "$T/c"
git archive $V02 supabase/prova | tar -x -C "$T/e"; git archive $V03 protocolo/despertar-joana | tar -x -C "$T/d"; A=$T/d/protocolo/despertar-joana
$B postgres -qc 'create database base' || exit 1
ap base "$T/c/supabase/testes/janela2/apoio/00_stubs_supabase.sql" "$T/c/joana-estudio-d4/testes/apoio/01_stubs_storage.sql" || exit 1
$B base -q -c "create table net.fila (id bigserial primary key, url text, body jsonb, em timestamptz default clock_timestamp(), feito boolean default false);
  create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint
  language sql as \$\$ insert into net.fila (url, body) values (url, body) returning id \$\$;" >/dev/null
for f in $(grep -vE '^\s*(#|$)' "$T/c/supabase/ORDEM.txt"); do sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "$T/c/supabase/$f" > "$T/x.sql"; ap base "$T/x.sql" || exit 1; done
$B base -q -f "$T/c/supabase/testes/janela2/apoio/05_fixtures.sql" >/dev/null 2>&1
ap base "$T/c/supabase/pts_hml_janela2_g1eb1t.sql" "$T/e/supabase/prova/prova_eventos_p0.sql" "$T/e/supabase/prova/prova_eventos_v02.sql" "$A/sql/despertar_joana_v03.sql" || exit 1
clone() { $B postgres -qc "create database $1 template base"; }
suite() { ( cd "$(dirname "$2")"; PSQL="$B $1" NUCLEO="$A/funcao/nucleo.ts" timeout 300 "$DENO" test -A --no-check --no-lock "$2" 2>&1 | sed 's/\x1b\[[0-9;]*m//g' > "$T/$1.txt" ); }
# "ok falhas [quais]", pelos resultados do deno; 0 ok = a suíte não rodou
placar() { local o f; o=$(grep -cE '^D[JR]-[0-9]+ .*\.\.\. ok|^ok \([0-9]+m?s\)' "$T/$1.txt"); f=$(grep -oE '^D[JR]-[0-9]+ .*FAILED' "$T/$1.txt" | cut -c1-5 | sort -u | tr '\n' ' '); echo "$(grep -oE '[0-9]+ passed' "$T/$1.txt" | tail -1 | grep -oE '[0-9]+' || echo 0) ok, $(grep -oE '[0-9]+ failed' "$T/$1.txt" | tail -1 | grep -oE '[0-9]+' || echo '?') falhas ${f:+[ $f]}"; }
S=$Q/sql/despertar_joana_v031.sql; falha=0; N=$Q/testes/v031_test.ts
md5() { $B "$1" -At -c "select string_agg(md5(pg_get_functiondef(p::regprocedure)), ' ' order by p) from unnest(array['public.prova_eventos(text,jsonb)','public.prova_eventos_dev(text,jsonb)','public.prova_eventos_ciclo()','public.prova_eventos_despertar(bigint)','prova_eventos._ao_atividade()','prova_eventos._dev_confirmado()']) p"; }
esquema() { "$PGBIN/pg_dump" -s -h "$T/pg" -U "$U" "$1" | grep -vE '^\\(un)?restrict' | sha256sum | cut -c1-16; }

echo "== PostgreSQL $($B base -Atc 'show server_version'), $("$DENO" --version | head -1)"
for d in antes depois antigo a_min a_sem41 volta; do clone $d; done
# contraprovas na base v0.3: a proposta min(criada_em) da análise ea75233 e a regra da linha 41 retirada (o que a suíte antiga protege)
python3 - "$A/sql/despertar_joana_v03.sql" "$T" <<'PY'
import sys; s=open(sys.argv[1]).read(); i=s.index("create or replace function public.prova_eventos_dev("); j=s.index("revoke all on function public.prova_eventos_dev("); f=s[i:j]; a="q.em >= a.criada_em"; assert f.count(a)==1
open(sys.argv[2]+"/a_min.sql","w").write(f.replace(a,"q.em >= (select min(s.criada_em) from prova_eventos.assinaturas s where s.user_id = a.user_id and s.nome = a.nome) and q.em > now() - interval '48 hours'"))
open(sys.argv[2]+"/a_sem41.sql","w").write(f.replace(a,"true"))
PY
ap a_min "$T/a_min.sql" && ap a_sem41 "$T/a_sem41.sql" && ap depois "$S" && ap antigo "$S" || exit 1
suite antes "$N" & suite depois "$N" & suite antigo "$A/testes/despertar_test.ts" & suite a_min "$A/testes/despertar_test.ts" & suite a_sem41 "$A/testes/despertar_test.ts" & wait
echo "== ANTES (v0.3), suíte nova: $(placar antes)"; grep -E '^DR-' "$T/antes.txt" | grep -E ' (ok|FAILED)' | sort -u
echo "== DEPOIS (v0.3.1), suíte nova: $(placar depois)"; grep -E '^DR-' "$T/depois.txt" | grep -E ' (ok|FAILED)' | sort -u
echo "== DEPOIS (v0.3.1), suíte do v0.3 (DJ-00 a DJ-13): $(placar antigo)"
echo "== suíte antiga com a proposta min(criada_em) da análise ea75233: $(placar a_min)"; echo "== suíte antiga sem a regra da linha 41: $(placar a_sem41)"
[[ $(placar depois) = "20 ok, 0 falhas"* ]] && [[ $(placar antigo) = "14 ok, 0 falhas"* ]] || falha=1
[ "${VERBOSO:-}" ] && grep -hE 'error: Error|error: ' "$T"/depois.txt "$T"/antigo.txt "$T"/antes.txt | head -40

m0=$(md5 volta); e0=$(esquema volta); ap volta "$S"; m1=$(md5 volta); r=$(ap volta "$S" 2>&1); m1b=$(md5 volta); ap volta "$Q/sql/despertar_joana_v031_volta.sql"; m2=$(md5 volta); e2=$(esquema volta)
if [ "$m0" != "$m1" ] && [ -n "$r" ] && [ "$m1" = "$m1b" ] && [ "$m0" = "$m2" ] && [ "$e0" = "$e2" ]; then echo "== volta: 6 funções e esquema idênticos ao v0.3 ✔ · aplicar duas vezes para com erro e não muda nada ✔"; else echo "== volta: DIFERENTE ✖"; falha=1; fi
[ "$(cut -d' ' -f1,2,3 <<<"$m0" | wc -w)" = 3 ] || falha=1
fixas=$($B depois -At -c "select md5(pg_get_functiondef('public.prova_eventos(text,jsonb)'::regprocedure))"); [ "$fixas" = "$($B base -At -c "select md5(pg_get_functiondef('public.prova_eventos(text,jsonb)'::regprocedure))")" ] && echo "== public.prova_eventos (v0.2/v0.3) intacta ✔" || falha=1
priv=$($B depois -At -c "select count(*) from pg_proc p join pg_namespace s on s.oid=p.pronamespace, unnest(array['anon','authenticated','service_role']) r where s.nspname='prova_eventos' and p.proname in ('_dev_herda','_dev_numero') and has_function_privilege(r, p.oid, 'execute')"); [ "$priv" = 0 ] && echo "== funções novas sem execução para anon, authenticated e service_role ✔" || { echo "== permissão indevida ✖"; falha=1; }

q1=$(psql -X -h "$T/pg" -U "$U" -d base -At -f "$Q/sql/conferir_antes.sql" 2>&1 | grep -c '|igual$'); ap depois "$Q/sql/conferir_antes.sql" "$Q/sql/medir.sql" && ap base "$Q/sql/medir.sql" && [ "$q1" = 2 ] && echo "== conferir_antes.sql reconhece o v0.3 (2/2) e medir.sql roda no v0.3 e no v0.3.1 ✔" || { echo "== consultas de conferência ✖ ($q1)"; falha=1; }
[ "${MD5:-}" ] && $B base -At -c "select md5(prosrc) from pg_proc where proname in ('prova_eventos_dev','prova_eventos_ciclo') order by proname desc"

echo "== defeitos plantados no v0.3.1 (cada um tem de derrubar a suíte nova)"
python3 "$Q/testes/mutacoes.py" "$S" "$T/m" || falha=1
for f in "$T"/m/m*.sql; do n=$(basename "$f" .sql); clone "$n"; ap "$n" "$f" || falha=1; done
printf '%s\n' "$T"/m/m*.sql | { while read -r f; do suite "$(basename "$f" .sql)" "$N" & while [ "$(jobs -rp | wc -l)" -ge "${JUNTAS:-4}" ]; do wait -n; done; done; wait; }
for f in "$T"/m/m*.sql; do n=$(basename "$f" .sql); p=$(placar "$n"); if [[ $p == *"[ DR"* ]]; then echo "$(cat "$T/m/$n.nome"): pega ✔ ${p#*falhas }"; else echo "$(cat "$T/m/$n.nome"): NÃO pega ✖ ($p)"; falha=1; fi; done
[ $falha = 0 ] && echo "RESULTADO: tudo certo" || echo "RESULTADO: HÁ FALHA"; exit $falha
