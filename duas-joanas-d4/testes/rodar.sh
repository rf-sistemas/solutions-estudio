#!/bin/bash
# [FILTRO='^VJ-04'] [V30=1] bash rodar.sh
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e
node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="${FILTRO:-^VJ}" "$DJ/testes/versao.test.mjs" "$DJ/testes/vinculo.test.mjs" > "$X/saida" 2>&1; [ -n "${CRU:-}" ] && cat "$X/saida"
sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$X/saida" | grep -E '^(✔|✖) VJ|^acréscimo|versão testada'; o=$(sed '/failing tests:/,$d' "$X/saida" | grep -c '^✔ VJ'); f=$(sed '/failing tests:/,$d' "$X/saida" | grep -c '^✖'); echo "$o ok, $f falhas"; [ "$f" = 0 ] && [ "$o" -gt 0 ]
