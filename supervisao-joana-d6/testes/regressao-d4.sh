#!/bin/bash
# A prova conjunta do D4 (C1–C3 do D1 + vínculo), sem alteração nos testes, antes e depois de instalar a supervisão (desligada) no banco e na função. O resultado tem de ser o mesmo.
AQ=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); SUP=$(cd "$AQ/.." && pwd); RG=$(git -C "$AQ" rev-parse --show-toplevel); D4_REF=${D4_REF:-95bb651}; export SOLUTIONS_TESTS=${SOLUTIONS_TESTS:-$(dirname "$RG")/solutions-tests}
W=$(mktemp -d); chmod 755 "$W"; git -C "$RG" worktree add -q --detach "$W/d4" $D4_REF || exit 1; trap 'git -C "$RG" worktree remove --force "$W/d4"; rm -rf "$W"' EXIT; T=$W/d4/duas-joanas-d4/testes
python3 -I - "$T/conjunta.sh" "$T/conjunta-sup.sh" "$SUP" <<'P'
import sys
de, para, sup = sys.argv[1:]; s = open(de).read(); a = 'chmod -R a+rX "$X"; export FUNCAO=file://$Y/f-conj/ FUNCAO_RN=file://$Y/f-conj/'; assert s.count(a) == 1, "PARAR: conjunta.sh mudou"
novo = f'for b in conj_c13 conj; do for f in supervisao isolamento_lista; do $PSQL -d $b -q -v ON_ERROR_STOP=1 < "{sup}/sql/$f.sql" > /dev/null || exit 1; done; done; node "{sup}/funcao/encaixar.mjs" "$Y/f-conj" "$Y/f-sup" > /dev/null || exit 1\n'
open(para, "w").write(s.replace(a, novo + a.replace("f-conj", "f-sup")))
P
PORTA=${PORTA:-57861} bash "$T/conjunta.sh" > "$W/antes" 2>&1 & PORTA=$((${PORTA:-57861} + 1)) bash "$T/conjunta-sup.sh" > "$W/depois" 2>&1; wait
for l in antes depois; do grep -E '^(✔|✖) CV' "$W/$l" > "$W/$l.t"; echo "$l: $(tail -1 "$W/$l")"; done; cat "$W/depois.t"; [ -s "$W/antes.t" ] && diff "$W/antes.t" "$W/depois.t" && echo "IGUAL, teste a teste" || { tail -5 "$W/antes" "$W/depois"; exit 1; }
