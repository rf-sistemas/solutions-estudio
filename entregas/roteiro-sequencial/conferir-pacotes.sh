#!/bin/bash
# Confere (só leitura) que cada arquivo do roteiro está no commit indicado e com o SHA-256 indicado. Hash diferente = PARAR.
# Uso: ESTUDIO=<clone do solutions-estudio> TESTS=<clone do solutions-tests> bash conferir-pacotes.sh
set -uo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); ok=0; falha=0
declare -A DIR=([estudio]="${ESTUDIO:-.}" [tests]="${TESTS:-../solutions-tests}")
while IFS=$'\t' read -r repo commit arq esperado; do
  [[ "$repo" =~ ^# || -z "$repo" ]] && continue
  d=${DIR[$repo]}; git -C "$d" cat-file -e "$commit" 2>/dev/null || git -C "$d" fetch -q origin "$commit" 2>/dev/null
  veio=$(git -C "$d" show "$commit:$arq" 2>/dev/null | sha256sum | cut -c1-64)
  if [ "$veio" = "$esperado" ]; then echo "ok    $repo@$commit:$arq"; ok=$((ok+1)); else echo "FALHA $repo@$commit:$arq (veio ${veio:0:12}…)"; falha=$((falha+1)); fi
done < "$AQUI/pacotes.tsv"
echo "== pacotes: $ok ok, $falha falha(s)"; [ $falha = 0 ]
