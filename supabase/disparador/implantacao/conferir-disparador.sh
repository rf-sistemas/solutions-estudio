#!/usr/bin/env bash
# C-6: confere, DEPOIS de implantar o wrapper, que cada módulo que a joana-disparador carrega é o do manifesto. Baixa do GitHub NO SHA do
# import (raw.githubusercontent.com, repositório público) e compara com SHA256SUMS-DISPARADOR. Sem credencial; não chama a função.
# Uso: bash conferir-disparador.sh SHA256SUMS-DISPARADOR <SHA do import>
set -uo pipefail; SUMS=$1; SHA=$2; T=$(mktemp -d); ok=0; total=0
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "PARAR: SHA do import fora do formato (40 hex)"; exit 2; }
while read -r h f; do total=$((total+1)); mkdir -p "$T/$(dirname "$f")"
  if curl -fsS "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/$SHA/$f" -o "$T/$f" && [ "$(sha256sum < "$T/$f" | cut -c1-64)" = "$h" ]; then ok=$((ok+1)); echo "OK  $f"; else echo "DIFERENTE  $f"; fi
done < "$SUMS"; rm -rf "$T"; echo "# $ok/$total iguais ao manifesto"; [ "$ok" = "$total" ]
