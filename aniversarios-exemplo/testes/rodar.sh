#!/bin/bash
# Testes e defeitos plantados ao mesmo tempo. bash aniversarios-exemplo/testes/rodar.sh       Só Node 22, bash e python3; sem instalar nada.
D=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
bash "$D/mutacoes.sh" > "$T/m" 2>&1 & p=$!
node --test --test-reporter=spec "$D/aniversarios.test.mjs" > "$T/t" 2>&1; a=$?; wait $p; b=$?
sed -E 's/ \([0-9.]+ms\)//; /duration_ms/d' "$T/t"; cat "$T/m"; [ $a = 0 ] && [ $b = 0 ] && echo "RESULTADO: certo" || { echo "RESULTADO: FALHOU"; exit 1; }
