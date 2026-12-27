#!/bin/bash
# Defeitos plantados (mutacoes-lista.txt): cada um tem de ser pego pelo teste indicado. Uma bancada só; cada defeito de SQL ganha um banco próprio. SO="3 7" roda só alguns
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"
um() {
  n=$1; m="$X/d2_mut$n"; r=$(node "$MT/mutar.mjs" "$MT/mutacoes-lista.txt" "$n" "$MP" "$m" 2>&1) || { echo "✖ $n não aplicou: $r"; return; }
  f=${r#* }
  if [ "${r%% *}" = js ]; then
    if TOOLMT="$m.mjs" node --test --test-name-pattern="$f" "$MT/ferramenta.test.mjs" > "$X/o$n" 2>&1; then echo "✖ $n ESCAPOU de $f"; else echo "✔ $n pego por $f"; fi; return; fi
  $PSQL -q -c "create database mut$n template d2_antes" 2> "$X/e$n" || { sleep 2; $PSQL -q -c "create database mut$n template d2_antes"; }
  $PSQL -d "mut$n" -q -v ON_ERROR_STOP=1 -f "$m.sql" > /dev/null 2> "$X/e$n" || { echo "✖ $n não instala: $(head -1 "$X/e$n")"; return; }
  lado v24; export MOLDE="mut$n" SQLX="mut$n"
  if node --test --test-timeout=200000 --experimental-strip-types --no-warnings --test-name-pattern="$f" "$MT/material.test.mjs" > "$X/o$n" 2>&1; then echo "✖ $n ESCAPOU de $f"
  elif grep -qE "AssertionError|TypeError" "$X/o$n"; then echo "✔ $n pego por $f"; else echo "✖ $n falhou por outro motivo"; tail -15 "$X/o$n"; fi
}
export -f um; export PSQL
T=$(grep -c . "$MT/mutacoes-lista.txt")
printf '%s\n' ${SO:-$(seq 1 "$T")} | xargs -P "${JOBS:-4}" -I{} bash -c 'um {}' | sort -k2n | tee "$X/fim"
echo "$(grep -c '^✔' "$X/fim") de $(grep -c '^[✔✖]' "$X/fim") defeitos pegos"; ! grep -q '^✖' "$X/fim"
