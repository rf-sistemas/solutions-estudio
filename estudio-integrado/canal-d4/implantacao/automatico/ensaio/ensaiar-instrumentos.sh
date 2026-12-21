#!/bin/bash
# D8 · ensaio dos instrumentos do teste automático (prontidao.sql, acompanhar.sql, relatorio.mjs) num Postgres 16 DESCARTÁVEL:
# banco v4 do D4 (@9835cf8, pelo banco-laboratorio.sh) + SQL v0.2 do D1 (@f3e6a01, lido do git, SEM alterar) + canal e Joana do laboratório.
# O ChatGPT e a Edge do D1 são simulados SÓ pelas operações SQL reais do D1 (emitir_estudio, pendentes, pegar, resultado, mensagem, confirmar).
# Uso (da raiz do repositório): bash estudio-integrado/canal-d4/implantacao/automatico/ensaio/ensaiar-instrumentos.sh
set -euo pipefail
A=$(cd "$(dirname "$0")" && pwd); C=$(cd "$A/../../.." && pwd); R=$(cd "$C/../.." && pwd)
D1=${D8_D1_EVENTOS:-f3e6a014292cc17420d39ff55c8e291afcdfc7ca}
git -C "$R" cat-file -e "$D1" 2>/dev/null || git -C "$R" fetch -q origin claude/d1-eventos-estudio
[ -d "$C/node_modules/@electric-sql/pglite" ] || (cd "$C" && npm ci --no-audit --no-fund >/dev/null)
node "$C/alheios.mjs" "$C/.alheios" >/dev/null 2>&1
source "$C/bin/banco-laboratorio.sh"
git -C "$R" show "$D1:supabase/prova/prova_eventos_v02.sql" | $D4_PSQL -d d8lab -q -v ON_ERROR_STOP=1 -f - >/dev/null
# só no laboratório: completa o esboço de pg_cron da base do D4 com as colunas reais usadas pela prontidão (active, job_run_details)
$D4_PSQL -d d8lab -q -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
alter table cron.job add column if not exists active boolean not null default true;
create table if not exists cron.job_run_details (jobid bigint, runid bigserial primary key, status text, return_message text, start_time timestamptz, end_time timestamptz);
SQL
echo "== SQL v0.2 do D1 @${D1:0:7} aplicado no laboratório: md5 $($D4_PSQL -d d8lab -Atc "select md5(pg_get_functiondef('public.prova_eventos(text,jsonb)'::regprocedure))")"
node --no-warnings --test --test-concurrency=1 --test-reporter=spec "$A/instrumentos.test.mjs"
