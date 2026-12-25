#!/bin/bash
# bash preflight-guardas/extrair.sh <pasta nova>   Tira do git, por SHA, as peças aprovadas e confere cada sha256 com fontes.tsv. Qualquer diferença: para. Não toca em banco.
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); D=${1:?informe a pasta de destino}; REPO=$(git -C "$AQUI" rev-parse --show-toplevel); [ ! -e "$D" ] || [ -z "$(ls -A "$D")" ] || { echo "PARAR: $D não está vazia"; exit 1; }
n=0; while IFS=$'\t' read -r arq sha cam h _; do case $arq in \#*|'') continue;; esac
  git -C "$REPO" cat-file -e "$sha^{commit}" 2>/dev/null || git -C "$REPO" fetch -q origin "$sha"
  mkdir -p "$D/$(dirname "$arq")"; git -C "$REPO" show "$sha:$cam" > "$D/$arq"
  [ "$(sha256sum < "$D/$arq" | cut -c1-64)" = "$h" ] || { echo "PARAR: $arq não confere com o manifesto"; exit 1; }; n=$((n+1)); done < "$AQUI/fontes.tsv"
echo "$n peças extraídas e conferidas em $D"
