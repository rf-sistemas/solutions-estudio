#!/usr/bin/env bash
# Monta a prévia privada (artifact) do acompanhamento: raiz = moldura do Estúdio, painel/ = o quadro com o instantâneo REAL.
# Uso: bash montar-previa.sh <pasta-dos-dados-lidos> <pasta-de-saida>   (dados: ver gerar-instantaneo.mjs). Não grava no repositório.
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); DADOS=${1:?pasta dos dados}; SAIDA=${2:?pasta de saída}
rm -rf "$SAIDA"; mkdir -p "$SAIDA/painel/teste" "$SAIDA/painel/sessoes"
cp "$AQUI/index.html" "$AQUI/acompanhamento-core.js" "$SAIDA/painel/"
cp "$AQUI/sessoes/sessoes-manuais.js" "$SAIDA/painel/sessoes/"
cp "$AQUI/teste/exemplo-ficticio.js" "$SAIDA/painel/teste/"
mkdir -p "$SAIDA/painel/por-demanda/teste"
cp "$AQUI/por-demanda/index.html" "$AQUI/por-demanda/demandas-acompanhamento.js" "$SAIDA/painel/por-demanda/"
cp "$AQUI/por-demanda/teste/exemplo-demandas.js" "$SAIDA/painel/por-demanda/teste/"
node "$AQUI/gerar-instantaneo.mjs" "$DADOS" "$SAIDA/painel/instantaneo-real.js"
sed 's|src="index.html?modo=previa&amp;fonte=instantaneo"|src="painel/index.html?modo=previa\&amp;fonte=instantaneo"|' "$AQUI/previa-estudio.html" > "$SAIDA/index.html"
grep -q 'painel/index.html' "$SAIDA/index.html"
( cd "$SAIDA" && find . -type f | sort | xargs sha256sum ) > "$SAIDA/SHA256SUMS"
echo "prévia em $SAIDA"
