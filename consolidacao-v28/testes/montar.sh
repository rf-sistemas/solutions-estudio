#!/bin/bash
# Usado depois da base.sh de um dos pacotes: cria cv_base (pós-D2 + classificação + missão substituta, SEM os três pacotes) e cheio (os três, na ordem de aplicação, DESLIGADOS como nascem)
CV=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); CR=$(git -C "$CV" rev-parse --show-toplevel); mkdir -p "$LD/cv" "$LD/osql"
cp "$CR/joana-classificacao/sql/enc_neutro.sql" "$CR/integridade-missao-d2/testes/substituto.sql" "$CV/../sql/conferir.sql" "$LD/cv/"
node -e 'const s=require("fs").readFileSync(process.argv[1],"utf8");process.stdout.write(s.slice(0,s.indexOf("$function$;")+11)+"\n")' "$CR/integracao-d2/testes/hml-tarde.sql" > "$LD/cv/etapa.sql"
for p in material:material-d4/sql/material material_volta:material-d4/sql/material_volta missao:integridade-missao-d2/sql/instalar missao_volta:integridade-missao-d2/sql/volta missao_conferir:integridade-missao-d2/sql/conferir material_conferir:material-d4/integracao/conferir d2_conferir:integracao-d2/sql/conferir orcamento:joana-orcamento/sql/instalar orcamento_volta:joana-orcamento/sql/volta; do cp "$CR/${p#*:}.sql" "$LD/cv/${p%%:*}.sql"; done
cp "$CR"/joana-orcamento/sql/*.sql "$LD/osql/"; [ -n "${SQLORC:-}" ] && cp "$SQLORC" "$LD/cv/orcamento.sql"
chmod -R a+rX "$LD"
cv() { $PSQL -d "$1" -q -v ON_ERROR_STOP=1 -f "$LD/cv/$2.sql" > "$LD/cv.log" 2>&1 || { echo "FALHA $1 $2: $(grep -m2 -E 'ERROR|FATAL' "$LD/cv.log")"; exit 1; }; }
$PSQL -q -c "create database cv_base template lab"; for f in enc_neutro substituto etapa; do cv cv_base $f; done
$PSQL -q -c "create database sem_orc template cv_base"; for f in material missao; do cv sem_orc $f; done
$PSQL -q -c "create database cheio template sem_orc"; cv cheio orcamento; export CV CR LD PSQL
