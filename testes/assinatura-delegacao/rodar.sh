#!/bin/bash
# bash testes/assinatura-delegacao/rodar.sh   Regras, tela e banco. Local e descartável. Precisa de Node 22+, Playwright com Chromium e PostgreSQL 16.  PARTES="banco" roda só uma parte.
AD=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); AD_RAIZ=$(cd "$AD/../.." && pwd); AD_S=$(mktemp -d)
source "$AD_RAIZ/janelas-delegadas-d4/testes/base.sh"; set +e
export D4_APOIO="file://$AD_RAIZ/janelas-delegadas-d4/testes/apoio.mjs"
P=${PARTES:-regras tela banco}
for t in $P; do node --test --test-timeout=60000 --test-reporter=spec --experimental-strip-types --no-warnings "$AD/$t.test.mjs" > "$AD_S/$t" 2>&1 & done
for j in $(jobs -p); do wait "$j"; done
for t in $P; do [ -n "${CRU:-}" ] && cat "$AD_S/$t"; sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$AD_S/$t"; done | tee "$AD_S/tudo" | grep -E "^(✔|✖)"; [ -n "${CRU:-}" ] && cat "$AD_S/tudo" >&2
echo "total: $(grep -c '^✔ AD-' "$AD_S/tudo") ok, $(grep -c '^✖' "$AD_S/tudo") falhas"; [ "$(grep -c '^✔ AD-' "$AD_S/tudo")" = 55 ] && ! grep -q '^✖' "$AD_S/tudo"
