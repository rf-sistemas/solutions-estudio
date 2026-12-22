#!/bin/bash
# D4 · coordenação pela Joana — PG16 DESCARTÁVEL (só socket local). Nunca aponta para o banco real.
# As peças dos outros são extraídas do git nos commits fixados, sem copiar para o ramo. Bancos: coantes (tudo o que já existe) e cobase (+ coordenação).
set -euo pipefail
export PORTA=${PORTA:-55741}
RAIZ=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd); cd "$RAIZ"
MAIN=3a314c8; git cat-file -e $MAIN^{commit} 2>/dev/null || git fetch -q origin main
export D4_PECAS=$(mktemp -d); chmod 755 "$D4_PECAS"
git archive $MAIN joana-estudio-d4 protocolo/joana-integral | tar -x -C "$D4_PECAS"     # canal v5.5 + C-3c e Joana integral v1.7, como no main
cp coordenacao-d4/rota/coordenacao.ts "$D4_PECAS/joana-estudio-d4/rota/"
(cd "$D4_PECAS" && patch -s -p1 < "$RAIZ/coordenacao-d4/rota/estudio-joana.patch" && patch -s -p1 < "$RAIZ/coordenacao-d4/proposta-d1/nucleo-v17-propor-ordens.patch")
C="$D4_PECAS/joana-estudio-d4"; J="$D4_PECAS/protocolo/joana-integral"
source autonomia-d4/testes/base.sh; source acionamento-d4/preparar.sh
ap() { local d=$1; shift; for f in "$@"; do $PSQL -d $d -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>"$TMP/err" || { echo "FALHA ao aplicar $f em $d"; grep -v NOTICE "$TMP/err" | head -5; exit 1; }; done; }
$PSQL -q -c "create database coantes"; AP=supabase/testes/janela2/apoio
ap coantes $AP/00_stubs_supabase.sql "$C/testes/apoio/01_stubs_storage.sql"
for f in $(grep -vE '^\s*(#|$)' supabase/ORDEM.txt); do sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "supabase/$f" > "$TMP/x.sql"; chmod a+r "$TMP/x.sql"; ap coantes "$TMP/x.sql"; done
ap coantes supabase/pts_hml_joana_v2.sql
$PSQL -d coantes -q -f $AP/prova_eventos_p0.sql >/dev/null 2>&1 || true; $PSQL -d coantes -q -f $AP/05_fixtures.sql >/dev/null 2>&1 || true
$PSQL -d coantes -q -v ON_ERROR_STOP=1 -f supabase/pts_hml_janela2_g1eb1t.sql >/dev/null 2>&1
S=autonomia-d4/sql
ap coantes "$C/testes/apoio/10_ficticios.sql" autonomia-d4/testes/apoio/20_estado_hml_20261220.sql $S/d4_fila_classificada.sql $S/d4_central_seguro.sql $S/d4_projeto_repositorio.sql $S/d4_ordem_unica.sql
$PSQL -d coantes -q -c "create table if not exists public.operadores (email text primary key, nome text, ativo boolean not null default true)" 2>/dev/null
ap coantes acionamento-d4/sql/d4_acionamento.sql "$C/sql/d4_joana_estudio.sql" decisao-segura-d4/sql/d4_decisao_segura.sql
node "$C/testes/apoio/acessos-ficticios.mjs" | $PSQL -d coantes -q -v ON_ERROR_STOP=1 -f - >/dev/null
# a trava da Joana integral: a tabela REAL do D1 (só ela; o resto da v1.7 é simulado no teste)
{ echo "create schema if not exists joana_memoria;"; grep -m1 '^create table joana_memoria.chamadas' "$J/sql/joana_integral_v1.sql"; sed -n '/^alter table joana_memoria.chamadas/,/;/p' "$J/v11/joana_integral_v1_1_tst.sql"; } > "$TMP/ch.sql"; chmod a+r "$TMP/ch.sql"; ap coantes "$TMP/ch.sql"
$PSQL -q -c "create database cobase template coantes"
ap cobase coordenacao-d4/proposta-d1/pts_hml_joana_d4_d8.sql "${CO_CANAL:-coordenacao-d4/sql/d4_canal_varias_tarefas.sql}" "${CO_SQL:-coordenacao-d4/sql/d4_coordenacao.sql}"
$PSQL -q -c "create database coantes_ref template coantes"   # referência da volta
export D4_PSQL="$PSQL"
echo "== coantes: o que já existe; cobase: + coordenação"
