#!/bin/bash
# D7 · a pts-hml que este roteiro implanta, montada do git em pasta nova. PROPOSTA DE LABORATÓRIO: não implanta nada.
# Uso: bash montar.sh <clone do solutions-estudio> <clone do solutions-tests> <pasta destino, que não pode existir>
#   volta    = a v2.14-d3 que está no ar, 10 arquivos (D7 bf70796). É para ela que se volta
#   completa = volta + rota do painel (D1 01a09cb) + rota do Maestro (D4 8c5430d), 14 arquivos: a que se implanta, "pts-hml v2.14-d3.1-m1"
#   execucao = completa + a execução de D4 a D8 (D7 00b87bf, aplicar.py edge): só na operação contínua, depois deste roteiro
# Quem monta volta e completa é o montar.sh do D4, sem mudança; os hashes são os que ele publicou.
set -euo pipefail
EST=$(cd "$1" && pwd) TES=$(cd "$2" && pwd) DEST=$3 D4=8c5430d D7=00b87bf; [ ! -e "$DEST" ] || { echo "PARAR: a pasta destino já existe"; exit 2; }
P=$(mktemp -d); git -C "$EST" archive $D4 rota-aprovacao-d4 | tar -x -C "$P"; git -C "$EST" archive $D7 adaptadores-d4-d8/propostas adaptadores-d4-d8/edge | tar -x -C "$P"
bash "$P/rota-aprovacao-d4/montar.sh" "$EST" "$TES" "$DEST"
diff "$DEST/SHA256SUMS" "$P/rota-aprovacao-d4/HASHES-MONTADAS.txt" >/dev/null || { echo "PARAR: a montagem não tem os hashes publicados pelo D4"; exit 3; }
cp -r "$DEST/completa" "$DEST/execucao"; python3 "$P/adaptadores-d4-d8/propostas/aplicar.py" "$DEST/execucao" edge >/dev/null; rm -r "${P:?}"
echo "montadas: volta, completa e execucao em $DEST"
