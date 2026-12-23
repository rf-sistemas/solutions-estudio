#!/bin/bash
# Encaixe da versão corrigida do D1: bash testes/aviso-hoje/trocar-versao.sh <commit do D1>
# Confere os hashes do SHA256SUMS dele, troca só aviso-imediato.js e CONTRATO.md e atualiza origem.json. Não faz commit. Depois: rodar.sh e rodar.sh d1.
set -euo pipefail
cd "$(dirname "$0")/../.."; C=$(git rev-parse --verify "${1:?informe o commit do D1}^{commit}"); T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
git archive "$C" aviso-imediato | tar -x -C "$T"; (cd "$T/aviso-imediato" && sha256sum --quiet -c SHA256SUMS) || { echo "SHA256SUMS do D1 não confere: nada foi trocado"; exit 1; }
cp "$T/aviso-imediato/aviso-imediato.js" "$T/aviso-imediato/CONTRATO.md" aviso-imediato/
h() { sha256sum "aviso-imediato/$1" | cut -d' ' -f1; }; ramo=$(git branch -r --contains "$C" --format='%(refname:lstrip=3)' | head -1)
echo "{ \"commit\": \"$C\", \"ramo\": \"$ramo\", \"aviso-imediato.js\": \"$(h aviso-imediato.js)\", \"CONTRATO.md\": \"$(h CONTRATO.md)\" }" > testes/aviso-hoje/origem.json
sed -i -E "s/(PIL-03 \(D1 )[0-9a-f]+(, cópia exata\))/\1${C:0:7}\2/" index.html
git --no-pager diff --stat; echo "Trocado para ${C:0:7}. O SQL continua no ramo do D1. Se o encaixe dele (encaixe/index-html.patch) mudou, compare:"; git --no-pager diff --stat e1fe74ca "$C" -- aviso-imediato/encaixe aviso-imediato/sql
