#!/bin/bash
# As suítes ORIGINAIS do D1, sem alteração: missão autônoma (MI, da v24), conversa com a nativa (v183), retorno nativo e janelas, no banco como está no HML e na função v24 (antes) e com o D2 instalado e LIGADO (depois).
# O resultado tem de ser o mesmo, teste a teste. Os testes que já falham "antes" são da bancada (foram escritos para a r9.1) e têm de falhar igual.
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; export X RNT JDP BASEV JRT
$PSQL -q -c "create database d2_on template d2"; $PSQL -d d2_on -q -v ON_ERROR_STOP=1 -c "set d2.token_sha256 = '$(printf ab%.0s {1..32})'" -f "$X/d2_ligar.sql" > /dev/null || exit 1
r() { IFS='|' read -r lado f p <<< "$1"; [ $lado = antes ] && { m=d2_antes; export FUNCAO=$FUNCAO_V24; } || { m=d2_on; export FUNCAO=$FUNCAO_D2; }; export FUNCAO_RN=$FUNCAO
  case $f in missao|retorno|achados) d=$RNT;; retorno-corrigir) d=$JRT;; *) d=$BASEV/testes;; esac
  MOLDE_RN=$m MOLDE_JR=$m MD=$m MOLDE183=$m node --test --test-timeout=200000 --experimental-strip-types --no-warnings --test-reporter=spec ${p:+--test-name-pattern="$p"} "$d/$f.test.mjs" > "$X/reg-$lado-$(echo "$f$p" | tr -c 'A-Za-z0-9\n' _)" 2>&1; }; export -f r
G='missao|^MI-0[1-7] retorno|^RN-0[1-4] retorno|^RN-0[5-8] retorno|^RN-(09|1[0-2]) retorno|^RN-1[3-9] retorno|^RN-2 achados|^AC-1[1-4] achados|^AC-1[5-8] achados|^AC-2 achados|^AC-3 achados|^AC-[45] retorno-corrigir|^JR-0[1-6] retorno-corrigir|^JR-(0[89]|1[0-2])'
[ -n "${SO:-}" ] && G=$SO
for l in antes depois; do for g in $G; do echo "$l|$g"; done; done | xargs -P "${JOBS:-4}" -d '\n' -I{} bash -c 'r "$1"' _ {}
for l in antes depois; do for s in "$X"/reg-$l-*; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done | grep -E '^(✔|✖) [A-Z]' | sort -u -k2 > "$X/tot-$l"; echo "$l: $(grep -c '^✔' "$X/tot-$l") ok, $(grep -c '^✖' "$X/tot-$l") falhas"; done
diff "$X/tot-antes" "$X/tot-depois" && echo "IGUAL, teste a teste"; echo "falham nos dois:"; grep '^✖' "$X/tot-antes" | cut -c1-150
