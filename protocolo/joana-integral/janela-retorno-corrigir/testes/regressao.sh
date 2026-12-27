#!/bin/bash
# as suítes ORIGINAIS das duas peças, sem alteração, sobre o banco sem e com o delta: o resultado tem de ser o mesmo, teste a teste. PECA_R=retorno | janelas · MOLDES="antes depois"
AQ=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); source "$AQ/base.sh"; set +e; export X RNT JDP
r() { IFS='|' read -r m q f p <<< "$1"; [ $q = retorno ] && d=$RNT || d=$JDP/testes; [ $q = janelas ] && export FUNCAO="file://$FUNCAO_JD"
  MOLDE_RN=$m MD=$m MD_OFF=$m MODO=proposta node --test --test-timeout=170000 --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$p" "$d/$f.test.mjs" > "$X/reg-$m-$(echo "$f$p" | tr -c 'A-Za-z0-9\n' _)" 2>&1; }; export -f r
if [ "${PECA_R:-retorno}" = retorno ]; then G='retorno|^RN-04 retorno|^RN-08 retorno|^RN-0[1-3] retorno|^RN-0[5-7] retorno|^RN-(09|1[0-2]) retorno|^RN-1[3-5] retorno|^RN-(1[6-9]|20) retorno|^RN-2 achados|^AC-1[1-4] achados|^AC-1[5-8] achados|^AC-2 achados|^AC-3[1-3] achados|^AC-(3[4-6]|4|5)'; M1=jr_antes0; M2=jr_so
else G='janelas|^JD continuidade|^CT-0[1-4] continuidade|^CT-(0[5-9]|1) espera|^ES-0[13-6] espera|^ES-02 limites|. delegacao|. cadastro|. concorrencia|. b1|^B1-0 b1|^B1-1'; M1=jr_antes0; M2=jr_so; fi
[ "${LADO:-dois}" = antes ] && MM=$M1 || { [ "${LADO:-dois}" = depois ] && MM=$M2 || MM="$M1 $M2"; }
[ -n "${GRUPO:-}" ] && G=$GRUPO; for m in $MM; do for g in $G; do echo "$m|${PECA_R:-retorno}|$g"; done; done | xargs -P "${JOBS:-4}" -d '\n' -I{} bash -c 'r "$1"' _ {}
for m in $MM; do cat "$X"/reg-$m-* | sed -E 's/ \([0-9.]+ms\)//' | grep -E '^(✔|✖) [A-Z]' | sort -u > "$X/tot-$m"; echo "$m ${PECA_R:-retorno}: $(grep -c '^✔' "$X/tot-$m") ok, $(grep -c '^✖' "$X/tot-$m") falhas"; grep '^✖' "$X/tot-$m"; done
[ "$MM" = "$M1 $M2" ] && { diff "$X/tot-$M1" "$X/tot-$M2" > "$X/dif" && echo "IGUAL, teste a teste" || { cat "$X/dif"; exit 1; }; }
[ -n "${SAIDA:-}" ] && for m in $MM; do cp "$X/tot-$m" "$SAIDA-$m"; [ -n "${CRU:-}" ] && cat "$X"/reg-$m-* > "$SAIDA-$m.cru"; done; true
