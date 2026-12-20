#!/bin/bash
# D4 · roda d8.test.mjs contra o laboratório do D8 SEM copiá-lo: usa D8_LAB, ou extrai a97f7e4 de ../solutions-tests num diretório temporário.
set -uo pipefail
R=$(cd "$(dirname "$0")/../.." && pwd); T="$R/autonomia-d4/testes"
if [ -z "${D8_LAB:-}" ]; then
  ST="$R/../solutions-tests"
  if git -C "$ST" cat-file -e a97f7e4^{commit} 2>/dev/null; then
    X=$(mktemp -d); git -C "$ST" archive a97f7e4 laboratorio-maestro | tar -x -C "$X"; export D8_LAB="$X/laboratorio-maestro"
  fi
fi
node --test --test-reporter=spec "$T/d8.test.mjs"
