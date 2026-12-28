#!/bin/bash
for p in b_v30:r_antes s_v30:r_depois; do $PSQL -q -c "drop database if exists ${p##*:} with (force)" -c "create database ${p##*:} template ${p%%:*}" 2>/dev/null; $PSQL -d ${p##*:} -q -v ON_ERROR_STOP=1 -c "set d2.token_sha256 = '$(printf ab%.0s {1..32})'" -f "$X/d2_ligar.sql" > /dev/null || exit 1; done
rm -f "$X"/regs-*; export X RNT JDP BASEV JRT AD2 FS=$FUNCAO PASTAS
r() { IFS='|' read -r lado f p <<< "$1"; if [ $lado = antes ]; then m=r_antes; d=b_v30; export FUNCAO=file://$PASTAS/v30/; else m=r_depois; d=s_v30; export FUNCAO=$FS; fi; export FUNCAO_RN=$FUNCAO MOLDE_D2=$d
  case $f in d2) dir=$AD2;; missao|retorno|achados) dir=$RNT;; retorno-corrigir) dir=$JRT;; esac
  MOLDE_RN=$m MOLDE_JR=$m MD=$m MOLDE183=$m node --test --test-timeout=200000 --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$(echo "$p" | tr '¦' '|')" "$dir/$f.test.mjs" > "$X/regs-$lado-$(echo "$f$p" | tr -c 'A-Za-z0-9\n' _)" 2>&1; }; export -f r
G='missao|^MI-0[1-3] missao|^MI-0[4-7] retorno|^RN-0[1-4] retorno|^RN-0[5-8] retorno|^RN-(09¦1[0-2]) retorno|^RN-1[3-9] retorno|^RN-2 achados|^AC-1[1-4] achados|^AC-1[5-8] achados|^AC-2 achados|^AC-[3-5] retorno-corrigir|^JR-0[1-6] retorno-corrigir|^JR-(0[89]¦1[0-2]) d2|^D2-0[1-4] d2|^D2-0[5-9] d2|^D2-1[0-4] d2|^D2-(1[5-9]¦2[0-9])'
for l in antes depois; do for g in ${SO:-$G}; do echo "$l|$g"; done; done | xargs -P "${JOBS:-6}" -d '\n' -I{} bash -c 'r "$1"' _ {}
for l in antes depois; do for s in "$X"/regs-$l-*; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done | grep -E '^(✔|✖) [A-Z]' | sort -u -k2 > "$X/tots-$l"; echo "$l: $(grep -c '^✔' "$X/tots-$l") ok, $(grep -c '^✖' "$X/tots-$l") falhas"; done
diff "$X/tots-antes" "$X/tots-depois" && echo "IGUAL, teste a teste"; echo "falham nos dois (suítes de antes de 28/12 sobre o banco e a função de hoje):"; grep '^✖' "$X/tots-antes" | cut -c1-150
