#!/bin/bash
# Os 24 testes do D3 (solutions-tests 2d45925, cj.test.mjs) sobre ESTE ramo. Só laboratório.
# Uso: bash coordenacao-d4/testes/d3.sh [original|ajustado|c9|c8-c9|rj|rj-ajustado]
#   original   o arquivo do D3 sem mudar nada                                  ajustado   + testes/d3/teto-minimo.patch (CJ-02, 06 e 08)
#   c9         ajustado, numa cópia com as propostas ao D1 de C-9 e RT-4        c8-c9      idem, mais a de C-8
#   rj         os 22 testes da reauditoria (232d00d, rj.test.mjs) sem mudar     rj-ajustado  + testes/d3/rj-15-20.patch (RJ-15 e 20)
set -euo pipefail
MODO=${1:-original}; ORIG=$(cd "$(dirname "$0")/../.." && pwd); T=$(mktemp -d); chmod 755 "$T"; trap 'rm -rf "$T"' EXIT
D3_REPO=${D3_REPO:-$ORIG/../solutions-tests}; P=homologacao/od016/coordenacao-joana-20261222
git -C "$D3_REPO" show 2d45925ad9cdc52abb701e0f94578affc353038a:$P/testes/cj.test.mjs > "$T/cj.test.mjs"; chmod 644 "$T/cj.test.mjs"
case $MODO in rj*) git -C "$D3_REPO" show 232d00d964b06e2a823e980b013499528597ac2a:$P/reauditoria-4dad3b9/testes/rj.test.mjs > "$T/rj.test.mjs"; [ $MODO = rj ] || (cd "$T" && patch -s -p1 < "$ORIG/coordenacao-d4/testes/d3/rj-15-20.patch"); mv "$T/rj.test.mjs" "$T/cj.test.mjs";; esac; chmod 644 "$T/cj.test.mjs"
[ $MODO = original ] || [[ $MODO = rj* ]] || (cd "$T" && patch -s -p1 < "$ORIG/coordenacao-d4/testes/d3/teto-minimo.patch")
export D3_CLONE="$ORIG"
if [ $MODO = c9 ] || [ $MODO = c8-c9 ]; then   # cópia temporária: os arquivos do D1 neste ramo não mudam
  export D3_CLONE="$T/copia"; mkdir "$T/copia"; tar -C "$ORIG" --exclude=.git -cf - . | tar -C "$T/copia" -xf -; ln -s "$(git -C "$ORIG" rev-parse --absolute-git-dir)" "$T/copia/.git"
  (cd "$T/copia" && patch -s -p1 < coordenacao-d4/proposta-d1/conferidor-rt4-c9.patch); Q=coordenacao-d4/proposta-d1
  export CO_EXTRA="$Q/c9_rt4_custodia.sql"; [ $MODO = c9 ] || CO_EXTRA="$CO_EXTRA $Q/c8_estados_pts.sql"
fi
export PORTA=${PORTA:-55779} D4_PARTES=${PARTES:-4}; cd "$D3_CLONE"; source coordenacao-d4/testes/base.sh >/dev/null; set +e; pids=()
for k in $(seq 0 $((D4_PARTES - 1))); do D4_PARTE=$k node --test --experimental-strip-types --no-warnings --test-reporter=spec ${F:+--test-name-pattern="$F"} "$T/cj.test.mjs" > "$T/c$k" 2>&1 & pids+=($!); done; wait "${pids[@]}"
echo "== testes do D3 ($MODO)"; for k in $(seq 0 $((D4_PARTES - 1))); do sed '/failing tests/,$d' "$T/c$k"; done | grep -E '^(✔|✖) (CJ|RJ)-' | sed 's/ ([0-9.]*ms)//' | sort -k2 | tee "$T/r"
for k in $(seq 0 $((D4_PARTES - 1))); do sed -n '/failing tests/,$p' "$T/c$k"; done | grep -E '^✖ (CJ|RJ)|rror( \[[A-Z_]*\])?:' | sed 's/ ([0-9.]*ms)//' | cut -c1-420
echo "passam $(grep -c '^✔' "$T/r"); falham $(grep -c '^✖' "$T/r")"
