# Bancada: PostgreSQL 16 descartável, só em socket local. Nunca toca o HML. Precisa de SOLUTIONS_TESTS (clone de rf-sistemas/solutions-tests).
# Peças lidas por commit: espelho do HML (D8, b66906f) e o pacote C1–C3 do D1 (6064457), sem copiar nada privado para cá.
set -euo pipefail
AQ=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd); ST=${SOLUTIONS_TESTS:?informe SOLUTIONS_TESTS}; REPO=$(git -C "$AQ" rev-parse --show-toplevel); PORTA=${PORTA:-56510}
for s in b66906f 6064457; do git -C "$ST" cat-file -e $s^{commit} || { echo "FALTA o commit $s em SOLUTIONS_TESTS"; exit 1; }; done
X=$(mktemp -d); chmod 755 "$X"; B=/usr/lib/postgresql/16/bin; export PATH=$B:$PATH
git -C "$ST" show b66906f:canal-d8/fontes-hml/base.sql > "$X/base.sql"; git -C "$ST" show b66906f:canal-d8/fontes-hml/espelho.sql > "$X/espelho.sql"
mkdir "$X/d1" "$X/v30"; git -C "$ST" archive 6064457 homologacao/od016/joana-coordenadora-20261228 | tar x -C "$X/d1" --strip-components=3
git -C "$REPO" archive f2c3989 duas-joanas-d4/evidencias/funcao-v30 | tar x -C "$X/v30" --strip-components=3
RUN="bash -c"; [ "$(id -u)" = 0 ] && { mkdir "$X/pg"; chown postgres "$X/pg"; RUN="su postgres -c"; } || mkdir "$X/pg"
$RUN "$B/initdb -D $X/pg/d -A trust -U postgres > /dev/null && $B/pg_ctl -D $X/pg/d -o '-k $X/pg -p $PORTA -c listen_addresses= -c fsync=off' -l $X/pg/log start > /dev/null"
trap '$RUN "$B/pg_ctl -D $X/pg/d stop -m immediate" > /dev/null 2>&1; rm -rf "$X"' EXIT; export PGHOST=$X/pg PGPORT=$PORTA PGUSER=postgres
p() { psql -X -q -v ON_ERROR_STOP=1 -d "$1" -f "$2" 2>&1 >/dev/null | grep -E 'ERROR|PARAR' | cut -c1-300 || true; [ "${PIPESTATUS[0]}" = 0 ] || { echo "PARAR: $2 falhou em $1"; exit 1; }; }
createdb espelho; psql -X -q -d espelho -v DBNAME=espelho -f "$X/base.sql" > /dev/null; psql -X -q -d espelho -f "$X/espelho.sql" > /dev/null 2>&1
# as funções REAIS que o pacote do D1 troca por dublês voltam por cima
psql -X -tA -d espelho -c "select string_agg(pg_get_functiondef(p.oid), E';\n') || ';' from pg_proc p where p.oid in ('public.pts_hml_joana(text,jsonb)'::regprocedure, 'public.estudio_joana(text,jsonb)'::regprocedure, 'pts_hml._joana_limpar(text,integer)'::regprocedure)" > "$X/reais.sql"
createdb -T espelho hml
for f in hml-28-12 bordas recusas-hml projetos; do p hml "$X/d1/bancada/$f.sql"; done; p hml "$X/reais.sql"; p hml "$AQ/testes/hml.sql"
# d1 = pacote do D1 como está; d1l = com o ajuste de para-d1/ (módulo no caminho; executor e auditor da liberação)
cp -r "$X/d1" "$X/d1l"; node "$AQ/para-d1/ajustar.mjs" "$X/d1l" > /dev/null; SQL=${SQL:-$AQ/sql}
for k in d1 d1l; do createdb -T hml $k; for f in c1_entendimento c2_c3_coordenacao c1_c3_caminho c1_c3_encaixe_missao; do p $k "$X/$k/sql/$f.sql"; done; p $k "$X/$k/testes/preparo.sql"; done
createdb -T d1 portas_sem_ajuste; createdb -T d1l portas; for b in portas_sem_ajuste portas; do for f in 01_liberacao 02_encaixe_criacao 03_encaixe_vinculo 04_encaixe_auditor; do p $b "$SQL/$f.sql"; done; p $b "$AQ/testes/ajuda.sql"; done
node "$X/d1/funcao/encaixar.mjs" "$X/v30" "$X/fn" > /dev/null
export X AQ SQL
