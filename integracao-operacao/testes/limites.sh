#!/bin/bash
# bash integracao-operacao/testes/limites.sh   Node 22 e git. MC-09 e MC-10 da v29, delta, e os outros casos MC do limite.ts repetidos sobre o limite.ts da v29.
set -uo pipefail
R=$(cd "$(dirname "$0")/../.." && pwd); D=$(mktemp -d); trap 'rm -rf "$D"' EXIT; N="node --test --experimental-strip-types --no-warnings --test-reporter=spec"
for c in 916b55facd3a19de0a9e8828d993780d8db20876 824ca80ae7a6edfecc4d3edd79648b77dbb149cc 901d284936d3cbb742f4a011ba19c9b1f5da6816; do git -C "$R" cat-file -e $c 2>/dev/null || git -C "$R" fetch -q origin $c; done
mkdir "$D/x"; cp -r "$R/operacional-joana" "$D/x/"; cp "$R/protocolo/joana-integral/v18/mcp-estudio-v29/limite.ts" "$D/x/operacional-joana/mcp/limite.ts"
$N "$R/integracao-operacao/testes/limites.test.mjs" > "$D/a" 2>&1; a=$?; $N --test-name-pattern='MC-(01|02|06|07|08|11|12)' "$D/x/operacional-joana/testes/mcp.test.mjs" > "$D/b" 2>&1; b=$?
sed '/failing tests/,$d' "$D/a" | grep -E '^(✔|✖) ' | sed -E 's/ \([0-9.]+ms\)//'; echo "-- mcp.test.mjs do operacional-joana, sem mudança, sobre o limite.ts da v29"; sed '/failing tests/,$d' "$D/b" | grep -E '^(✔|✖) ' | sed -E 's/ \([0-9.]+ms\)//' | cut -c1-110
[ $a$b = 00 ] || { grep -hE 'Error|expected|actual' "$D/a" "$D/b" | head -30; exit 1; }
