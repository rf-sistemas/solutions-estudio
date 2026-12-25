#!/bin/bash
# bash conjunto-p1-ritmo/testes/rodar.sh   Node 22 e PostgreSQL 16; sem rede além do git. Casos próprios (20) e a regressão focal, em paralelo:
#   RC = casos do ritmo que passam pela função alterada; DD = parada do D3 (piloto); OP = estado_operacional da Joana (d4497e6), tudo com o delta instalado.
source "$(dirname "${BASH_SOURCE[0]}")/base.sh"
$PSQL -q -c "create database cj template antes"; ap cj "$CJ/conjunto.sql"
$PSQL -q -c "create database piloto_cj template piloto"; for f in "$P1" "$RITMO/ritmo.sql" "$CJ/conjunto.sql"; do ap piloto_cj "$f"; done
export OP=$Y/operacional-joana/sql
$PSQL -q -c "create database cj_op template cj"; ap cj_op "$OP/joana_operacional.sql"
# RC-06 conclui sem 'recebida', o que a P-1 proíbe: aqui o recebimento entra antes (o mesmo acerto do CJ-20 do D5). Nada mais muda nas suítes.
sed "s|if (caso === \"hmac\") assert|if (caso !== \"falhou\") await b.central(\"fase\", { emissor: \"d3-hml\", codigo: r.codigo, fase: \"recebida\" }); if (caso === \"hmac\") assert|; s|b.run(\`select pts_hml._fase(\${r.id}, '\${D3}', 'conclusao', 'x', null, 'central')\`)|await assert.rejects(async () => b.run(\`select pts_hml._fase(\${r.id}, '\${D3}', 'conclusao', 'x', null, 'central')\`), /P-1/); if (caso === \"central\") continue|" "$Y/ritmo-central/testes/ritmo.test.mjs" > "$Y/ritmo-central/testes/rc.test.mjs"
sed 's/molde = "ritmo"/molde = "cj_op"/; s/molde: "molde"/molde: "cj_op"/; s/ritmo_pos_piloto, "não instalado"/ritmo_pos_piloto, "instalado, desligado"/' "$Y/operacional-joana/testes/operacional.test.mjs" > "$Y/operacional-joana/testes/op.test.mjs"
N="node --test --experimental-strip-types --no-warnings --test-reporter=spec"; pids=(); L=$RAIZ_CJ/conjunto-p1-ritmo/testes/conjunto.test.mjs
partes=('CP-(01|02|05|11)' 'CP-(03|04|06|07|08|09|10)' 'CP-(12|13|14|15|16|17)' 'CP-(18|19|20)'); for i in 0 1 2 3; do $N --test-name-pattern="${partes[$i]}" "$L" > "$T/c$i" 2>&1 & pids+=($!); done
ok=0; for p in "${pids[@]}"; do wait "$p" || ok=1; done; pids=()
if [ -z "${SO_CP:-}" ]; then
MOLDE_RITMO=cj $N --test-name-pattern='RC-(03|04|05|06|07)' "$Y/ritmo-central/testes/rc.test.mjs" > "$T/x0" 2>&1 & pids+=($!)
MOLDE_RITMO=cj $N --test-name-pattern='RC-(10|11|12|18|22)' "$Y/ritmo-central/testes/rc.test.mjs" > "$T/x1" 2>&1 & pids+=($!)
MOLDE=piloto_cj $N --test-name-pattern='DD-(18|21|24|25|26)' "$X/despertar-d3/testes/despertar.test.mjs" > "$T/x2" 2>&1 & pids+=($!)
$N --test-name-pattern='OP-(01|02|03|06)' "$Y/operacional-joana/testes/op.test.mjs" > "$T/x3" 2>&1 & pids+=($!)
for p in "${pids[@]}"; do wait "$p" || ok=1; done; fi
res() { for f in "$@"; do [ ! -f "$f" ] || sed '/failing tests/,$d' "$f"; done | { grep -E '^(✔|✖) (CP|RC|DD|OP)' || true; } | sed -E 's/ \([0-9.]+ms\)//' | sort -k2; }
conta() { echo "$1: passam $(grep -c '^✔' "$2" || true) de $3; falham $(grep -c '^✖' "$2" || true)"; [ "$(grep -c '^✔' "$2")" = "$3" ] && ! grep -q '^✖' "$2" || ok=1; }
res "$T"/c? | tee "$T/a"; conta "correções do conjunto" "$T/a" 20; if [ -z "${SO_CP:-}" ]; then res "$T"/x? | tee "$T/b"; conta "regressão focal com o delta" "$T/b" 19; fi
for f in "$T"/c? "$T"/x?; do [ ! -f "$f" ] || sed -n '/failing tests/,$p' "$f"; done | grep -E '^✖|Error|expected|actual|test.mjs:' | cut -c1-500 || true
exit $ok
