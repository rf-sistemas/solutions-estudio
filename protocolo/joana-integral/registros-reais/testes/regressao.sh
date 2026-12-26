#!/bin/bash
# Os testes da PRÓPRIA nativa e os do retorno nativo, com a porta instalada e a função encaixada. PARTE=nativa|unidade|retorno  BASE=r91|r92 [FUNC=r93] [ANTES=1 = sem os registros, para comparar]
export PORTA=${PORTA:-55991}; source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; V=$BASEV
if [ "${FUNC:-}" = r93 ]; then git -C "$RAIZ" archive $SHA93 protocolo/joana-integral | tar -x -C "$RX"; V=$RX/protocolo/joana-integral/v183; grep -rl segredo-de-teste "$V/testes" | xargs sed -i "s/segredo-de-teste/$(printf 5e%.0s {1..32})/g"; cp "$V"/*.sql "$X/"; chmod a+r "$X"/*.sql; fi
export V X RNT; run() { node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$2" "$1" > "$X/r_$(echo "$1$2" | md5sum | cut -c1-10).saida" 2>&1; }; export -f run
case "$PARTE" in
 nativa) F=${FILTRO:-}; $PSQL -q -c "alter database jn183 rename to jn183_sem" -c "create database jn183 template jn183_sem"; ap2 jn183 "$X/registros_reais.sql"
   printf '%s\n' 'encaminhar ^EN-0[1-5]' 'encaminhar ^EN-(0[6-9]|10)' 'encaminhar ^EN-(1[1-9]|2)' 'banco ^(SQ|DG)' 'correcoes ^CR-0' 'correcoes ^CR-1' 'correcoes ^CR-2' 'vinculo ^VL-' 'contrato ^CT-0' 'contrato ^CT-1' 'contrato ^CT-2[0-3]' 'contrato ^CT-(2[4-9]|3)' $([ "${FUNC:-}" = r93 ] && echo imagem_^IM- | tr _ ' ' | tr ' ' '#') | tr '#' ' ' | grep -E "${F:-.}" | xargs -P 4 -I{} bash -c 'set -- $1; run "$V/testes/$1.test.mjs" "$2"' _ {};;
 unidade) cp -r "$V" "$BX/u"; rm -rf "$BX/u/funcao"; cp -r "$BX/$D" "$BX/u/funcao"; mkdir -p "$BX/uu"; for p in "$(dirname "$V")"/v1*; do [ "$(basename "$p")" = v183 ] || ln -s "$p" "$BX/uu/"; done; mv "$BX/u" "$BX/uu/v183"; unset FUNCAO
   for f in intencao r3 r4 r5 r6 r7 r8 r9 r92 r93 regressao-v18 regressao-v182; do [ -f "$BX/uu/v183/testes/$f.test.mjs" ] && echo "$f"; done | xargs -P 4 -I{} bash -c 'run "$1/$2.test.mjs" .' _ "$BX/uu/v183/testes" {};;
 retorno) printf '%s\n' '^RN-0[1-3]' '^RN-04' '^RN-0[5-8]' '^RN-(09|1[0-3])' '^RN-1[4-8]' '^RN-(19|2)' '^IN-' '^AC-1[1-4]' '^AC-1[5-8]' '^AC-2[13]' '^AC-2[25]' '^AC-3[1-3]' '^AC-3[4-6]' '^AC-[45]' | grep -E -- "${FILTRO:-.}" | xargs -P 4 -I{} bash -c 'f=retorno; [[ $1 == *AC* ]] && f=achados; run "$RNT/$f.test.mjs" "$1"' _ {};;
esac
for s in "$X"/r_*.saida; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done | grep -vE '^✔ /|\.test\.mjs$' > "$X/tudo"; [ -n "${CRU:-}" ] && cat "$X"/r_*.saida
grep '^✖' "$X/tudo" | sort -u; echo "$PARTE BASE=${BASE:-r91} FUNC=${FUNC:-a da base}${ANTES:+ ANTES}: $(grep '^✔' "$X/tudo" | sort -u | wc -l) ok, $(grep '^✖' "$X/tudo" | sort -u | wc -l) diferenças"
