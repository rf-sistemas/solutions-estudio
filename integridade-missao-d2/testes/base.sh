#!/bin/bash
# LABORATÓRIO (PostgreSQL 16 descartável, só socket local; sem rede, sem repositório privado). Bancada pública do D2 (integracao-d2/laboratorio/base.sh) + a missão SUBSTITUTA (substituto.sql) + a _missao_etapa real.
# Moldes: im_antes (com a missão, sem o pacote) · im (pacote instalado, DESLIGADO). A função da Joana Nativa é a v21 pública (8a165ac) com as âncoras da v28 acrescentadas, depois encaixada.
IT=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); export IP=$(cd "$IT/.." && pwd); IR=$(git -C "$IT" rev-parse --show-toplevel); V21=8a165acf788677416eda75256d35f75d66584540
git -C "$IR" cat-file -e $V21^{commit} 2>/dev/null || { echo "FALTA o commit $V21: git fetch --unshallow origin '+refs/heads/*:refs/remotes/origin/*'"; exit 1; }
source "$IR/integracao-d2/laboratorio/base.sh"; set +e
mkdir "$LD/im" "$LD/v21"; cp "${SQLIM:-$IP/sql}"/*.sql "$IT/substituto.sql" "$LD/im/"
node -e 'const s=require("fs").readFileSync(process.argv[1],"utf8");process.stdout.write(s.slice(0,s.indexOf("$function$;")+11)+"\n")' "$IR/integracao-d2/testes/hml-tarde.sql" > "$LD/im/etapa.sql"
git -C "$IR" archive $V21 continuidade-d4/evidencias/funcao-v21 | tar -x -C "$LD/v21"; VF=$LD/v21/continuidade-d4/evidencias/funcao-v21
node "$IT/como-v28.mjs" "$VF" && node "${FNIM:-$IP/funcao}/encaixar.mjs" "$VF" "$LD/fn-im" > "$LD/enc.log" 2>&1 || { cat "$LD/enc.log"; exit 1; }
chmod -R a+rX "$LD"
aim() { $PSQL -d "$1" -q -v ON_ERROR_STOP=1 -f "$LD/im/$2" > "$LD/ap.log" 2>&1 || { echo "FALHA $1 $2: $(grep -m2 -E 'ERROR|FATAL' "$LD/ap.log")"; exit 1; }; }
$PSQL -q -c "create database im_antes template lab"; aim im_antes substituto.sql; aim im_antes etapa.sql
$PSQL -q -c "create database im template im_antes"; aim im instalar.sql
export IT LD X JRT="$LD/jr/protocolo/joana-integral/janela-retorno-corrigir/testes" FUNCAO="file://$LD/fn-im/" FUNCAO_RN="file://$LD/fn-im/" VF
