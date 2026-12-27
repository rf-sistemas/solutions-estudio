#!/bin/bash
# As suítes ORIGINAIS do D1, sem alteração (missão, retorno nativo, janela da correção), no banco como o HML e com o pacote. Tem de dar o mesmo, teste a teste. LADO=antes|depois roda um lado
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; export X RNT
r() { IFS='|' read -r l f p <<< "$1"; [ $f = retorno-corrigir ] && d=$JRT || d=$RNT; MOLDE_RN=$l MOLDE_JR=$l MD=$l MOLDE183=$l node --test --test-timeout=200000 --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$p" "$d/$f.test.mjs" > "$X/reg-$l-$(echo "$f$p" | tr -c 'A-Za-z0-9\n' _)" 2>&1; }; export -f r
G='missao|^MI-0[1-7] retorno|^RN-0[1-4] retorno|^RN-0[5-8] retorno|^RN-(09|1[0-2]) retorno|^RN-1[3-9] retorno|^RN-2 achados|^AC-1[1-4] achados|^AC-1[5-8] achados|^AC-2 achados|^AC-3 achados|^AC-[45] retorno-corrigir|^JR-0[1-6] retorno-corrigir|^JR-(0[89]|1[0-2])'
for l in ${LADO:-antes depois}; do for g in $G; do echo "$l|$g"; done; done | xargs -P "${JOBS:-4}" -d '\n' -I{} bash -c 'r "$1"' _ {}
for l in ${LADO:-antes depois}; do for s in "$X"/reg-$l-*; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done | grep -E '^(✔|✖) [A-Z]' | sort -u -k2 > "$X/tot-$l"; echo "$l: $(grep -c '^✔' "$X/tot-$l") ok, $(grep -c '^✖' "$X/tot-$l") falhas"; done
[ -z "${LADO:-}" ] && diff "$X/tot-antes" "$X/tot-depois" && echo "IGUAL, teste a teste"; echo "falham:"; cat "$X"/tot-* | grep '^✖' | sort -u | cut -c1-150
