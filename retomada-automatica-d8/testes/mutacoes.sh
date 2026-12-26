# defeitos plantados: cada linha troca um trecho do SQL e aponta o caso que tem de reprovar. Incluído por rodar.sh com SO=mutacoes
MF=$A/testes/mutacoes.json; NM=$(node -p "require('./$MF').length"); FEITOS=$TMP/feitos; : > "$FEITOS"
mut() { local i=$1 cs; cs=$(node -e 'const fs=require("fs"),m=require("./"+process.argv[1])[process.argv[2]],s=fs.readFileSync(process.argv[3],"utf8");if(s.split(m.de).length!==2){console.log("ANCORA");process.exit()}let n=s.replace(m.de,()=>m.para);for(const[x,y]of m.mais??[]){if(n.split(x).length!==2){console.log("ANCORA");process.exit()}n=n.replace(x,()=>y)}fs.writeFileSync(process.argv[4],n);console.log(m.caso+"|"+m.nome)' "$MF" "$i" "$SQL" "$TMP/m$i.sql")
  if [ "$cs" = ANCORA ]; then echo "✖ defeito $((i+1)): trecho não encontrado" >> "$FEITOS"; return; fi
  chmod a+r "$TMP/m$i.sql"; $PSQL -q -c "create database d8m$i template d8antes"; if ! ap "d8m$i" "$TMP/m$i.sql" > "$TMP/ma$i" 2>&1; then echo "✖ defeito $((i+1)): o SQL alterado não instala" >> "$FEITOS"; return; fi
  sed "s/template d8base/template d8m$i/" $A/testes/lab.mjs > "$A/testes/.lab$i.mjs"; sed "s#./lab.mjs#./.lab$i.mjs#" $A/testes/retomada.test.mjs > "$A/testes/.m$i.test.mjs"
  node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="${cs%%|*}" "$A/testes/.m$i.test.mjs" > "$TMP/mr$i" 2>&1
  if grep -q "^✖ ${cs%%|*}" "$TMP/mr$i" && grep -qE 'AssertionError' "$TMP/mr$i"; then echo "✔ defeito $((i+1)) pego por ${cs%%|*}: ${cs#*|}" >> "$FEITOS"; else echo "✖ defeito $((i+1)) NÃO pego por ${cs%%|*}: ${cs#*|}" >> "$FEITOS"; fi
  rm -f "$A/testes/.lab$i.mjs" "$A/testes/.m$i.test.mjs"; $PSQL -q -c "drop database d8m$i with (force)"; }
for ((i = 0; i < NM; i++)); do mut $i & while [ "$(jobs -rp | wc -l)" -ge 5 ]; do sleep 0.2; done; done
while [ "$(wc -l < "$FEITOS")" -lt "$NM" ]; do sleep 0.3; done; sleep 0.5; sort -t' ' -k3n "$FEITOS"; grep -q '^✖' "$FEITOS" && F=1; echo "defeitos: $(grep -c '^✔' "$FEITOS") pegos de $NM"
