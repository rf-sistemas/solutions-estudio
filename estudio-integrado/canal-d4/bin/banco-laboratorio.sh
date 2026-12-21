#!/bin/bash
# D8 · Demanda nº 20 · integração do canal da Joana — banco v4 do D4 num Postgres 16 DESCARTÁVEL (só socket local, sem rede).
# Nunca aponta para o banco real e não aplica SQL em lugar nenhum além desse Postgres temporário.
# Usa, SEM COPIAR NEM ALTERAR, o testes/base.sh do D4 @9835cf8 (cadeia oficial do supabase/ORDEM.txt + d4_joana_estudio.sql + cadastro
# fictício dele), numa árvore de trabalho separada desse commit. Depois:
#   d8lab    = d4 + semente fictícia do D8 (logins, projetos e cadastro individual pelas operações autorizar_acesso/registrar_ciencia do D4)
#   d8previa = d8lab + limpeza-previa.sql → exportado (pg_dump --inserts) para .banco/banco-v4-previa.sql, que a prévia carrega no PGlite
# Uso: source estudio-integrado/canal-d4/bin/banco-laboratorio.sh   (deixa D4_PSQL e D8_DB=d8lab; o Postgres para quando o shell sai)
set -euo pipefail
_C=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd); _R=$(cd "$_C/../.." && pwd)
D4_COMMIT=${D8_D4_BANCO:-9835cf8}   # D8_D4_BANCO: ensaio de compatibilidade com o SQL de outra versão do D4 (ex.: v5.1 fe1f0a3)
WT=${D8_WT_D4:-/tmp/d8-wt-d4-$D4_COMMIT}
if [ ! -d "$WT/joana-estudio-d4" ]; then
  git -C "$_R" cat-file -e "$D4_COMMIT" 2>/dev/null || git -C "$_R" fetch -q origin claude/d4-joana-estudio-maestro
  git -C "$_R" worktree add -q --detach "$WT" "$D4_COMMIT"
fi
[ "$(git -C "$WT" rev-parse --short=7 HEAD)" = "$D4_COMMIT" ] || { echo "árvore $WT não está em $D4_COMMIT"; exit 1; }
export PORTA=${PORTA:-55660}
( cd "$WT" && true )
source "$WT/joana-estudio-d4/testes/base.sh" >/dev/null
export D4_PSQL="$PSQL" D8_DB=d8lab
$PSQL -q -c "create database d8lab template d4"
node -e 'import(process.argv[2]).then((a) => process.stdout.write(require(process.argv[1]).sqlSemente(a)))' "$_C/pessoas-laboratorio.js" "$WT/joana-estudio-d4/testes/apoio/assinar.mjs" | $PSQL -d d8lab -q -v ON_ERROR_STOP=1 -At -f - >/dev/null
$PSQL -q -c "create database d8previa template d8lab"
$PSQL -d d8previa -q -v ON_ERROR_STOP=1 -f "$_C/banco/limpeza-previa.sql" >/dev/null
mkdir -p "$_C/.banco"
"${PGBIN:-/usr/lib/postgresql/16/bin}/pg_dump" -h "$TMP" -p "$PORTA" -U "$PGU" -d d8previa --no-owner --no-privileges --inserts \
  | grep -v '^\\' | sed '/^SELECT pg_catalog.set_config(.search_path/d' > "$_C/.banco/banco-v4-previa.sql"
echo "== laboratório: Postgres 16 descartável em $TMP:$PORTA · d8lab (semente fictícia) · d8previa exportado para .banco/banco-v4-previa.sql ($(wc -c < "$_C/.banco/banco-v4-previa.sql") bytes)"
