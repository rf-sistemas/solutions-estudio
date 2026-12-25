#!/bin/bash
# D4 · I-2: monta, numa pasta nova e só a partir do git, a pts-hml com a nova rota de aprovação e publicação. PROPOSTA DE LABORATÓRIO: não implanta nada.
# Uso: bash montar.sh <clone do solutions-estudio> <clone do solutions-tests> <pasta destino, que não pode existir>
#   volta    = os 10 arquivos da v2.14-d3 que está no ar (D7 bf70796), intactos
#   rota     = volta + a rota de decisão do pacote 8712f73 + a ligação desta pasta        (pts-hml v2.14-d3-m1)
#   completa = o mesmo, sobre a v2.14-d3.1 do D1 (01a09cb, com a rota do painel)           (pts-hml v2.14-d3.1-m1)
#   pecas    = o que foi lido do git para montar
# O index.ts da v2.14-d3 só existe no solutions-tests, que é privado. Este repositório é público: não gravar o resultado aqui.
set -euo pipefail
EST=$(cd "$1" && pwd) TES=$(cd "$2" && pwd) DEST=$3; [ ! -e "$DEST" ] || { echo "PARAR: a pasta destino já existe"; exit 2; }
AQUI=$(cd "$(dirname "$0")" && pwd) F=supabase/functions/pts-hml P=$DEST/pecas
PACOTE=8712f73:decisao-segura-d4/edge FONTE=bf70796:homologacao/od016/fonte-central-v2.14-d3-20261225 D1=01a09cb:homologacao/od016/rota-painel-v2.14-d3-20261225/d1/funcao
mkdir -p "$P"; DEST=$(cd "$DEST" && pwd); P=$DEST/pecas
tira() { mkdir -p "$2"; git -C "$TES" archive "$1" | tar -x -C "$2"; }
tira "$FONTE/funcao" "$DEST/volta"; git -C "$TES" show "$FONTE/SHA256SUMS" > "$P/fonte.sha256"; (cd "$DEST/volta" && sha256sum -c --quiet "$P/fonte.sha256") || { echo "PARAR: a fonte da v2.14-d3 não confere"; exit 3; }
[ "$(find "$DEST/volta" -type f | wc -l)" = 10 ] || { echo "PARAR: a fonte não tem 10 arquivos"; exit 3; }
tira "$D1" "$DEST/completa"; mv "$DEST/completa/SHA256SUMS" "$P/d1.sha256"; (cd "$DEST/completa" && sha256sum -c --quiet "$P/d1.sha256") || { echo "PARAR: a entrega do D1 não confere"; exit 3; }
cp -r "$DEST/volta" "$DEST/rota"
for a in pts-hml-rota.patch decisao-maestro.ts decisao-tecnica.ts; do git -C "$EST" show "$PACOTE/$a" > "$P/$a"; done
for v in "rota v2.14-d3" "completa v2.14-d3.1"; do set -- $v
  cp "$P/decisao-maestro.ts" "$P/decisao-tecnica.ts" "$AQUI/edge/maestro-pronto.ts" "$DEST/$1/$F/"
  python3 -I "$AQUI/encaixar.py" "$DEST/$1/$F/index.ts" "$P/pts-hml-rota.patch" "$AQUI/edge/ligacao.patch"
  [ "$(grep -c "^const VERSAO = \"pts-hml $2\";" "$DEST/$1/$F/index.ts")" = 1 ] || { echo "PARAR: linha da versão não achada"; exit 5; }
  sed -i "s/^const VERSAO = \"pts-hml $2\";/const VERSAO = \"pts-hml $2-m1\";/" "$DEST/$1/$F/index.ts"
done
(cd "$DEST" && find volta rota completa -type f | sort | xargs sha256sum) > "$P/montadas.sha256"; mv "$P/montadas.sha256" "$DEST/SHA256SUMS"
echo "montadas em $DEST: volta (10 arquivos), rota (13), completa (14)"
