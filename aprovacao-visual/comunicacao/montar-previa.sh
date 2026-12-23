#!/usr/bin/env bash
# Monta a prévia privada. Uso: bash montar-previa.sh <saida> [instantaneo-real.js]   (o instantâneo real tem só horários e protocolos e NÃO entra no repositório)
set -euo pipefail; AQUI=$(cd "$(dirname "$0")" && pwd); S=${1:?pasta de saída}; mkdir -p "$S/painel"
cp "$AQUI/index.html" "$AQUI/comunicacao-core.js" "$S/painel/"; cp "$AQUI/comunicacao-core.js" "$AQUI/comunicacao-no-estudio.js" "$S/"
sed 's|data-comunicacao="index.html"|data-comunicacao="painel/index.html"|' "$AQUI/previa-estudio.html" > "$S/index.html"; grep -q 'painel/index.html' "$S/index.html"
if [ -n "${2:-}" ]; then cp "$2" "$S/instantaneo-real.js"; else sed -i '/instantaneo-real.js/d' "$S/index.html"; fi
echo "prévia em $S"
