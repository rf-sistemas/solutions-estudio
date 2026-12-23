#!/usr/bin/env bash
# Etapa 7 corrigida do D6 (fc5bddd) sobre a SOL v14 publicada (D7) · roda tudo da v14, a preparação (Aprovar/Publicar, E7-7) e os testes do D6 da etapa 7 e das correções. Uso: SDK_JS=<supabase.js> bash testes/etapa7/rodar.sh [pasta-saidas]
set -uo pipefail
RAIZ=$(cd "$(dirname "$0")/../.." && pwd); S=${1:-$RAIZ/testes/etapa7/saidas}; mkdir -p "$S"
export CHROME=${CHROME:-/usr/bin/google-chrome} PLAYWRIGHT=${PLAYWRIGHT:-$(ls /opt/node-tools/node_modules/playwright/index.mjs /opt/npm-tools/node_modules/playwright/index.mjs 2>/dev/null | head -1)}
cd "$RAIZ"
bash testes/v14/rodar.sh "$S" > /dev/null
node --test --test-concurrency=1 testes/etapa7/preparacao.test.mjs > "$S/sol-preparacao.txt" 2>&1
# testes da etapa 7 e das correções do D6: aprovacao-visual/teste/ trazido byte a byte de fc5bddd (M-08 confere)
A=${D6:-.}/aprovacao-visual/teste
[ -f "$A/produtividade.test.cjs" ] || { echo "sem D6=<worktree de fc5bddd>: testes do D6 da etapa 7 pulados" > "$S/d6-etapa7-pulado.txt"; grep -HE "^# (pass|fail) |^saida: " "$S"/*.txt; exit 0; }
node --test $A/produtividade.test.cjs > "$S/d6-produtividade.txt" 2>&1
node $A/produtividade-e2e.mjs > "$S/d6-produtividade-e2e.txt" 2>&1; echo "saida: $?" >> "$S/d6-produtividade-e2e.txt"
node --test $A/correcoes-4761702.test.cjs > "$S/d6-correcoes.txt" 2>&1
node $A/correcoes-4761702-e2e.mjs > "$S/d6-correcoes-e2e.txt" 2>&1; echo "saida: $?" >> "$S/d6-correcoes-e2e.txt"
NODE_OPTIONS="--import=$PWD/testes/etapa7/mime-mjs.mjs" node --test --test-concurrency=1 $A/produtividade-sol.test.mjs > "$S/d6-produtividade-sol.txt" 2>&1
grep -HE "^# (pass|fail) |^saida: " "$S"/*.txt
