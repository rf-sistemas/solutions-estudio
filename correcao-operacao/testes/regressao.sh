#!/bin/bash
# bash correcao-operacao/testes/regressao.sh   As provas já aceitas que passam pelo que mudou, com os arquivos do D1 e do D8 só lidos: OI (D1), VP (D1, validade da v30) e ID (D8).
# Espera-se que mudem de resultado SÓ OI-04, OI-10, OI-11 e OI-14: eles afirmam os limites que a correção elimina e, no OI-11, o texto "sem efeito" de RV-3.
set -uo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); PORTA=${PORTA:-57020}; source "$AQUI/base.sh"; echo 'export { passkey, deleg };' >> "$X/apoio.mjs"; ok=0
banco op "$RZ" && montar "$RZ" op "$T/x.mjs" || exit 1; lista() { sed '/failing tests/,$d' "$1" | grep -E '^(✔|✖) ' | sed -E 's/ \([0-9.]+ms\)//' | cut -c1-140; }
# OI-15 parte do banco sem joana_op (molde "ritmo") e de volta.sql do pacote de origem: serve como está
sed "s#new URL(\"../..\", import.meta.url).pathname#\"$RZ/\"#" "$RZ/integracao-operacao/testes/ordem.test.mjs" > "$T/oi.mjs"; INDICE="$T/indice-op.ts" $N "$T/oi.mjs" > "$T/oi" 2>&1
echo "== OI do D1, Edge e SQL corrigidos, origem $ORIGEM"; lista "$T/oi"; [ "$(lista "$T/oi" | sed -n 's/^✖ \(OI-..\).*/\1/p' | xargs)" = "OI-04 OI-10 OI-11 OI-14" ] || ok=1; [ "$(lista "$T/oi" | wc -l)" = 15 ] || ok=1
if [ "$ORIGEM" = v30 ]; then sed "/^test(\"OI-01/,\$d; s#new URL(\"../..\", import.meta.url).pathname#\"$RZ/\"#" "$RZ/integracao-operacao/testes/ordem.test.mjs" > "$T/vp.mjs"; cat "$RZ/validade-pos-janela/testes/validade.test.mjs" >> "$T/vp.mjs"
  FASE=depois INDICE="$T/indice-op.ts" $N "$T/vp.mjs" > "$T/vp" 2>&1 || ok=1; echo "== VP do D1 (validade até 2 h depois da janela)"; lista "$T/vp"; fi
$PSQL -q -c "create database id"; for f in "$RZ/identificacao-operacao/sql/operacao.sql" "$RZ/correcao-operacao/sql/correcao.sql" "$RZ/identificacao-operacao/testes/laboratorio.sql"; do ap id "$f" || ok=1; done
$PSQL -d id -q -c "create or replace function joana_op.ordem_situacao(p_id text) returns jsonb language sql stable as 'select jsonb_build_object(''codigo'', ordem_id) from joana_op.ordem where ordem_id = p_id'"   # aqui a Central é falsa
(cd "$RZ/identificacao-operacao/testes" && PSQL="$PSQL -d id" $N operacao.test.mjs) > "$T/id" 2>&1 || ok=1; echo "== ID do D8 sobre o SQL corrigido"; lista "$T/id"; for f in vp id; do [ -f "$T/$f" ] && sed -n '/failing tests/,$p' "$T/$f" | cut -c1-300 | head -30; done; [ $ok = 0 ] || grep -m8 -hE '(Error|error):' "$T"/{oi,vp,id} 2>/dev/null | cut -c1-300
[ $ok = 0 ] && echo "regressão: como esperado" || { echo "regressão: DIFERENTE do esperado"; exit 1; }
