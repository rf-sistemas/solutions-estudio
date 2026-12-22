#!/bin/bash
# D8 · inicia o laboratório da assinatura em segundo plano dentro do Codespace (postStartCommand do .devcontainer/laboratorio-galaxy).
# Reaproveita laboratorio-galaxy.sh sem mudança. Se já estiver no ar, não faz nada. Registro em /tmp/lab.log.
# Uso manual (opcional): bash estudio-integrado/sol20-botao-01/bin/iniciar-codespace.sh
set -uo pipefail
R=$(cd "$(dirname "$0")/../../.." && pwd); PORTA=${GALAXY_PORTA:-8080}
if curl -s -o /dev/null -m 3 "http://localhost:$PORTA/lab/estado"; then echo "laboratório já está no ar na porta $PORTA"; exit 0; fi
[ -x /usr/lib/postgresql/16/bin/initdb ] || bash "$R/estudio-integrado/sol20-botao-01/bin/preparar-codespace.sh" >> /tmp/lab-preparo.log 2>&1
cd "$R" && nohup setsid bash estudio-integrado/sol20-botao-01/bin/laboratorio-galaxy.sh > /tmp/lab.log 2>&1 < /dev/null &
for i in $(seq 120); do grep -q "no ar" /tmp/lab.log 2>/dev/null && break; sleep 2; done
tail -8 /tmp/lab.log
