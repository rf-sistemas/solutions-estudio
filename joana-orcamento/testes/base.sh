#!/bin/bash
# LABORATÓRIO (PG16 descartável, só socket local; sem rede, sem repositório privado). Bancada pública do D2 (integracao-d2/laboratorio/base.sh).
# Moldes: orc_antes (como está) · orc (com o pacote). Função: a v21 pública (8a165ac), SEM nenhuma mudança: atender.mjs, nucleo.mjs e encaminhar.mjs reais.
OQ=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); export OP=$(cd "$OQ/.." && pwd); OR=$(git -C "$OQ" rev-parse --show-toplevel); V21=8a165acf788677416eda75256d35f75d66584540
git -C "$OR" cat-file -e $V21^{commit} 2>/dev/null || { echo "FALTA histórico: git fetch origin '+refs/heads/*:refs/remotes/origin/*'"; exit 1; }
export PORTA=${PORTA:-56941}; source "$OR/integracao-d2/laboratorio/base.sh"
mkdir "$LD/v21"; git -C "$OR" archive $V21 continuidade-d4/evidencias/funcao-v21 | tar -x -C "$LD/v21" --strip-components=3
for f in atender nucleo encaminhar; do sha256sum "$LD/v21/$f.mjs"; done > "$LD/v21.sha"; export FUNCAO="file://$LD/v21/" OSQL=${OSQL:-$OP/sql} OQ
cp -r "$OSQL" "$LD/osql"; chmod -R a+rX "$LD"
$PSQL -q -c "create database orc_antes template lab"; $PSQL -q -c "create database orc template lab"
$PSQL -d orc -q -v ON_ERROR_STOP=1 -f "$LD/osql/instalar.sql" > "$LD/inst.log" 2>&1 || { echo "FALHA instalar: $(grep -m3 ERROR "$LD/inst.log")"; exit 1; }
