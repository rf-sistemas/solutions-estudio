#!/bin/bash
# D8 · cada versão anterior posta no lugar da nova tem de reprovar o caso indicado. Uso (raiz): DENO=... DENO29=... DEPS=... bash alertas-vigia-d8-validacao-v31/testes/contraprovas.sh
cd "$(git rev-parse --show-toplevel)"; D=$(mktemp -d); trap 'rm -rf "$D"' EXIT; F=0; i=0; I=alertas-vigia-d8-validacao-v31/testes/interacoes.sh
git show 01e628c:alertas-vigia-d8/sql/avisos_vigia_desligar.sql > "$D/desl.sql"; git worktree prune
um() { local n=$1 caso=$2 nome=$3; shift 3; env PORTA=$((56700 + n)) PARTES=1 LINHAS=25 "$@" bash $I "^$caso" > "$D/$n" 2>&1; if grep -q "^✖ $caso" "$D/$n" && grep -qE "AssertionError|ERR_ASSERTION" "$D/$n"; then echo "✔ pego por $caso: $nome"; grep -m1 -A6 "AssertionError" "$D/$n" | tr -s " \n" " " | cut -c1-260 | sed "s/^/    /"; echo; else echo "✖ ESCAPOU de $caso: $nome"; tail -5 "$D/$n" | cut -c1-300; fi; }
[ -n "${NOVAS:-}${SO15:-}${SO17:-}" ] || { um 1 IV-05 "conector v29, sem as 2 h (validade = fim da janela)" V29=1 > "$D/r1" & um 2 IV-03 "banco sem o validade.sql da v31" SEM_VALIDADE=1 > "$D/r2" & um 3 IV-09 "desligar da 01e628c, que não encerra os pendentes" DESLIGAR="$D/desl.sql" > "$D/r3" & wait
um 4 IV-01 "vigia antiga do D7 (9f98387), sem o alerta de ordem" VIGIA_ANTIGA=9f98387 > "$D/r4" & um 5 IV-12 "ajuste da comunicação sem a correção CN-1 (43364dd)" SEM_CN1=1 > "$D/r5" & wait; }
[ -n "${SO15:-}${SO17:-}" ] || { um 6 IV-10 "vigia a9b6654, que soma leituras e escritas" VIGIA_ANTIGA=a9b6654 > "$D/r6" & um 7 IV-13 "vigia a9b6654, sem o aviso de ordem vencida sem começar" VIGIA_ANTIGA=a9b6654 > "$D/r7" & wait
um 8 IV-13 "alertas 0d7bad7, sem texto próprio" D8C=0d7bad7 > "$D/r8" & um 9 IV-14 "alertas 0d7bad7, sem texto próprio" D8C=0d7bad7 > "$D/r9" & wait; }
[ -n "${SO17:-}" ] || { um 10 IV-15 "vigia ef74a75, que não separa a ordem que voltou à fila" VIGIA_ANTIGA=ef74a75 > "$D/ra" & um 11 IV-15 "alertas 9cc23f9, sem texto próprio" D8C=9cc23f9 > "$D/rb" & wait
um 12 IV-16 "vigia ef74a75, em que um limite cala o outro" VIGIA_ANTIGA=ef74a75 > "$D/rc" & um 13 IV-16 "alertas 9cc23f9, que não avisam o segundo limite" D8C=9cc23f9 > "$D/rd" & wait; }
for c in 17:re 18:rf 19:rg; do um ${c%:*} IV-${c%:*} "alertas 33580e0, sem ordem parada nem falha de acionamento" D8C=33580e0 > "$D/${c#*:}" & done; wait
cat "$D"/r?; echo "contraprovas: $(cat "$D"/r? | grep -c '^✔') pegas"; grep -q '^✖' "$D"/r? && exit 1; exit 0
