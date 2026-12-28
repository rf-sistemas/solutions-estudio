#!/bin/bash
# As suítes ORIGINAIS do D1 (missão, retorno nativo, achados, janela da correção), sem alteração, antes e depois do MATERIAL/1. MODO=desligado (como nasce) ou avisar. O resultado tem de ser o mesmo, teste a teste.
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; MODO=${MODO:-desligado}; [ "$MODO" = exigir ] && { echo "em 'exigir' as suítes antigas param por desenho: o parecer delas não tem material"; exit 2; }
$PSQL -d m_v24 -q -c "update pts_hml.config set valor = jsonb_set(valor, '{modo}', '\"$MODO\"') where chave = 'material'"; export X RNT JDP BASEV JRT FUNCAO=$FUNCAO_V24 FUNCAO_RN=$FUNCAO_V24
r() { IFS='|' read -r l f p <<< "$1"; [ $l = antes ] && m=d2_antes || m=m_v24; [ $f = retorno-corrigir ] && d=$JRT || d=$RNT
  MOLDE_RN=$m MOLDE_JR=$m MD=$m MOLDE183=$m node --test --test-timeout=200000 --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$p" "$d/$f.test.mjs" > "$X/reg-$l-$(echo "$f$p" | tr -c 'A-Za-z0-9\n' _)" 2>&1; }; export -f r
G='missao|^MI-0[1-7] retorno|^RN-0[1-4] retorno|^RN-0[5-8] retorno|^RN-(09|1[0-2]) retorno|^RN-1[3-9] retorno|^RN-2 achados|^AC-1[1-4] achados|^AC-1[5-8] achados|^AC-2 achados|^AC-3 achados|^AC-[45] retorno-corrigir|^JR-0[1-6] retorno-corrigir|^JR-(0[89]|1[0-2])'
for g in $G; do for l in antes depois; do echo "$l|$g"; done; done | xargs -P "${JOBS:-4}" -d '\n' -I{} bash -c 'r "$1"' _ {}
for l in antes depois; do for s in "$X"/reg-$l-*; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done | grep -E '^(✔|✖) [A-Z]' | sort -u -k2 > "$X/tot-$l"; echo "$l: $(grep -c '^✔' "$X/tot-$l") ok, $(grep -c '^✖' "$X/tot-$l") falhas"; done
diff "$X/tot-antes" "$X/tot-depois" && echo "IGUAL, teste a teste (material $MODO)"; echo "falham nos dois:"; grep '^✖' "$X/tot-antes" | cut -c1-150
