#!/bin/bash
# D8 · as guardas de pedido suspenso ou cancelado contra a Joana nativa r9.1 REAL do D1 (919bde4: SQL e função), num PostgreSQL 16 DESCARTÁVEL. Nada alcança o HML.
# Uso (raiz): bash retomada-automatica-d8/testes/nativa.sh      SQLR=<arquivo> testa outra versão do retomada.sql. Simulados: o modelo, o disparo, o relógio
D8D=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); D8R=$(git -C "$D8D" rev-parse --show-toplevel); SQLR=$(realpath "${SQLR:-$D8D/../sql/retomada.sql}"); D8N=919bde4
for c in $D8N e085645; do git -C "$D8R" cat-file -e $c^{commit} 2>/dev/null || git -C "$D8R" fetch -q origin claude/d1-joana-nativa-r9-1 claude/d1-despertar-joana; done
D8W=$(mktemp -d)/n; git -C "$D8R" worktree add -q --detach "$D8W" $D8N || exit 1; export PORTA=${PORTA:-56611}; source "$D8W/protocolo/joana-integral/v183/testes/base.sh"; set +eu
d8fim=$(trap -p EXIT | sed "s/^trap -- '//; s/' EXIT$//"); trap "$d8fim"'; git -C "$D8R" worktree remove --force "$D8W"' EXIT
git -C "$D8R" show e085645:protocolo/despertar-joana/sql/despertar_joana_v03.sql > "$X/v03.sql"; cp "$SQLR" "$X/retomada.sql"; chmod a+r "$X"/*.sql
$PSQL -q -c "create database nr template jn183"; ap2 nr "$X/v03.sql"; ap2 nr "$X/retomada.sql"
export A183="$D8W/protocolo/joana-integral/v183/testes/apoio183.mjs"
node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec "$D8D/nativa.test.mjs" "$D8D/d5/nativa-dup.test.mjs" > "$X/s" 2>&1
sed '/failing tests/,$d' "$X/s" | grep -E '^(✔|✖) (NR|RV)-' | sed 's/ ([0-9.]*ms)//' | tee "$X/r"; echo "nativa r9.1: $(grep -c '^✔' "$X/r") aprovados, $(grep -c '^✖' "$X/r") reprovados"
[ -s "$X/r" ] && ! grep -q '^✖' "$X/r" || { sed -n '/failing tests/,$p' "$X/s" | grep -v node: | head -${LINHAS:-60}; [ -s "$X/r" ] || head -20 "$X/s"; exit 1; }
