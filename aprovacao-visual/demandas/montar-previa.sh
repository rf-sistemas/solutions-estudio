#!/usr/bin/env bash
# Monta a pasta da prévia privada da etapa 8 (só arquivos do D6 + cópia literal do canal do D4). Nada do Estúdio entra.
# Raiz = Estúdio simulado com as duas pontes do patch (marcação + demandas); demandas/index.html = demonstração avulsa.
# Mesma estrutura de pastas do ramo, para as pontes rodarem sem mudança; só o canal do D4 vai como .js.
# Uso: bash aprovacao-visual/demandas/montar-previa.sh <pasta-destino-vazia>
set -euo pipefail
S="$(cd "$(dirname "$0")/.." && pwd)"; D="${1:?pasta de destino}"
[ -z "$(ls -A "$D" 2>/dev/null)" ] || { echo "a pasta de destino precisa estar vazia"; exit 2; }
mkdir -p "$D"/{prototipo,anexos,comparacao,integracao,demandas/simulacao,demandas/c2,demandas/d4,teste/amostras}
cp "$S/prototipo/"{index.html,aprovacao-core.js,dados-ficticios.js,armazem-d6.js} "$D/prototipo/"
mkdir -p "$D/precisao"; cp "$S/precisao/leitura-core.js" "$D/precisao/"
cp "$S/anexos/integridade-anexos.js" "$D/anexos/"; cp "$S/integracao/d6-no-estudio.js" "$D/integracao/"
cp "$S/comparacao/comparacao-core.js" "$S/comparacao/telas-ficticias.js" "$D/comparacao/"
cp "$S/demandas/"{demandas-core.js,conexoes.js,demandas-no-estudio.js} "$D/demandas/"; cp "$S/demandas/simulacao/"*.js "$D/demandas/simulacao/"
cp "$S/demandas/c2/servidor-aprovacoes-simulado.js" "$D/demandas/c2/"
cp "$S/demandas/d4/canal-joana-d4.mjs" "$D/demandas/d4/canal-joana-d4.js"   # .js: servido como JavaScript em qualquer hospedagem
cp "$S/teste/amostras/chrome-mediarecorder.webm" "$D/teste/amostras/"
sed -e 's#from "\./d4/canal-joana-d4.mjs"#from "./d4/canal-joana-d4.js"#' "$S/demandas/index.html" > "$D/demandas/index.html"
sed -e 's#src="\.\./#src="#g' -e 's#data-d6="\.\./#data-d6="#' -e 's#src="demandas-no-estudio.js" data-demandas="index.html"#src="demandas/demandas-no-estudio.js" data-demandas="demandas/index.html"#' \
    "$S/demandas/estudio-simulado.html" > "$D/index.html"
grep -q 'data-demandas="demandas/index.html"' "$D/index.html" && grep -q 'from "./d4/canal-joana-d4.js"' "$D/demandas/index.html" || { echo "ERRO: caminhos da prévia"; exit 4; }
! grep -rqiE "supabase\.co|eyJhbGci|sb_publishable_" "$D" || { echo "ERRO: endereço ou chave do Supabase na prévia"; exit 3; }
echo "prévia montada em $D ($(find "$D" -type f | wc -l) arquivos)"
