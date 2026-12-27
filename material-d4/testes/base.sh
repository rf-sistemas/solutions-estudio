#!/bin/bash
# LABORATÓRIO (PG16 descartável). Bancada do D2 (Central, PTS, canal do D3, nativa, retorno e janelas reais) mais o MATERIAL/1. Bancos: m_v24 (como o HML) e m_d2 (com a integração do D2), os dois com o material DESLIGADO
MT=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); MP=$(cd "$MT/.." && pwd)
source "$MP/../integracao-d2/testes/base.sh"; set +e
cp "$MP/sql/material_volta.sql" "$X/d2_material_volta.sql"; cp "${SQLMT:-$MP/sql/material.sql}" "$X/d2_material.sql"; cp "$MP/sql/modo.sql" "$X/d2_modo.sql"
[ -n "${VOLTAMT:-}" ] && cp "$VOLTAMT" "$X/d2_material_volta.sql"
git -C "$ST" show $SHA_D8:canal-d8/fontes-hml/pts/supabase/functions/pts-hml/d3/lib/limites.mjs > "$X/limites.mjs" || exit 1
echo 'export { d3 as parD3, h as hashD3, u as u64D3 };' >> "$X/apoio.mjs"; chmod -R a+rX "$X"
for p in "m_v24 d2_antes" "m_d2 d2"; do set -- $p; $PSQL -q -c "create database $1 template $2"; $PSQL -d $1 -q -v ON_ERROR_STOP=1 -f "$X/d2_material.sql" > /dev/null || { echo "FALHA ao instalar em $1"; exit 1; }; done
export MT MP X; export TOOL="${TOOLMT:-$MP/ferramenta/material.mjs}"
lado() { [ "$1" = v24 ] && export LADO=v24 MOLDE=m_v24 FUNCAO=$FUNCAO_V24 || export LADO=d2 MOLDE=m_d2 FUNCAO=$FUNCAO_D2; export FUNCAO_RN=$FUNCAO; }; export -f lado
