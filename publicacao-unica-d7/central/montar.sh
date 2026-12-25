#!/bin/bash
# D7 · monta em pasta nova, a partir do git e por SHA, as versões da pts-hml usadas neste roteiro. PROPOSTA DE LABORATÓRIO: não implanta nada.
# Uso: bash montar.sh <clone do solutions-estudio> <clone do solutions-tests> <pasta destino, que não pode existir>
#   base   = v2.14-d3: 0011b75 + canal direto do D3 (solutions-tests c14d419, pelo montar-funcao.sh do D1)
#   rota   = base + as 3 linhas da rota do painel do D1 (1e59dea)
#   ambas  = rota + a execução de D4 a D8 (ef74a75, aplicar.py edge)
#   d1     = a v2.13.2 como o D1 entregou em 1e59dea (parte da v2.13; serve de contraprova)
set -euo pipefail
EST=$(cd "$1" && pwd) TES=$(cd "$2" && pwd) DEST=$3; [ ! -e "$DEST" ] || { echo "PARAR: a pasta destino já existe"; exit 2; }
V13=0011b750426117e8fdf6094fd6c98f7a53f64ac9 D1=1e59dea D7=ef74a75 D3=c14d419 P=homologacao/od016/canal-direto-ed25519-20261219/d1 F=supabase/functions/pts-hml
mkdir -p "$DEST/pecas"; DEST=$(cd "$DEST" && pwd); T=$DEST/pecas
git -C "$TES" archive $D3 $P | tar -x -C "$T"; git -C "$EST" archive $D7 adaptadores-d4-d8/propostas adaptadores-d4-d8/edge | tar -x -C "$T"
bash "$T/$P/edge/montar-funcao.sh" "$EST" "$DEST/base" >/dev/null
# as linhas do D1 saem da comparação entre a v2.13 e a entrega dele, sem os endereços fixos dos vizinhos e sem o número da versão
diff -u <(git -C "$EST" show $V13:$F/index.ts) <(git -C "$EST" show $D1:painel-operacional/edge/index.ts | sed "s#https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/$V13/$F/#./#; s/\"pts-hml v2.13.2\"/\"pts-hml v2.13\"/") > "$T/d1.diff" || true
[ "$(grep -c '^+[^+]' "$T/d1.diff")" = 3 ] && ! grep -q '^-[^-]' "$T/d1.diff" || { echo "PARAR: a entrega do D1 não é mais só 3 linhas novas"; exit 3; }
versao() { sed -i "s/const VERSAO = \"pts-hml v2.14-d3\"/const VERSAO = \"$2\"/" "$DEST/$1/$F/index.ts"; grep -q "const VERSAO = \"$2\"" "$DEST/$1/$F/index.ts"; }
# entram por âncora, e não pelo número da linha: na v2.14-d3 ele cai dentro de outro bloco e a rota daria 404
cp -r "$DEST/base" "$DEST/rota"; python3 "$(dirname "$0")/encaixar.py" "$T/d1.diff" "$DEST/rota/$F/index.ts"; git -C "$EST" show $D1:painel-operacional/edge/rota-operacional.ts > "$DEST/rota/$F/rota-operacional.ts"
cp -r "$DEST/rota" "$DEST/ambas"; python3 "$T/adaptadores-d4-d8/propostas/aplicar.py" "$DEST/ambas" edge >/dev/null
versao rota "pts-hml v2.14-d3 + painel (laboratório)"; versao ambas "pts-hml v2.14-d3 + painel + d4-d8 (laboratório)"
mkdir -p "$DEST/d1/$F"; git -C "$EST" show $D1:painel-operacional/edge/index.ts > "$DEST/d1/$F/index.ts"; cp "$DEST/rota/$F/rota-operacional.ts" "$DEST/d1/$F/"
(cd "$DEST" && find base rota ambas -type f ! -name 'SHA256SUMS*' | sort | xargs sha256sum) > "$DEST/SHA256SUMS"; echo "montadas: base, rota, ambas e d1 em $DEST"
