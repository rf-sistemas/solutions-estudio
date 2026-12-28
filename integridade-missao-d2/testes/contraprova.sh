#!/bin/bash
# bash integridade-missao-d2/testes/contraprova.sh   Os testes C1 a C7 contra o pacote REPROVADO (c15324c), nesta mesma bancada: todos têm de falhar, e pelo motivo do achado.
# C1: encaixe reprovado, banco corrigido. C2: encaixe reprovado só com o import consertado (senão o C1 esconde o C2). C3 a C7: SQL reprovado, função corrigida.
AQ=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); R=$(git -C "$AQ" rev-parse --show-toplevel); V=$(mktemp -d); trap 'rm -rf "$V"' EXIT
git -C "$R" archive c15324c5d90db9cbe12eb3c5e6fba7e6f6418ec8 integridade-missao-d2 | tar -x -C "$V" || exit 1; A=$V/integridade-missao-d2; cp -r "$A/funcao" "$V/f2"
node -e 'const fs=require("fs"),f=process.argv[1];let s=fs.readFileSync(f,"utf8");const a="\"./parada.mjs\";   // D2: parada dirigida da missão\x27",n=s.split(a).length;if(n!==2){console.error("o encaixe reprovado não é o esperado");process.exit(1)}fs.writeFileSync(f,s.replace(a,"\"./parada.mjs\";\x27"))' "$V/f2/encaixar.mjs" || exit 1
um() { FNIM=$2 SQLIM=$3 PORTA=$4 JOBS=${5:-1} CRU=1 FILTRO=$6 bash "$AQ/rodar.sh" > "$V/s$1" 2>&1; }
um 1 "$A/funcao" "$R/integridade-missao-d2/sql" 56741 1 '^IM-24_' & um 2 "$V/f2" "$R/integridade-missao-d2/sql" 56742 1 '^IM-25_' & um 3 "$R/integridade-missao-d2/funcao" "$A/sql" 56743 2 '^IM-26_ ^IM-27_ ^IM-28_ ^IM-29_ ^IM-30_' & wait
for k in 1 2 3; do sed '/^total:/,$d' "$V/s$k"; grep -E '^\s+(AssertionError|\[?Error|ReferenceError|TypeError|Error|[+-] )' "$V/s$k" | cut -c1-230 | awk '!v[$0]++' | head -${LINHAS:-14} | sed 's/^/      /'; done | tee "$V/t"; n=$(grep -c '^✖ IM' "$V/t"); echo "falham no pacote reprovado: $n de 7"; [ "$n" = 7 ]
