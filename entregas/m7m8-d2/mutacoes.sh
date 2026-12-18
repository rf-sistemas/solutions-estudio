#!/bin/bash
# P-9 (parecer D3): contraprova VERSIONADA. Cada mutação da lista desliga UMA regra do arquivo-alvo; o comando de teste tem de falhar.
# O alvo é restaurado ao fim (trap). Uso (raiz do repositório):
#   bash entregas/k4k2a3-f2/mutacoes.sh <alvo> <lista.json> <comando de teste...>
#   bash entregas/k4k2a3-f2/rodar-tudo.sh   (chama este para o núcleo, a rota F2 e o Motor)
set -uo pipefail
F=$1; L=$2; shift 2
cp "$F" "$F.orig"; trap 'mv -f "$F.orig" "$F"' EXIT
"$@" >/dev/null 2>&1 || { echo "a suíte já falha sem mutação — nada a medir"; exit 2; }
n=0; pegas=0
while IFS=$'\t' read -r nome de para; do
  n=$((n+1))
  if ! python3 - "$F.orig" "$F" "$de" "$para" <<'P'
import sys; s, o, a, b = sys.argv[1:]; t = open(s).read()
if t.count(a) != 1: sys.exit(1)
open(o, "w").write(t.replace(a, b))
P
  then echo "NÃO APLICA $nome"; continue; fi
  if "$@" >/dev/null 2>&1; then echo "NÃO PEGA $nome"; else echo "PEGA $nome"; pegas=$((pegas+1)); fi
  cp "$F.orig" "$F"
done < <(python3 -c 'import json,sys; [print("\t".join(m)) for m in json.load(open(sys.argv[1]))]' "$L")
echo "== mutações $(basename "$F"): $pegas/$n pegas"; [ "$pegas" = "$n" ]
