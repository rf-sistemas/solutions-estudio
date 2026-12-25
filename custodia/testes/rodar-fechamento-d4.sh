#!/bin/bash
# D1 · L-1 na versão integrada D4 + D1 (laboratório). Monta a base do D4 (coordenacao-d4/testes/base.sh) com:
#   · a custódia do D1 já ajustada (AJUSTE_D1=nao: os arquivos de custodia/ já têm o ajuste dos atos);
#   · d1_passkey_banco.sql + a chave de TESTE gerada (CO_EXTRA);
#   · d4_coordenacao.sql com a linha proposta ao D4 (custodia/integracao-d4/d4_co_limites_passkey.patch), numa cópia temporária.
# Uso (raiz): bash custodia/testes/rodar-fechamento-d4.sh [coordenacao|limites|fechamento]
set -uo pipefail; cd "$(dirname "$0")/../.."; R=$PWD; Q=$(mktemp -d); chmod 755 "$Q"; trap 'rm -rf "$Q"' EXIT
mkdir -p "$Q/coordenacao-d4/sql"; cp coordenacao-d4/sql/d4_coordenacao.sql "$Q/coordenacao-d4/sql/"; [ -n "${SEM_L1:-}" ] || (cd "$Q" && patch -s -p1 < "$R/custodia/integracao-d4/d4_co_limites_passkey.patch")   # SEM_L1=1: contraprova, sem a linha do D4
git cat-file -e 3a314c8^{commit} 2>/dev/null || git fetch -q origin main
git show 3a314c8:joana-estudio-d4/testes/apoio/assinar.mjs > "$Q/assinar.mjs"
node --input-type=module -e "import { CHAVE_TESTE } from '$Q/assinar.mjs'; console.log(JSON.stringify(CHAVE_TESTE))" > "$Q/chave.json"; node custodia/sql/gerar-chave-banco.mjs "$Q/chave.json" > "$Q/chave.sql"; chmod -R a+rX "$Q"
export AJUSTE_D1=nao CO_SQL="$Q/coordenacao-d4/sql/d4_coordenacao.sql" CO_EXTRA="$Q/chave.sql $R/custodia/sql/d1_passkey_banco.sql"
[ -n "${SEM_L1:-}" ] && echo "== CONTRAPROVA: sem a conferência no banco (LF-04..LF-06 têm de reprovar; LF-07 passa)"
case "${1:-fechamento}" in
  coordenacao|limites) ARQ=$1 bash coordenacao-d4/testes/rodar.sh ;;
  d3) bash coordenacao-d4/testes/d3.sh d1 ;;
  fechamento) source coordenacao-d4/testes/base.sh >/dev/null; set +e
    node --test --test-reporter=spec ${FILTRO:+--test-name-pattern=$FILTRO} custodia/testes/fechamento-d4.test.mjs 2>&1 | tee $TMP/bruto | sed '/failing tests/,$d' | grep -E '^(✔|✖)' | sed -E 's/ \([0-9.]+ms\)$//' | tee "$TMP/r"
    n=$(grep -c "^✔" "$TMP/r"); t=$(grep -cE "^(✔|✖)" "$TMP/r"); echo "fechamento $n/$t"; rm -rf "$D4_PECAS"; [ "$n" = "$t" ] && [ "$t" -gt 0 ] ;;
esac
