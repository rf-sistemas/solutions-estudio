#!/bin/bash
# D8 · integração D1 × D4 × D7 em LABORATÓRIO. Monta os worktrees dos commits conferidos, o Postgres 16 DESCARTÁVEL (bin/banco-integrado.sh)
# e roda teste/integrado.test.mjs. Nada sai da máquina; nada é implantado; dados fictícios; o modelo da Joana integral é SIMULADO.
# Uso (da raiz do solutions-estudio): bash estudio-integrado/canal-d4/integracao-d1d4d7/bin/rodar-integrado.sh [saida-dir]
# Variáveis: D8_TESTE=integrado|anexos-c7 (arquivo de teste); D8_ENCAIXE=novo (encaixe deste ramo); D4_PAGINA=v4|v54 (arquivos do D4 que a página carrega: os do ramo do D7 ou os do D4 v5.4); T_REPO (clone do solutions-tests)
set -euo pipefail
I=$(cd "$(dirname "$0")/.." && pwd); RAIZ=$(cd "$I/../../.." && pwd); SAIDA=${1:-$RAIZ/estudio-integrado/saidas/integracao-d1d4d7}
D1C=${D1C:-ebefe36}; D4C=${D4C:-c7ad67c}; D7C=${D7C:-ee266bf}; TC=${TC:-9861c06}; T_REPO=${T_REPO:-$(cd "$RAIZ/../solutions-tests" 2>/dev/null && pwd)}
export D1_WT=/tmp/d8i-d1-$D1C D4_WT=/tmp/d8i-d4-$D4C D7_WT=/tmp/d8i-d7-$D7C T_WT=/tmp/d8i-tests-$TC D8_RAIZ=$RAIZ
for par in "$D1_WT:$D1C:claude/d1-joana-integral-tst:$RAIZ" "$D4_WT:$D4C:claude/d4-v54-sessoes-recuperacao:$RAIZ" "$D7_WT:$D7C:claude/d7-joana-rapida-correcao:$RAIZ" "$T_WT:$TC:claude/d1-canal-direto:$T_REPO"; do
  IFS=: read -r wt c ramo repo <<<"$par"
  git -C "$repo" cat-file -e "$c^{commit}" 2>/dev/null || git -C "$repo" fetch -q origin "$ramo"
  [ -d "$wt" ] || git -C "$repo" worktree add -q --detach "$wt" "$c"
  [ "$(git -C "$wt" rev-parse --short=7 HEAD)" = "${c:0:7}" ] || { echo "worktree $wt fora do commit $c"; exit 1; }
done
export TMPPG=${TMPPG:-/tmp/d8i-pg} PORTA=${PORTA:-55801}
[ -d "$TMPPG/data" ] && { su postgres -c "/usr/lib/postgresql/16/bin/pg_ctl -D $TMPPG/data stop -m fast" >/dev/null 2>&1 || true; rm -rf "$TMPPG"; }
mkdir -p "$SAIDA" "$TMPPG/npm"; export SAIDA_BANCO=$SAIDA/banco.txt; : > "$SAIDA_BANCO"
(cd "$TMPPG/npm" && [ -d node_modules/pg ] || (npm init -y >/dev/null && npm i pg@8.13.1 --no-audit --no-fund >/dev/null))
source "$I/bin/banco-integrado.sh"
trap 'su postgres -c "/usr/lib/postgresql/16/bin/pg_ctl -D $TMPPG/data stop -m fast" >/dev/null 2>&1 || true' EXIT
# a outra ordem (o D4 v5.4 chega DEPOIS da Joana integral, como no HML): reaplicar a migração do D4 sobre o banco integrado
$PSQL -q -c "create database int_ordem template $INT_DB"
if $PSQL -d int_ordem -q -v ON_ERROR_STOP=1 -1 -f "$D4_WT/joana-estudio-d4/sql/d4_joana_estudio.sql" > "$TMPPG/ordem.log" 2>&1; then echo "OK    D4 v5.4 reaplicado depois da Joana integral (conferência I-1 do D4 passa)" >> "$SAIDA_BANCO"
else echo "FALHA D4 v5.4 reaplicado depois da Joana integral: $(grep -v NOTICE "$TMPPG/ordem.log" | head -3 | tr '\n' ' ')" >> "$SAIDA_BANCO"; fi
export PG_MODULO=$TMPPG/npm/package.json PGSOCK=$TMPPG PGPORT=$PORTA PGUSER=postgres D4_DB=$INT_DB D4_PSQL="$PSQL"
cd "$RAIZ"; set +e
node --no-warnings --test --test-concurrency=1 --test-reporter=spec ${D8_FILTRO:+--test-name-pattern="$D8_FILTRO"} "$I/teste/${D8_TESTE:-integrado}.test.mjs" > "$SAIDA/testes-${D8_TESTE:+$D8_TESTE-}${D4_PAGINA:-v4}.txt" 2>&1; rc=$?
grep -E "^(✔|✖)|^ℹ (pass|fail)" "$SAIDA/testes-${D8_TESTE:+$D8_TESTE-}${D4_PAGINA:-v4}.txt"; exit $rc
