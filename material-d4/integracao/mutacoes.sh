#!/bin/bash
# Defeitos plantados na junção com a base pós-D2 (mutacoes-lista.txt). Os 36 do D4 são dos testes dele. Cada defeito tem de ser pego pelo teste indicado, por asserção.
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; mkdir "$LD/u"
um() { d=$LD/u/x$1; cp -r "$X" "$d"
  f=$(node -e 'const fs=require("fs"),[,l,n,d]=process.argv,[arq,a,b,f]=fs.readFileSync(l,"utf8").trim().split("\n")[n-1].split("¦"),p=d+(arq==="conferir.sql"?"/d2_material_conferir.sql":"/d2_material.sql"),s=fs.readFileSync(p,"utf8");if(s.split(a).length!==2)process.exit(1);fs.writeFileSync(p,s.replace(a,()=>b));console.log(f)' "$IQ/mutacoes-lista.txt" "$1" "$d") || { echo "✖ $1 não aplicou"; return; }; chmod -R a+rX "$d"
  $PSQL -q -c "create database mi$1 template lab" && $PSQL -d "mi$1" -q -v ON_ERROR_STOP=1 -f "$d/d2_material.sql" > /dev/null 2> "$d/e" || { echo "✖ $1 não instala: $(head -1 "$d/e")"; return; }
  if X=$d MOLDE=mi$1 node --test --test-timeout=120000 --experimental-strip-types --no-warnings --test-name-pattern="$f" "$IQ/integracao.test.mjs" > "$d/o" 2>&1; then echo "✖ $1 ESCAPOU de $f"; elif grep -q AssertionError "$d/o"; then echo "✔ $1 pego por $f"; else echo "✖ $1 falhou por outro motivo: $(grep -m1 rror "$d/o")"; fi; }
export -f um; export PSQL; T=$(grep -c . "$IQ/mutacoes-lista.txt"); printf '%s\n' ${SO:-$(seq 1 "$T")} | xargs -P "${JOBS:-4}" -I{} bash -c 'um {}' | sort -k2n | tee "$LD/fim"
echo "$(grep -c '^✔' "$LD/fim") de $(grep -c . "$LD/fim") defeitos pegos"; ! grep -q '^✖' "$LD/fim"
