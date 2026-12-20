#!/bin/bash
# D4 · Demanda nº 20 — monta o banco do Estúdio num Postgres 16 DESCARTÁVEL (só socket local, sem rede) e deixa $PSQL pronto.
# Nunca aponta para o banco real. Reaproveita, SEM COPIAR NEM ALTERAR, o apoio do D1 (supabase/testes/janela2/apoio) e a cadeia
# oficial inteira do supabase/ORDEM.txt (schema.sql … v5.10), na versão do commit de referência do MCP (51e61a1).
# Uso: source joana-estudio-d4/testes/base.sh   (a partir da raiz do repositório). Cria:
#   base = cadeia completa + fixtures do D1 + JANELA/2   ·   d4 = base + d4_joana_estudio.sql (a proposta desta missão)
set -euo pipefail
R=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd); AP="$R/supabase/testes/janela2/apoio"; D4="$R/joana-estudio-d4"
TMP=${TMPPG:-$(mktemp -d)}; PORTA=${PORTA:-55620}; PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}; mkdir -p "$TMP"; chmod 755 "$TMP"
if [ "$(id -u)" = 0 ]; then chown -R postgres "$TMP"; run_pg() { su postgres -c "$1"; }; PGU=postgres; else run_pg() { bash -c "$1"; }; PGU=$(id -un); fi
run_pg "$PGBIN/initdb -D $TMP/data -A trust -U $PGU >/dev/null && $PGBIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP -c listen_addresses=' -l $TMP/log -w start >/dev/null"
parar_pg() { run_pg "$PGBIN/pg_ctl -D $TMP/data stop -m fast" >/dev/null 2>&1 || true; }
trap parar_pg EXIT
export PSQL="psql -X -h $TMP -p $PORTA -U $PGU"
$PSQL -q -c "create database base"
$PSQL -d base -q -v ON_ERROR_STOP=1 -f "$AP/00_stubs_supabase.sql" >/dev/null
$PSQL -d base -q -v ON_ERROR_STOP=1 -f "$D4/testes/apoio/01_stubs_storage.sql" >/dev/null
for f in $(grep -vE '^\s*(#|$)' "$R/supabase/ORDEM.txt"); do
  sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "$R/supabase/$f" | $PSQL -d base -q -v ON_ERROR_STOP=1 -f - >/dev/null 2>"$TMP/err" || { echo "erro em $f"; grep -v NOTICE "$TMP/err" | head -3; exit 1; }
done
# pts_hml_joana_v2.sql (OD 015: dev1-claude como executor) está no repositório mas FORA do ORDEM.txt; o MCP 51e61a1 já o pressupõe.
$PSQL -d base -q -v ON_ERROR_STOP=1 -f "$R/supabase/pts_hml_joana_v2.sql" >/dev/null
$PSQL -d base -q -v ON_ERROR_STOP=1 -f "$AP/prova_eventos_p0.sql" >/dev/null 2>&1 || true
$PSQL -d base -q -v ON_ERROR_STOP=1 -f "$AP/05_fixtures.sql" >/dev/null 2>&1
$PSQL -d base -q -v ON_ERROR_STOP=1 -f "$R/supabase/pts_hml_janela2_g1eb1t.sql" >/dev/null 2>&1
$PSQL -d base -q -v ON_ERROR_STOP=1 -f "$D4/testes/apoio/10_ficticios.sql" >/dev/null
$PSQL -q -c "create database d4 template base"
$PSQL -d d4 -q -v ON_ERROR_STOP=1 -f "$D4/sql/d4_joana_estudio.sql" >/dev/null 2>"$TMP/err" || { echo "erro na proposta"; grep -v NOTICE "$TMP/err" | head -5; exit 1; }
# 3ª missão (I-3/M-3): sem cadastro individual ninguém entra; o cadastro FICTÍCIO vem depois da proposta (Ana, Bruno, Carla só em 'teste')
node "$D4/testes/apoio/acessos-ficticios.mjs" | $PSQL -d d4 -q -v ON_ERROR_STOP=1 -f - >/dev/null   # v4 (B-1): cadastro assinado (passkey fictícia)
# compatibilidade com a candidata v16 do D1: 5e13325 (claude/d1-v16-prot) ou, sem ela, e68da73 — o SQL é idêntico nas duas
# (o delta 5e13325 é só index.ts + protecao-passo.ts). base16 = base + leitura v15 da v16 + SQL do D4 que a v16 integrou (fila
# classificada, Central segura e o gatilho OPCIONAL d4_ordem_unica). base16sem = o mesmo SEM o gatilho opcional (como na 1ª homologação).
# Lidos direto do commit (git show), sem copiar nem alterar. d4v16 / d4v16sem = cada um + esta proposta.
V16=""; for c in 5e13325 e68da73; do git -C "$R" cat-file -e $c 2>/dev/null && { V16=$c; break; }; done
if [ -n "$V16" ]; then
  $PSQL -q -c "create database base16sem template base"
  for f in supabase/pts_hml_v15_leitura_mcp.sql autonomia-d4/sql/d4_fila_classificada.sql autonomia-d4/sql/d4_central_seguro.sql; do
    git -C "$R" show "$V16:$f" | $PSQL -d base16sem -q -v ON_ERROR_STOP=1 -f - >/dev/null 2>"$TMP/err" || { echo "erro em $V16:$f"; grep -v NOTICE "$TMP/err" | head -3; exit 1; }
  done
  $PSQL -q -c "create database base16 template base16sem"
  git -C "$R" show "$V16:autonomia-d4/sql/d4_ordem_unica.sql" | $PSQL -d base16 -q -v ON_ERROR_STOP=1 -f - >/dev/null 2>"$TMP/err" || { echo "erro no gatilho"; exit 1; }
  for d in d4v16:base16 d4v16sem:base16sem; do
    $PSQL -q -c "create database ${d%%:*} template ${d##*:}"
    $PSQL -d ${d%%:*} -q -v ON_ERROR_STOP=1 -f "$D4/sql/d4_joana_estudio.sql" >/dev/null 2>"$TMP/err" || { echo "erro na proposta sobre ${d%%:*}"; grep -v NOTICE "$TMP/err" | head -5; exit 1; }
    node "$D4/testes/apoio/acessos-ficticios.mjs" | $PSQL -d ${d%%:*} -q -v ON_ERROR_STOP=1 -f - >/dev/null
  done
  export D4_V16=1 D4_V16_COMMIT=$V16
else
  echo "aviso: v16 do D1 ausente (5e13325/e68da73) — rode 'git fetch origin claude/d1-v16-prot'; as rodadas v16 serão puladas"
fi
echo "== base: ORDEM.txt completo + fixtures do D1 + JANELA/2 + dados fictícios; d4 = base + d4_joana_estudio.sql; d4v16 = base + v16 ($V16) + proposta; d4v16sem = idem sem o gatilho opcional d4_ordem_unica"
