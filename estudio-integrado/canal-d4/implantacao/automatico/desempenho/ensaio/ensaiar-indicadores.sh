#!/bin/bash
# D8 · ensaio do indicadores.sql/indicadores.mjs num Postgres 16 DESCARTÁVEL, com o banco do D4 na versão pedida e o SQL v0.2 do D1.
# Uso (da raiz do repositório):
#   bash …/desempenho/ensaio/ensaiar-indicadores.sh            → banco v4 do D4 (@9835cf8, o que está no HML)
#   D8_D4=df6805c bash …/ensaiar-indicadores.sh                → banco e MCP da v5.2 do D4 (recebimento automático, NÃO aplicada no HML)
set -euo pipefail
A=$(cd "$(dirname "$0")" && pwd); AUTO=$(cd "$A/../.." && pwd); C=$(cd "$AUTO/../.." && pwd); R=$(cd "$C/../.." && pwd)
export D8_D4_BANCO=${D8_D4:-9835cf8} D8_D4_MODULOS=${D8_D4:-9835cf8}
D1=${D8_D1_EVENTOS:-f3e6a014292cc17420d39ff55c8e291afcdfc7ca}
git -C "$R" cat-file -e "$D1" 2>/dev/null || git -C "$R" fetch -q origin claude/d1-eventos-estudio
git -C "$R" cat-file -e "$D8_D4_BANCO" 2>/dev/null || git -C "$R" fetch -q origin claude/d4-recebimento-joana claude/d4-joana-estudio-maestro
[ -d "$C/node_modules/@electric-sql/pglite" ] || (cd "$C" && npm ci --no-audit --no-fund >/dev/null)
rm -rf "$C/.alheios" && node "$C/alheios.mjs" "$C/.alheios" >/dev/null 2>&1   # módulos do D4 na versão pedida (o apoio lê .alheios)
source "$C/bin/banco-laboratorio.sh"
git -C "$R" show "$D1:supabase/prova/prova_eventos_v02.sql" | $D4_PSQL -d d8lab -q -v ON_ERROR_STOP=1 -f - >/dev/null
echo "== D4 banco/MCP @$D8_D4_BANCO · D1 SQL v0.2 @${D1:0:7}: md5 $($D4_PSQL -d d8lab -Atc "select md5(pg_get_functiondef('public.prova_eventos(text,jsonb)'::regprocedure))") · recebimento: $($D4_PSQL -d d8lab -Atc "select coalesce(to_regclass('estudio_joana.recebimento')::text, 'ausente')")"
node --no-warnings --test --test-concurrency=1 --test-reporter=spec "$A/indicadores.test.mjs"
rm -rf "$C/.alheios" && D8_D4_MODULOS=9835cf8 node "$C/alheios.mjs" "$C/.alheios" >/dev/null 2>&1   # volta ao padrão (v4)
