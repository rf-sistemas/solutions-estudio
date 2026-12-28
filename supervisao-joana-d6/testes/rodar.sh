#!/bin/bash
# os casos, primeiro na v30 como está no HML e depois com o conjunto da autonomia do D4 instalado. JOBS=4 · FILTRO='^SA-01' · CRU=80 mostra os erros · SO=v30|tudo
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; R=0
echo "bancada igual ao HML de 28/12: $(wc -l < "$Y/md5") funções conferidas por md5; PostgreSQL $($PSQL -qtAc 'show server_version'); D4 $D4_REF, conjunto $C1C3"
for m in ${SO:-v30 tudo}; do usar $m; echo "== $([ $m = v30 ] && echo 'v30 + supervisão' || echo 'v30 + conjunto do D4 (C1–C3, contorno, 429, ordem de outra via, liberação, uma sessão por ordem, vínculo) + supervisão')"; bash "$AQS/suite.sh" || R=1; done; exit $R
