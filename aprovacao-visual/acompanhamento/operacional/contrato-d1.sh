#!/bin/bash
# Contrato real: roda a função joana_operacional do D1 (e8b99c1) num PostgreSQL 16 DESCARTÁVEL, com a bancada dele, e confere o painel contra o banco.
# Uso: bash aprovacao-visual/acompanhamento/operacional/contrato-d1.sh     Só laboratório: nada é lido nem gravado no HML.
# Não apaga nada: as pastas de trabalho ficam na pasta temporária do sistema.
set -uo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); RAIZ_D6=$(cd "$AQUI/../../.." && pwd); COMMIT=e8b99c17ba985f1f282b7b314885c0855acea8b1
W=$(mktemp -d); chmod 755 "$W"
git clone -q --filter=blob:none --no-checkout "$(git -C "$RAIZ_D6" remote get-url origin)" "$W/d1" || exit 1
git -C "$W/d1" fetch -q origin $COMMIT && git -C "$W/d1" checkout -q --detach $COMMIT || exit 1
sed -i "s|^trap .* EXIT\$|trap parar_pg EXIT|" "$W/d1/ritmo-central/testes/base.sh"
source "$W/d1/ritmo-central/testes/base.sh"; set +e
trap parar_pg EXIT
ap ritmo "$W/d1/operacional-joana/sql/joana_operacional.sql"
export PSQL X PAINEL="$AQUI/.."
node --test --experimental-strip-types --no-warnings --test-reporter=tap "$AQUI/contrato-d1.test.mjs"
