#!/bin/bash
S0=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)   # uso: bash sonda-custodia-e-interrupcao.sh <checkout da versão auditada>
cd "$1"; source coordenacao-d4/testes/base.sh >/dev/null; set +e
cp $S0/sonda2.mjs coordenacao-d4/testes/zz-sonda.mjs; node --experimental-strip-types --no-warnings coordenacao-d4/testes/zz-sonda.mjs; rm -f coordenacao-d4/testes/zz-sonda.mjs
