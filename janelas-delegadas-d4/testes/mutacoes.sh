#!/bin/bash
export PORTA=${PORTA:-55823}; source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e
node --no-warnings "$JD/mutacoes.mjs"
