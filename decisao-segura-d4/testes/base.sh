# D4 · monta os bancos descartáveis (só socket local) e a pts-hml com o patch. Uso: source decisao-segura-d4/testes/base.sh (na raiz do repositório)
#   ds_hoje = Central do ramo com S20-1 e S20-2 aplicados · ds_novo = ds_hoje + d4_decisao_segura.sql
export PORTA=${PORTA:-55681}; source autonomia-d4/testes/base.sh
S=autonomia-d4/sql; Q=decisao-segura-d4
ap() { local d=$1; shift; for f in "$@"; do $PSQL -d $d -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>"$TMP/err" || { echo "FALHA ao aplicar $f em $d"; grep -v NOTICE "$TMP/err" | head -5; exit 1; }; done; }
novo() { $PSQL -q -c "create database $1 template $2"; }
novo ds_hoje jbase
ap ds_hoje autonomia-d4/testes/apoio/20_estado_hml_20261220.sql supabase/pts_hml_joana_v2.sql $S/d4_fila_classificada.sql $S/d4_central_seguro.sql $S/d4_projeto_repositorio.sql $S/d4_ordem_unica.sql
$PSQL -d ds_hoje -q -c "create table if not exists public.operadores (email text primary key, nome text, ativo boolean not null default true)" 2>/dev/null
novo ds_novo ds_hoje; ap ds_novo $Q/sql/d4_decisao_segura.sql
EDGE=$TMP/edge; mkdir -p $EDGE/supabase/functions; cp -r custodia $EDGE/; cp -r supabase/functions/pts-hml $EDGE/supabase/functions/; (cd $EDGE && patch -s -p1) < $Q/edge/pts-hml-rota.patch; cp $Q/edge/decisao-maestro.ts $Q/edge/decisao-tecnica.ts $EDGE/supabase/functions/pts-hml/; chmod -R a+rX $EDGE
export D4_PSQL="$PSQL" D4_PTS_INDEX=$EDGE/supabase/functions/pts-hml/index.ts
