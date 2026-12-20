#!/usr/bin/env bash
# SOL v14 (D7) · roda todas as suítes e as contraprovas. Uso: SDK_JS=<supabase.js 2.120.0> [D5=<pasta com as sondas do D5>] [D4=<checkout be0b5be>] bash testes/v14/rodar.sh [pasta-saidas]
set -uo pipefail
RAIZ=$(cd "$(dirname "$0")/../.." && pwd); S=${1:-$RAIZ/testes/v14/saidas}; mkdir -p "$S"
export CHROME=${CHROME:-/usr/bin/google-chrome} PLAYWRIGHT=${PLAYWRIGHT:-$(ls /opt/node-tools/node_modules/playwright/index.mjs /opt/npm-tools/node_modules/playwright/index.mjs 2>/dev/null | head -1)}
cd "$RAIZ"
node paineis/gerar-previa.mjs > /dev/null
for t in v14/v14 parecer-d5/parecer modos/modos paineis/paineis integracao-visual/integracao conta/conta; do node --test --test-concurrency=1 testes/$t.test.mjs > "$S/sol-$(basename $t).txt" 2>&1; done
A=aprovacao-visual/teste
for t in aprovacao captura ditado comparacao integracao; do node --test $A/$t.test.cjs > "$S/d6-$t.txt" 2>&1; done
node --test $A/anexos.test.mjs > "$S/d6-anexos.txt" 2>&1
for t in tela-e2e captura-e2e ditado-e2e comparacao-e2e anexos-e2e; do node $A/$t.mjs > "$S/d6-$t.txt" 2>&1; echo "saida: $?" >> "$S/d6-$t.txt"; done
bash $A/mutacoes.sh > "$S/d6-mutacoes.txt" 2>&1
if [ -n "${D5:-}" ]; then   # contraprova: as sondas do D5 (solutions-tests, privado) rodadas sobre a v14
  for t in sondas-v13 sondas-v12 reversao-sw; do RAIZ="$RAIZ" node --test --test-concurrency=1 "$D5/$t.test.mjs" > "$S/d5-$t.txt" 2>&1; done
  [ -n "${D4:-}" ] && RAIZ="$RAIZ" D4="$D4" node --test --test-concurrency=1 "$D5/integracao-sol.test.mjs" > "$S/d5-integracao-sol.txt" 2>&1
fi
grep -HE "^# (pass|fail) |^saida: " "$S"/*.txt
