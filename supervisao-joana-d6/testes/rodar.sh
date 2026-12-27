#!/bin/bash
# bash supervisao-joana-d6/testes/rodar.sh   (Node 22.15+, PostgreSQL 16, histórico inteiro do git, SOLUTIONS_TESTS=<clone>). FILTRO='^SA-01' roda só um; CRU=40 mostra as falhas
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e
echo "bancada do D2 $SHA_D2, função v24 + D2 + supervisão; PostgreSQL $($PSQL -qtAc 'show server_version')${HML_SQL:+; funções da Central como no HML}"
R1=0; [ "${PARTE:-}" = v24 ] || { bash "$AQS/suite.sh"; R1=$?; }; [ -n "${FILTRO:-}" ] && exit $R1
echo "== como o HML está hoje: v24 sem o D2 (banco e função)"
SO_V24=1 FUNCAO=$FUNCAO_S24 FUNCAO_RN=$FUNCAO_S24 FILTRO=$(printf '^SA-%s\n' 03 04 05 06 08 09 10 11 15 16) bash "$AQS/suite.sh"; R2=$?; exit $((R1 + R2))
