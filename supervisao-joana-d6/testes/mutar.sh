#!/bin/bash
python3 -I "$AQS/mutar.py" "$SUP" "$X" > "$X/lista_sa" || exit 1; chmod -R a+rX "$X"
um() { IFS='|' read -r i k n t <<< "$1"; t=${t//¦/|}; export MOLDE_S=s_v30
  if [ $k = sql ]; then MOLDE_S=s_m$i; $PSQL -q -c "drop database if exists s_m$i with (force)" -c "create database s_m$i template b_v30" 2>/dev/null; $PSQL -d s_m$i -q -v ON_ERROR_STOP=1 -f "$X/sm$i.sql" > "$X/sm$i.err" 2>&1 || { echo "? $n: não instala: $(grep ERROR "$X/sm$i.err" | head -1)"; return; }
  else d=$(mktemp -d "$X/sfXXXX"); cp "${FUNCAO#file://}"/* "$d/"; cp "$X/sm$i.mjs" "$d/supervisao.mjs"; ln -s "$(dirname "$(realpath "${FUNCAO#file://}")")/fonte" "$(dirname "$d")/fonte" 2>/dev/null; chmod -R a+rX "$d"; export FUNCAO="file://$d/" FUNCAO_RN="file://$d/"; fi
  node --test --experimental-strip-types --no-warnings --test-name-pattern="$t" "$AQS/supervisao.test.mjs" > "$X/sm$i.out" 2>&1 && echo "✖ $n: NÃO PEGO por $t" || { grep -qE "TestContext.*supervisao\.test\.mjs:[0-9]" "$X/sm$i.out" && echo "✔ $n: pego por ${t#^}" || echo "? $n: falhou por outro motivo: $(grep -m1 -E 'Error' "$X/sm$i.out" | cut -c1-200)"; }
  [ $k = sql ] && $PSQL -q -c "drop database if exists s_m$i with (force)"; }; export -f um
xargs -P "${JOBS:-5}" -d '\n' -I{} bash -c 'um "$1"' _ {} < <(grep -E "${SO:-.}" "$X/lista_sa") | sort -k2 | tee "$X/r_sa"; echo "defeitos: $(grep -c '^✔' "$X/r_sa") pegos, $(grep -cE '^(✖|\?)' "$X/r_sa") não pegos"; ! grep -qE '^(✖|\?)' "$X/r_sa"
