#!/bin/bash
# Os 24 testes do D3 (solutions-tests 2d45925, cj.test.mjs) sobre ESTE ramo. Só laboratório.
# Uso: bash coordenacao-d4/testes/d3.sh [original|ajustado|cj-d1|rj|rj-ajustado|d1]
#   original   o arquivo do D3 sem mudar nada                                  ajustado   + testes/d3/teto-minimo.patch (CJ-02, 06 e 08)
#   cj-d1      ajustado, com a custódia oficial do D1 e o registro de estados aplicados
#   d1         os 21 testes da auditoria do D1 (5db61c5) sem mudar, na versão INTEGRADA (D1 + coordenação + registro)
#   AJUSTE_D1=nao usa a custódia do D1 exatamente como ele entregou (sem o ajuste dos atos numerados)
#   rj         os 22 testes da reauditoria (232d00d, rj.test.mjs) sem mudar     rj-ajustado  + testes/d3/rj-15-20.patch (RJ-15 e 20)
set -euo pipefail
MODO=${1:-original}; ORIG=$(cd "$(dirname "$0")/../.." && pwd); T=$(mktemp -d); chmod 755 "$T"; trap 'rm -rf "$T"' EXIT
D3_REPO=${D3_REPO:-$ORIG/../solutions-tests}; P=homologacao/od016/coordenacao-joana-20261222
git -C "$D3_REPO" show 2d45925ad9cdc52abb701e0f94578affc353038a:$P/testes/cj.test.mjs > "$T/cj.test.mjs"; chmod 644 "$T/cj.test.mjs"
case $MODO in rj*) git -C "$D3_REPO" show 232d00d964b06e2a823e980b013499528597ac2a:$P/reauditoria-4dad3b9/testes/rj.test.mjs > "$T/rj.test.mjs"; [ $MODO = rj ] || (cd "$T" && patch -s -p1 < "$ORIG/coordenacao-d4/testes/d3/rj-15-20.patch"); mv "$T/rj.test.mjs" "$T/cj.test.mjs";; esac; chmod 644 "$T/cj.test.mjs"
[ $MODO = original ] || [[ $MODO = rj* ]] || (cd "$T" && patch -s -p1 < "$ORIG/coordenacao-d4/testes/d3/teto-minimo.patch")
export D3_CLONE="$ORIG"
if [ $MODO = cj-d1 ] || [ $MODO = d1 ]; then   # cópia temporária: os arquivos do D1 neste ramo não mudam
  export D3_CLONE="$T/copia"; mkdir "$T/copia"; tar -C "$ORIG" --exclude=.git -cf - . | tar -C "$T/copia" -xf -; ln -s "$(git -C "$ORIG" rev-parse --absolute-git-dir)" "$T/copia/.git"; export CO_BASE=cobase_d1
  if [ "${AJUSTE_D1:-sim}" != nao ]; then (cd "$T/copia" && patch -s -p1 < coordenacao-d4/proposta-d1/ajuste-custodia-atos.patch); export AJUSTE_D1=nao; fi   # base.sh copia daqui, já ajustado
fi
if [ $MODO = d1 ]; then
  A=homologacao/od016/custodia-estados-d1-20261223/testes; for f in integracao custodia; do git -C "$D3_REPO" show 5db61c5:$A/$f.test.mjs > "$T/$f.test.mjs"; done; mv "$T/integracao.test.mjs" "$T/cj.test.mjs"; chmod 644 "$T"/*.mjs
  ( cd "$D3_CLONE"; export PORTA=$((${PORTA:-55779} + 1)); source decisao-segura-d4/testes/base.sh >/dev/null; set +e; novo ds_d1 ds_novo; ap ds_d1 custodia/sql/d1_custodia_estados.sql
    export D4_DIR=$PWD/decisao-segura-d4 D7_TELA=/dev/null MOLDE=ds_d1; node --test --no-warnings --test-reporter=spec "$T/custodia.test.mjs" > "$T/dc" 2>&1 ) & DC=$!
fi
export PORTA=${PORTA:-55779} D4_PARTES=${PARTES:-4}; cd "$D3_CLONE"; source coordenacao-d4/testes/base.sh >/dev/null; set +e; pids=(); [ $MODO != d1 ] || { $PSQL -q -c "create database cobase_int template cobase_d1"; pids+=($DC); }
for k in $(seq 0 $((D4_PARTES - 1))); do D4_PARTE=$k node --test --experimental-strip-types --no-warnings --test-reporter=spec ${F:+--test-name-pattern="$F"} "$T/cj.test.mjs" > "$T/c$k" 2>&1 & pids+=($!); done; wait "${pids[@]}"
echo "== testes do D3 ($MODO)"; for k in $(seq 0 $((D4_PARTES - 1))); do sed '/failing tests/,$d' "$T/c$k"; done | cat - <(sed '/failing tests/,$d' "$T/dc" 2>/dev/null) | grep -E '^(✔|✖) (CJ|RJ|D[A-Z])-' | sed 's/ ([0-9.]*ms)//' | sort -k2 | tee "$T/r"
for k in $(seq 0 $((D4_PARTES - 1))); do sed -n '/failing tests/,$p' "$T/c$k"; done | grep -E '^✖ (CJ|RJ|D[A-Z])|rror( \[[A-Z_]*\])?:' | sed 's/ ([0-9.]*ms)//' | cut -c1-420
echo "passam $(grep -c '^✔' "$T/r"); falham $(grep -c '^✖' "$T/r")"
