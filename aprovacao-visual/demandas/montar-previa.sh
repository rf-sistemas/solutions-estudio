#!/usr/bin/env bash
# Monta a pasta da prévia privada da etapa 8 (só arquivos do D6 + cópia literal do canal do D4). Nada do Estúdio entra.
# Uso: bash aprovacao-visual/demandas/montar-previa.sh <pasta-destino-vazia>
set -euo pipefail
S="$(cd "$(dirname "$0")/.." && pwd)"; D="${1:?pasta de destino}"
[ -z "$(ls -A "$D" 2>/dev/null)" ] || { echo "a pasta de destino precisa estar vazia"; exit 2; }
mkdir -p "$D"/{prototipo,anexos,comparacao,demandas/simulacao,demandas/c2,demandas/d4,teste/amostras}
cp "$S/prototipo/aprovacao-core.js" "$D/prototipo/"; cp "$S/anexos/integridade-anexos.js" "$D/anexos/"
cp "$S/comparacao/comparacao-core.js" "$S/comparacao/telas-ficticias.js" "$D/comparacao/"
cp "$S/demandas/demandas-core.js" "$D/demandas/"; cp "$S/demandas/simulacao/"*.js "$D/demandas/simulacao/"
cp "$S/demandas/c2/servidor-aprovacoes-simulado.js" "$D/demandas/c2/"
cp "$S/demandas/d4/canal-joana-d4.mjs" "$D/demandas/d4/canal-joana-d4.js"   # .js: servido como JavaScript em qualquer hospedagem
cp "$S/teste/amostras/chrome-mediarecorder.webm" "$D/teste/amostras/"
sed -e 's#src="\.\./#src="#g' -e 's#src="demandas-core.js"#src="demandas/demandas-core.js"#' -e 's#src="simulacao/#src="demandas/simulacao/#g' \
    -e 's#src="c2/#src="demandas/c2/#g' -e 's#from "\./d4/canal-joana-d4.mjs"#from "./demandas/d4/canal-joana-d4.js"#' \
    -e 's#AMOSTRA = "\.\./teste/#AMOSTRA = "teste/#' "$S/demandas/index.html" > "$D/index.html"
! grep -rqiE "supabase\.co|eyJhbGci|sb_publishable_" "$D" || { echo "ERRO: endereço ou chave do Supabase na prévia"; exit 3; }
echo "prévia montada em $D ($(find "$D" -type f | wc -l) arquivos)"
