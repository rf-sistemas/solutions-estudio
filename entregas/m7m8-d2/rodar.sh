#!/bin/bash
# Reprodução da entrega M7/M8 + runner IAP + roteiro. Uso (da raiz do repositório): bash entregas/m7m8-d2/rodar.sh
set -uo pipefail; D=entregas/m7m8-d2; ok=0; tot=0
e() { local n=$1; shift; tot=$((tot+1)); local o; o=$("$@" 2>&1); if [ $? = 0 ]; then ok=$((ok+1)); echo "ok    $n — $(echo "$o" | grep -E '^# (pass|fail)|==' | tr '\n' ' ')"; else echo "FALHA $n"; echo "$o" | tail -15; fi; }
e "1 MAESTRO/1 inteiro (inclui MD-1..MD-8)" node --test protocolo/maestro/teste/*.test.mjs
e "2 mutações P7 (papeis.mjs)" bash $D/mutacoes.sh protocolo/maestro/papeis.mjs $D/mutacoes-p7.json node --test protocolo/maestro/teste/m7m8-d2.test.mjs
e "3 runner IAP" node --test $D/runner-iap/runner-iap.test.mjs
e "4 mutações do script do runner" bash $D/mutacoes.sh $D/runner-iap/entrega.mjs $D/mutacoes-runner.json node --test $D/runner-iap/runner-iap.test.mjs
e "5 mutações do workflow do runner" bash $D/mutacoes.sh $D/runner-iap/entrega-testes.yml $D/mutacoes-workflow.json node --test $D/runner-iap/runner-iap.test.mjs
e "5b mutações do teto mensal (RN-C)" bash $D/mutacoes.sh $D/runner-iap/teto.mjs $D/mutacoes-teto.json node --test $D/runner-iap/runner-iap.test.mjs
e "5c mutações da conferência RN-1/RN-2 do D3" bash $D/mutacoes.sh $D/runner-iap/conferir-execucao.mjs $D/mutacoes-conferir.json node --test $D/runner-iap/runner-iap.test.mjs
e "6 roteiro: pacotes conferidos por hash" bash entregas/roteiro-sequencial/conferir-pacotes.sh
echo "== RODAR M7M8: $ok/$tot etapas"; [ $ok = $tot ]
