#!/usr/bin/env bash
# Preparação da etapa 7 (D7) · roda tudo da v14 e mais a preparação e a etapa 7 do D6. Uso: SDK_JS=<supabase.js> bash testes/etapa7/rodar.sh [pasta-saidas]
set -uo pipefail
RAIZ=$(cd "$(dirname "$0")/../.." && pwd); S=${1:-$RAIZ/testes/etapa7/saidas}; mkdir -p "$S"
export CHROME=${CHROME:-/usr/bin/google-chrome} PLAYWRIGHT=${PLAYWRIGHT:-$(ls /opt/node-tools/node_modules/playwright/index.mjs /opt/npm-tools/node_modules/playwright/index.mjs 2>/dev/null | head -1)}
cd "$RAIZ"
bash testes/v14/rodar.sh "$S" > /dev/null
node --test --test-concurrency=1 testes/etapa7/preparacao.test.mjs > "$S/sol-preparacao.txt" 2>&1
A=aprovacao-visual/teste
node --test $A/produtividade.test.cjs > "$S/d6-produtividade.txt" 2>&1
node $A/produtividade-e2e.mjs > "$S/d6-produtividade-e2e.txt" 2>&1; echo "saida: $?" >> "$S/d6-produtividade-e2e.txt"
grep -HE "^# (pass|fail) |^saida: " "$S"/*.txt
