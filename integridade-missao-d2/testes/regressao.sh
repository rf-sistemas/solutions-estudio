#!/bin/bash
# Suítes originais do D1 (retorno nativo e janela do retorno), sem mudar uma linha, com a missão substituta: SEM o pacote e COM o pacote LIGADO + função encaixada. O resultado tem de ser igual, teste a teste.
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; mkdir "$LD/r"
$PSQL -q -c "create database im_on template im"; aim im_on ligar.sql
export RN="$WT/protocolo/joana-integral/retorno-nativo/testes/retorno.test.mjs" JR="$JRT/retorno-corrigir.test.mjs" VF; [ -f "$RN" ] || { echo "FALTA a suíte do retorno nativo"; exit 1; }
um() { set -- $1; export MOLDE_RN=$3 MOLDE_JR=$3; [ "$1" = antes ] && export FUNCAO="file://$VF/" FUNCAO_RN="file://$VF/"; [ "$2" = RN ] && a=$RN || a=$JR
  node --test --test-timeout=240000 --experimental-strip-types --no-warnings --test-reporter=spec ${4:+--test-name-pattern="$4"} "$a" > "$LD/r/$1-$2-$(echo "$4" | tr -c 'A-Za-z0-9\n' _)" 2>&1; }; export -f um
P=$(for s in RN JR; do f=$([ $s = RN ] && echo "$RN" || echo "$JR"); grep -oE '^test\("[A-Z]+-[0-9]+[a-z]?' "$f" | sed 's/test("//' | sort -u | sed "s/^/$s ^/"; done)
echo "$P" | while read s p; do echo "antes $s im_antes $p"; echo "depois $s im_on $p"; done | xargs -P "${JOBS:-4}" -d '\n' -I{} bash -c 'um "$1"' _ {}
for l in antes depois; do cat "$LD"/r/$l-* | sed -E 's/ \([0-9.]+ms\)//; s/^ +//' | grep -E '^(✔|✖) [A-Z]+-[0-9]' | sort -u > "$LD/$l"; echo "$l: $(grep -c '^✔' "$LD/$l") ok, $(grep -c '^✖' "$LD/$l") falhas"; done
grep -h '^✖' "$LD/antes" | sed 's/^/já falhava: /'; diff "$LD/antes" "$LD/depois" && echo "IGUAIS, teste a teste" && [ -s "$LD/antes" ]
