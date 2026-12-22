#!/bin/bash
# D8 · roda a suíte CONTRATO-ALVO/1 do D3 (solutions-tests @9b43b2c, homologacao/od016/ciclo-autonomo-20261222/) contra o alvo do D8
# com a Central do D4 @825bd24 (decisao-d4/alvo-d3.mjs). A suíte NÃO é copiada nem alterada: é lida de um checkout do D3.
# Uso (da raiz do repositório): bash estudio-integrado/sol20-botao-01/bin/suite-d3.sh <checkout do solutions-tests em 9b43b2c> [pasta de saída]
# Roda as 37 regras em 4 grupos paralelos (Postgres próprio em cada grupo) e junta tudo em <saida>/suite-d3.txt.
# Depois roda o especifico d8-conferencia.mjs do D3 (as 8 leituras forjadas V-1..V-8) contra esta camada → <saida>/d8-conferencia.txt.
set -uo pipefail
RAIZ=$(cd "$(dirname "$0")/../../.." && pwd); D3=${1:?checkout do solutions-tests}; SAIDA=${2:-$(mktemp -d)}; mkdir -p "$SAIDA"
S="$D3/homologacao/od016/ciclo-autonomo-20261222"; A=estudio-integrado/sol20-botao-01/decisao-d4/alvo-d3.mjs
[ -f "$S/suite/regras.mjs" ] || { echo "suíte do D3 não encontrada em $S"; exit 3; }
echo "suíte D3: $(git -C "$D3" rev-parse HEAD 2>/dev/null || echo '?')" > "$SAIDA/suite-d3.txt"
cd "$RAIZ"
G=$(node -e 'import(process.argv[1]).then(({REGRAS:r})=>{const g=[[],[],[],[]];r.forEach((x,i)=>g[i%4].push(x.id));console.log(g.map((x)=>x.join(",")).join(" "))})' "$S/suite/regras.mjs")
i=0; for g in $G; do (PORTA=$((55700+i)) timeout 1700 bash estudio-integrado/sol20-botao-01/bin/central-d4.sh node --no-warnings "$S/suite/rodar.mjs" "$A" --so "$g" > "$SAIDA/.grupo-$i.txt" 2>&1; echo "rc=$?" >> "$SAIDA/.grupo-$i.txt") & i=$((i+1)); done; wait
for f in "$SAIDA"/.grupo-*.txt; do cat "$f"; echo; done >> "$SAIDA/suite-d3.txt"; rm -f "$SAIDA"/.grupo-*.txt
grep -hE "^(OK|FALHA|SEM_PROVA|ERRO) " "$SAIDA/suite-d3.txt" | awk '{print $1}' | sort | uniq -c | sed 's/^/total /' | tee -a "$SAIDA/suite-d3.txt"
D8="$RAIZ" node --no-warnings "$S/especificos/d8-conferencia.mjs" > "$SAIDA/d8-conferencia.txt" 2>&1; echo "rc=$?" >> "$SAIDA/d8-conferencia.txt"
echo "saída em $SAIDA"
