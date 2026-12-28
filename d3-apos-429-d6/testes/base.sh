#!/bin/bash
# LABORATÓRIO (PG16 descartável, socket local). Usa a bancada da prova conjunta do D4 (duas-joanas-d4/testes/conjunta.sh, feef6e5) sem copiá-la:
# espelho do HML + as peças instaladas até 28/12 + C1–C3 + vínculo; 48 funções conferidas com o HML por md5. Deixa: conj (sem a correção) e d3429 (com a correção).
D6T=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); export D6P=$(cd "$D6T/.." && pwd); DJT=$(cd "$D6P/../duas-joanas-d4/testes" && pwd)
source <(sed -e '/^node --test /,$d' -e "s#^AQT=[^;]*;#AQT=$DJT;#" "$DJT/conjunta.sh")
mkdir "$X/d3429"; cp "$D6P"/sql/*.sql "$X/d3429/" 2> /dev/null; [ -n "${SQLD:-}" ] && cp "$SQLD" "$X/d3429/instalar.sql"; chmod -R a+rX "$X/d3429"; export SQL429=$X/d3429
if [ -f "$X/d3429/instalar.sql" ]; then $PSQL -q -c "create database d3429 template conj"; $PSQL -d d3429 -q -v ON_ERROR_STOP=1 -f "$X/d3429/instalar.sql" > /dev/null || { echo "FALHA: instalar.sql"; exit 1; }; fi
export PSQL
