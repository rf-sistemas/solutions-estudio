# D8 · chamado por rodar.sh (SO=mutacoes), com o banco já montado. Quatro defeitos por vez.
mkdir "$TMP/mut"; node $A/testes/mutacoes.mjs "$TMP/mut" "${1:-}" || exit 1; chmod -R a+rX "$TMP/mut"
um_defeito() { local d=$1 b=mut_$(basename $1); $PSQL -q -c "create database $b template d8vigia"; ap $b $A/testes/base.sql $d/a.sql || { echo "✖ $(cat $d/nome): não instalou"; return; }
  D8_BASE=$b D8_SQL=$d/a.sql D8_PASTA=$d D8_NUCLEO_TABLET=$d/n.ts node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="^$(cat $d/caso)" $A/testes/avisos.test.mjs > $d/s 2>&1
  if grep -q "^✖ $(cat $d/caso)" $d/s && grep -qE "AssertionError|Missing expected|ERR_ASSERTION|Error: " $d/s; then echo "✔ pego por $(cat $d/caso): $(cat $d/nome)"; else echo "✖ ESCAPOU de $(cat $d/caso): $(cat $d/nome)"; fi; }
i=0; for d in "$TMP"/mut/m*; do um_defeito $d > $d/r & i=$((i + 1)); [ $((i % 4)) = 0 ] && wait; done; wait
cat "$TMP"/mut/m*/r | sort; echo "defeitos plantados: $(cat "$TMP"/mut/m*/r | grep -c '^✔') de $i pegos"; grep -q '^✖' "$TMP"/mut/m*/r && F=1
