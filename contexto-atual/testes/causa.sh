#!/bin/bash
# bash contexto-atual/testes/causa.sh   Respostas reais da função SEM e COM o encaixe
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; N="node --experimental-strip-types --no-warnings $CT/causa.mjs"
FUNCAO="file://$FN_ANTES/" FUNCAO_RN="file://$FN_ANTES/" $N > "$LD/c1" 2>&1 & $N > "$LD/c2" 2>&1 & wait; echo "######## SEM O ENCAIXE"; cat "$LD/c1"; echo; echo "######## COM O ENCAIXE"; cat "$LD/c2"
