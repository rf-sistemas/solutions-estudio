#!/bin/bash
# bash integridade-missao-d2/testes/mutacoes.sh   cada defeito plantado tem de ser instalado e fazer falhar o teste indicado. FILTRO='pergunta' roda os que casam no nome
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; mkdir "$LD/mut"
node -e 'import(process.argv[1]).then(({default:l})=>{const fs=require("fs"),[,,ip,ld,fil]=process.argv;const S={sql:fs.readFileSync(ip+"/sql/instalar.sql","utf8"),js:fs.readFileSync(ip+"/funcao/parada.mjs","utf8")};l.forEach(([nome,t,a,b,alvo],k)=>{if(fil&&!nome.includes(fil))return;if(S[t].split(a).length!==2){console.error("FALHA: o trecho não casa uma vez: "+nome);process.exit(1)}const d=ld+"/mut/"+String(k+1).padStart(2,"0");fs.mkdirSync(d);fs.writeFileSync(d+"/"+(t==="sql"?"instalar.sql":"parada.mjs"),S[t].replace(a,()=>b));fs.writeFileSync(d+"/nome",nome);fs.writeFileSync(d+"/alvo",alvo)})})' "$IT/mutacoes-lista.mjs" "$IP" "$LD" "${FILTRO:-}" || exit 1
chmod -R a+rX "$LD"
um() { d=$1; k=$(basename "$d"); export MOLDE_IM=im; if [ -f "$d/instalar.sql" ]; then $PSQL -q -c "create database mut_$k template mut_base$((10#$k % 4))" 2> "$d/erro" && $PSQL -d "mut_$k" -q -v ON_ERROR_STOP=1 -f "$d/instalar.sql" > /dev/null 2>> "$d/erro" || { echo "✖ $k $(cat "$d/nome"): não instalou: $(grep -m1 ERROR "$d/erro")"; return; }
    export MOLDE_IM=mut_$k; mkdir "$d/ld"; cp -r "$LD/im" "$d/ld/im"; cp "$d/instalar.sql" "$d/ld/im/"; chmod -R a+rX "$d"; export LD=$d/ld
  else cp -r "${FUNCAO#file://}" "$d/fn"; cp "$d/parada.mjs" "$d/fn/"; export FUNCAO="file://$d/fn/" FUNCAO_RN="file://$d/fn/"; fi
  node --test --test-timeout=120000 --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="^$(cat "$d/alvo") " "$IT/missao.test.mjs" > "$d/s" 2>&1
  grep -q '^✖ IM' "$d/s" && echo "✔ $k $(cat "$d/nome") → $(cat "$d/alvo") falhou" || echo "✖ $k $(cat "$d/nome"): PASSOU em $(cat "$d/alvo")"; }; export -f um; export PSQL IT
for n in 0 1 2 3; do $PSQL -q -c "create database mut_base$n template im_antes"; done
ls -d "$LD"/mut/* | xargs -P "${JOBS:-4}" -I{} bash -c 'um "$1"' _ {} | sort -k2 | tee "$LD/muts"; t=$(ls "$LD/mut" | wc -l); echo "pegos: $(grep -c '^✔' "$LD/muts") de $t"; [ "$(grep -c '^✔' "$LD/muts")" = "$t" ]
