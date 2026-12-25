#!/bin/bash
# Laboratório: Postgres 16 DESCARTÁVEL (só socket local), dados fictícios, ChatGPT e pg_net simulados. Nunca aponta para banco real.
# Reconstrói o HML pelas peças dos próprios donos, lidas por commit fixo e sem alteração:
#   Central v5.10 + JANELA/2 (4b4bd02) → canal D4 v5.5 (main) → Joana integral v1..v1.5 (D1) → eventos v0.2 (D1 3ff0307) → despertar v0.3 (D1 e085645) [→ v0.3.1 (D1 22f6d1d)]
# Bancos: hoje = HML de hoje · novo = hoje + canal contínuo · hoje31 / novo31 = os mesmos com o v0.3.1 aplicado antes
# Requer um clone do solutions-tests (o "implantado" da Joana integral só existe lá): TESTS=../solutions-tests
set -euo pipefail
Q=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd); R=$(git -C "$Q" rev-parse --show-toplevel); TESTS=${TESTS:-$R/../solutions-tests}
CENTRAL=4b4bd02; V02=3ff0307; V03=e085645aade95c904f573e3e745fecafbda7ba8b; V031=22f6d1d; IMPL=9861c06; PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}
for c in $CENTRAL $V02 $V03 $V031; do git -C "$R" cat-file -e "$c^{commit}" 2>/dev/null || { echo "falta o commit $c (git fetch)"; exit 1; }; done
git -C "$TESTS" cat-file -e "$IMPL^{commit}" 2>/dev/null || { echo "falta o solutions-tests com o commit $IMPL (TESTS=caminho)"; exit 1; }
T=$(mktemp -d); chmod 755 "$T"; mkdir "$T/pg"; export T
if [ "$(id -u)" = 0 ]; then chown postgres "$T/pg"; rpg() { su postgres -c "$1"; }; U=postgres; else rpg() { bash -c "$1"; }; U=$(id -un); fi
trap 'rpg "$PGBIN/pg_ctl -D $T/pg/d stop -m immediate" >/dev/null 2>&1; rm -rf "$T"' EXIT
rpg "$PGBIN/initdb -D $T/pg/d -A trust -U $U >/dev/null && $PGBIN/pg_ctl -D $T/pg/d -o '-k $T/pg -c listen_addresses= -c fsync=off' -l $T/pg/log -w start >/dev/null"
export PSQL="psql -X -h $T/pg -U $U"
ap() { local db=$1 f; shift; for f in "$@"; do $PSQL -d "$db" -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>"$T/err" || { echo "FALHA ao aplicar $f em $db"; grep -v NOTICE "$T/err" | head -4; return 1; }; done; }
clone() { $PSQL -d postgres -qc "create database $1 template $2"; }
git -C "$R" archive $CENTRAL supabase | tar -x -C "$T"; SB=$T/supabase; AP=$SB/testes/janela2/apoio; D4=$R/joana-estudio-d4; JI=$R/protocolo/joana-integral
$PSQL -d postgres -qc "create database hoje"
ap hoje "$AP/00_stubs_supabase.sql" "$D4/testes/apoio/01_stubs_storage.sql"
for f in $(grep -vE '^\s*(#|$)' "$SB/ORDEM.txt"); do sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "$SB/$f" > "$T/x.sql"; ap hoje "$T/x.sql"; done
ap hoje "$SB/pts_hml_joana_v2.sql"
$PSQL -d hoje -q -f "$AP/05_fixtures.sql" >/dev/null 2>&1 || true
ap hoje "$SB/pts_hml_janela2_g1eb1t.sql" "$D4/testes/apoio/10_ficticios.sql" "$D4/sql/d4_joana_estudio.sql"
node "$D4/testes/apoio/acessos-ficticios.mjs" > "$T/x.sql"; ap hoje "$T/x.sql"
git -C "$R" show "$V02:supabase/prova/prova_eventos_v02.sql" > "$T/v02.sql"; ap hoje "$T/v02.sql"
# Joana integral na ordem da implantação (como o banco-d455.sh do D1)
ap hoje "$JI/sql/joana_integral_v1.sql"
git -C "$TESTS" show "$IMPL:homologacao/joana-integral/v11/apoio-implantado.sql" | sed -E 's/^create table (prova_eventos\.)/create table if not exists \1/' > "$T/x.sql"; ap hoje "$T/x.sql"
for a in implantado-funcoes.sql implantado-prova_eventos.sql; do git -C "$TESTS" show "$IMPL:homologacao/joana-integral/v11/$a" > "$T/i.sql"
  python3 -I -c "import sys; p=[x.strip() for x in open(sys.argv[1]).read().split('-- ====') if x.strip()]; sys.stdout.write(';\n'.join(p)+';\n')" "$T/i.sql" > "$T/x.sql"; ap hoje "$T/x.sql"; done
ap hoje "$JI/v11/joana_integral_v1_1_tst.sql" "$JI/v12/joana_integral_v1_2_imagens.sql" "$JI/v13/joana_integral_v1_3_d4.sql" "$JI/v14/joana_integral_v1_4_imagens.sql" "$JI/v15/joana_integral_v1_5_d4v55.sql"
git -C "$R" show "$V03:protocolo/despertar-joana/sql/despertar_joana_v03.sql" > "$T/v03.sql"; git -C "$R" show "$V03:protocolo/despertar-joana/sql/despertar_joana_v03_volta.sql" > "$T/v03_volta.sql"
git -C "$R" show "$V031:protocolo/despertar-joana-v031/sql/despertar_joana_v031.sql" > "$T/v031.sql"; git -C "$R" show "$V031:protocolo/despertar-joana-v031/sql/despertar_joana_v031_volta.sql" > "$T/v031_volta.sql"
git -C "$R" show "$V03:protocolo/despertar-joana/funcao/nucleo.ts" > "$T/nucleo.ts"   # a borda real do D1 (v0.3), sem mudança
ap hoje "$T/v03.sql"
cat > "$T/x.sql" <<'SQL'
create table net.fila (id bigserial primary key, url text, body jsonb, feito boolean default false);
create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint
  language sql as $$ insert into net.fila (url, body) values (url, body) returning id $$;
SQL
ap hoje "$T/x.sql"
clone hoje31 hoje; ap hoje31 "$T/v031.sql"
SQL_CANAL=${SQL_CANAL:-$Q/sql/canal_continuo.sql}
clone novo hoje; ap novo "$SQL_CANAL"; clone novo31 hoje31; ap novo31 "$SQL_CANAL"
