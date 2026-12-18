#!/bin/bash
# P-9 (parecer D3): contraprova VERSIONADA do núcleo. Cada mutação de mutacoes.json desliga UMA regra de
# supabase/functions/pts-hml/piloto-sol.mjs; piloto-sol.test.mjs tem de falhar. O arquivo original é restaurado ao fim (trap).
# Uso (raiz do repositório): bash entregas/k4k2a3-f2/mutacoes-nucleo.sh
set -uo pipefail
R=$(cd "$(dirname "$0")/../.." && pwd); D="$R/entregas/k4k2a3-f2"; F="$R/supabase/functions/pts-hml/piloto-sol.mjs"
cp "$F" "$F.orig"; trap 'mv -f "$F.orig" "$F"' EXIT
node --test "$D/piloto-sol.test.mjs" >/dev/null 2>&1 || { echo "a suíte já falha sem mutação — nada a medir"; exit 2; }
n=0; pegas=0
while IFS=$'\t' read -r nome de para; do
  n=$((n+1)); python3 - "$F.orig" "$F" "$de" "$para" <<'P' || { echo "NÃO APLICA $nome"; continue; }
import sys; s, o, a, b = sys.argv[1:]; t = open(s).read()
if t.count(a) != 1: sys.exit(1)
open(o, "w").write(t.replace(a, b))
P
  if node --test "$D/piloto-sol.test.mjs" >/dev/null 2>&1; then echo "NÃO PEGA $nome"; else echo "PEGA $nome"; pegas=$((pegas+1)); fi
  cp "$F.orig" "$F"
done < <(python3 -c 'import json,sys; [print("\t".join(m)) for m in json.load(open(sys.argv[1]))]' "$D/mutacoes.json")
echo "== mutações do núcleo: $pegas/$n pegas"; [ "$pegas" = "$n" ]
