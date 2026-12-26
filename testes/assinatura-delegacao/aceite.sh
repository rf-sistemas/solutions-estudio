#!/bin/bash
# bash testes/assinatura-delegacao/aceite.sh   Aceite do cadastro no banco do D4 (CD-01 a CD-08). Sai com erro enquanto faltar algum.
AD=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); AD_RAIZ=$(cd "$AD/../.." && pwd); AD_S=$(mktemp)
source "$AD_RAIZ/janelas-delegadas-d4/testes/base.sh"; set +e
D4_APOIO="file://$AD_RAIZ/janelas-delegadas-d4/testes/apoio.mjs" node --test --test-timeout=60000 --test-reporter=spec --no-warnings "$AD/aceite-cadastro.test.mjs" > "$AD_S" 2>&1; [ -n "${CRU:-}" ] && cat "$AD_S" >&2
sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$AD_S" | grep -E "^(✔|✖) CD-" | tee "$AD_S.r"; echo "total: $(grep -c '^✔' "$AD_S.r") atendidos, $(grep -c '^✖' "$AD_S.r") pendentes"; [ "$(grep -c '^✔' "$AD_S.r")" = 8 ]
