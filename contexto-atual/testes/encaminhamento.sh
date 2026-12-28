#!/bin/bash
# bash contexto-atual/testes/encaminhamento.sh   Suítes originais do encaminhamento da nativa (v1.8.3 r9: veto, confirmação, retomada, registro), sem mudar uma linha: função SEM e COM o encaixe, teste a teste
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; mkdir "$LD/en"; TS=$(ls "$BASEV"/testes/*.test.mjs); echo "suítes: $(basename -a $TS | tr '\n' ' ')"
um() { set -- $1; [ $1 = antes ] && export FUNCAO="file://$FN_ANTES/" FUNCAO_RN="file://$FN_ANTES/"; node --test --test-timeout=280000 --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$3" "$2" > "$LD/en/$1-$(basename "$2")-$(echo "$3" | tr -c 'A-Za-z0-9\n' _)" 2>&1; }; export -f um
for t in $TS; do for p in $(grep -oE 'test\([`"'"'"'][A-Z]+[0-9]*-[0-9]+' "$t" | sed -E 's/test\(.//' | sort -u | if [ "$(basename $t)" = contrato.test.mjs ]; then sed 's/$/ /'; else sed -E 's/[0-9]$/[0-9]/' | sort -u; fi); do echo "antes $t ^$p"; echo "depois $t ^$p"; done; done | xargs -P "${JOBS:-4}" -d '\n' -I{} timeout 290 bash -c 'um "$1"' _ {}
echo "blocos que não terminaram: $(grep -lE "timed out|test at .*:1:1$" "$LD"/en/* | wc -l)"
for l in antes depois; do cat "$LD"/en/$l-* | sed -E 's/ \([0-9.]+ms\)//; s/^ +//; /failing tests:/d' | grep -E '^(✔|✖) [A-Z]+[0-9]*-[0-9]' | sort -u > "$LD/$l"; echo "$l: $(grep -c '^✔' "$LD/$l") ok, $(grep -c '^✖' "$LD/$l") falhas"; done
grep '^✖' "$LD/antes" | sed 's/^/já falhava: /'; diff "$LD/antes" "$LD/depois" && echo "IGUAIS, teste a teste" && [ -s "$LD/antes" ]
if [ -n "${CRU:-}" ]; then for f in "$LD"/en/depois-*; do grep -q '^✖' "$f" && sed -n '/failing tests:/,$p' "$f" | cut -c1-500 | head -${LINHAS:-60}; done; fi
