#!/bin/bash
# D4 · V-2 integrada (tela do D4 + banco do D1). bash testes/joana/v2-continuidade/rodar.sh   (Node 22, PostgreSQL 16; tudo local e descartável)
# Contraprovas: VETOS=0 = banco sem a correção do D1 · CANAL=<canal-joana-d4.mjs antigo> = tela sem a correção do D4
AQUI=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); export D4DIR=$(cd "$AQUI/../../../joana-estudio-d4" && pwd) PORTA=${PORTA:-55971}
source "$AQUI/../../../protocolo/joana-integral/registros-reais/testes/base.sh"; set +e
node --test --experimental-strip-types --no-warnings --test-reporter=spec ${FILTRO:+--test-name-pattern="$FILTRO"} "$AQUI/continuidade.test.mjs" > "$X/s" 2>&1; r=$?
[ -n "${CRU:-}" ] && cat "$X/s"; sed '/failing tests:/,$d' "$X/s" | sed -E 's/ \([0-9.]+ms\)//' | grep -E "^(✔|✖|ℹ (pass|fail))"; exit $r
