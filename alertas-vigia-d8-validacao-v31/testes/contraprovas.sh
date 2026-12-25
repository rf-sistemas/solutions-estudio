#!/bin/bash
# D8 · cada versão anterior posta no lugar da nova tem de reprovar o caso indicado. Uso (raiz): DENO=... DENO29=... DEPS=... bash alertas-vigia-d8-validacao-v31/testes/contraprovas.sh
cd "$(git rev-parse --show-toplevel)"; D=$(mktemp -d); trap 'rm -rf "$D"' EXIT; F=0; i=0; I=alertas-vigia-d8-validacao-v31/testes/interacoes.sh
git show 01e628c:alertas-vigia-d8/sql/avisos_vigia_desligar.sql > "$D/desl.sql"; git worktree prune
um() { local n=$1 caso=$2 nome=$3; shift 3; env PORTA=$((56700 + n)) PARTES=1 LINHAS=25 "$@" bash $I "^$caso" > "$D/$n" 2>&1; if grep -q "^✖ $caso" "$D/$n" && grep -qE "AssertionError|ERR_ASSERTION" "$D/$n"; then echo "✔ pego por $caso: $nome"; grep -m1 -A6 "AssertionError" "$D/$n" | tr -s " \n" " " | cut -c1-260 | sed "s/^/    /"; echo; else echo "✖ ESCAPOU de $caso: $nome"; tail -5 "$D/$n" | cut -c1-300; fi; }
um 1 IV-05 "conector v29, sem as 2 h (validade = fim da janela)" V29=1 > "$D/r1" & um 2 IV-03 "banco sem o validade.sql da v31" SEM_VALIDADE=1 > "$D/r2" & um 3 IV-09 "desligar da 01e628c, que não encerra os pendentes" DESLIGAR="$D/desl.sql" > "$D/r3" & wait
um 4 IV-01 "vigia antiga do D7 (9f98387), sem o alerta de ordem" VIGIA_ANTIGA=1 > "$D/r4" & um 5 IV-12 "ajuste da comunicação sem a correção CN-1 (43364dd)" SEM_CN1=1 > "$D/r5" & wait
cat "$D"/r?; echo "contraprovas: $(cat "$D"/r? | grep -c '^✔') de 5 pegas"; grep -q '^✖' "$D"/r? && exit 1; exit 0
