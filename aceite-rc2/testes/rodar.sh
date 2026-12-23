#!/bin/bash
# D4 · item 4 da ordem de 22/12 — aceite da Joana RC2 (a05bed8). Uso (raiz): bash aceite-rc2/testes/rodar.sh [--completa]
# Monta, fora do ramo, a árvore do D4 (1b25853) com os 4 arquivos do D4 que a RC2 mudou. --completa roda também a suíte inteira do D4 (3 rodadas).
set -uo pipefail; cd "$(dirname "$0")/../.."; A=$PWD/aceite-rc2; L=$(mktemp -d); chmod 755 "$L"; W=$L/w; git worktree add -q --detach "$W" 1b25853; trap 'cd "$A/.."; git worktree remove --force "$W"; type parar_pg >/dev/null 2>&1 && parar_pg' EXIT
(cd "$W" && git checkout -q a05bed8 -- $(git diff --name-only 1b25853 a05bed8 -- joana-estudio-d4)); r=0; mostra() { grep -E '^(✔|✖|⚠|ℹ (pass|fail|todo))' | sed -E 's/ \([0-9.]+ms\)$//' | awk '!v[$0]++'; }
echo "== RC2 como foi entregue: adaptador"; RC2=$W node --test --test-reporter=spec "$A/testes/sondas-adaptador.test.mjs" > "$L/o1"; mostra < "$L/o1"
cd "$W"; export PORTA=${PORTA:-55765}; source joana-estudio-d4/testes/base.sh > "$L/base"; set +e; trap 'parar_pg; cd "$A/.."; git worktree remove --force "$W"' EXIT; $PSQL -q -c "create database sonda template d4"
echo "== RC2 como foi entregue: banco"; RC2=$W D4_PSQL=$PSQL node --test --test-reporter=spec "$A/testes/sondas-banco.test.mjs" > "$L/o2" || { r=1; grep -A12 'failing tests' "$L/o2"; }; mostra < "$L/o2"
if [ "${1:-}" = --completa ]; then echo "== suíte inteira do D4 sobre a RC2"; PORTA=55766 bash joana-estudio-d4/testes/rodar.sh > "$L/o3" 2>&1 || r=1; grep -E '^(== rodada|✖|ℹ (pass|fail))' "$L/o3"; fi
patch -s -p1 < "$A/proposta-r1-r2.patch"; echo "== RC2 com a proposta do D4 (R-1 e R-2)"; RC2=$W CORRIGIDA=1 node --test --test-reporter=spec "$A/testes/sondas-adaptador.test.mjs" > "$L/o4" || r=1; mostra < "$L/o4"; exit $r
