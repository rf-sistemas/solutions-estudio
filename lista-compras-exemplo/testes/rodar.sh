#!/bin/bash
# Testes e defeitos plantados ao mesmo tempo. bash lista-compras-exemplo/testes/rodar.sh
# Precisa de Node 22 e Playwright com Chromium (PLAYWRIGHT=<caminho> se não estiver no lugar padrão).
D=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
export PLAYWRIGHT="${PLAYWRIGHT:-$(npm root -g)/playwright}"
node "$D/mutacoes.mjs" > "$T/m" 2>&1 & p=$!
node --test --test-reporter=spec "$D/lista.test.mjs" > "$T/t" 2>&1; a=$?; wait $p; b=$?
sed -E 's/ \([0-9.]+ms\)//; /duration_ms/d' "$T/t"; cat "$T/m"; [ $a = 0 ] && [ $b = 0 ] && echo "RESULTADO: certo" || { echo "RESULTADO: FALHOU"; exit 1; }
