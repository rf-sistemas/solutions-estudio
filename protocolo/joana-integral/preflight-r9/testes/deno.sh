#!/bin/bash
# LABORATÓRIO: index.ts da r9 e da r2 no Deno local, contra o SQL real em PG16 descartável, por um PostgREST mínimo. Modelo simulado.
#   DENO=<binário> R9=<checkout de a034ff0> bash testes/deno.sh
AQP=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); : "${R9:?}" "${DENO:?}"
source "$R9/protocolo/joana-integral/v183/testes/base.sh"; set +e
$PSQL -q -c "create database sem183 template jn182"; for b in sem183 jn183; do $PSQL -d $b -q -c "update vault.secrets set secret = repeat('ab', 32) where name = 'joana_integral_segredo'"; done
export AP="$R9/protocolo/joana-integral/v183/testes/apoio183.mjs" AQP DENO
node --experimental-strip-types --no-warnings "$AQP/deno.mjs"
