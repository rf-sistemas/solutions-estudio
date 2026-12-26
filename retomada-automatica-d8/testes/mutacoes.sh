# defeitos plantados: cada linha troca um trecho do SQL e aponta o caso que tem de reprovar. Incluído por rodar.sh com SO=mutacoes
MF=$A/testes/mutacoes.json; NM=$(node -p "require('./$MF').length"); FEITOS=$TMP/feitos; : > "$FEITOS"
mut() { local i=$1 cs arq D8_SESSAO=; cs=$(node -e 'const fs=require("fs"),m=require("./"+process.argv[1])[process.argv[2]],s=fs.readFileSync(process.argv[3],"utf8");if(s.split(m.de).length!==2){console.log("ANCORA");process.exit()}let n=s.replace(m.de,()=>m.para);for(const[x,y]of m.mais??[]){if(n.split(x).length!==2){console.log("ANCORA");process.exit()}n=n.replace(x,()=>y)}fs.writeFileSync(process.argv[4],n);console.log(m.caso+"|"+m.nome)' "$MF" "$i" "$SQL" "$TMP/m$i.sql")
  if [ "$cs" = ANCORA ]; then echo "✖ defeito $((i+1)): trecho não encontrado" >> "$FEITOS"; return; fi
  chmod a+r "$TMP/m$i.sql"; $PSQL -q -c "create database d8m$i template d8janelas"; if ! ap "d8m$i" "$TMP/m$i.sql" > "$TMP/ma$i" 2>&1; then echo "✖ defeito $((i+1)): o SQL alterado não instala" >> "$FEITOS"; return; fi
  case "${cs%%|*}" in RT-*) arq=$TMP/t/retomada.test.mjs;; D5-*) arq=$TMP/t/aceite.test.mjs;; CP-*|FI-*) arq=$TMP/t/capacidade.test.mjs; ap "d8m$i" $A/testes/centrais-hml.sql; export D8_SESSAO=1;; *) arq=$TMP/t/continuidade.test.mjs;; esac
  MOLDE=d8m$i node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="${cs%%|*}" "$arq" > "$TMP/mr$i" 2>&1
  if grep -q "^✖ ${cs%%|*}" "$TMP/mr$i" && grep -qE 'AssertionError' "$TMP/mr$i"; then echo "✔ defeito $((i+1)) pego por ${cs%%|*}: ${cs#*|}" >> "$FEITOS"; else echo "✖ defeito $((i+1)) NÃO pego por ${cs%%|*}: ${cs#*|}" >> "$FEITOS"; fi
  $PSQL -q -c "drop database d8m$i with (force)"; }
for ((i = ${PRIMEIRO:-0}; i < NM; i++)); do mut $i & while [ "$(jobs -rp | wc -l)" -ge 5 ]; do sleep 0.2; done; done
while [ "$(wc -l < "$FEITOS")" -lt $((NM - ${PRIMEIRO:-0})) ]; do sleep 0.3; done; sleep 0.5; sort -t' ' -k3n "$FEITOS"; grep -q '^✖' "$FEITOS" && F=1; echo "defeitos: $(grep -c '^✔' "$FEITOS") pegos de $NM"
