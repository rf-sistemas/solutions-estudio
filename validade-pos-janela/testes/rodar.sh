#!/bin/bash
# bash validade-pos-janela/testes/rodar.sh   Node 22, PostgreSQL 16 (ou PGBIN=…/bin de outro), deno. Banco descartável; nada real. ~40 s.
# Banco: a bancada do conjunto (2b9e43f): P-1 (96d00c1) → ritmo → conjunto → operacao.sql, com a leitura da v15 (916b55f). ANTES = Edge v29; DEPOIS = v30.1 + validade.sql. Depois: OI da v29 rodando a v30.1, instalação e volta.
# SO_VP=1: só VP, DEPOIS. CASOS=filtro. S=pasta do SQL e V30=pasta da Edge (mutações).
set -uo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); RZ=$(cd "$AQUI/../.." && pwd); S=${S:-$AQUI/../sql}; export PORTA=${PORTA:-56900}; V=$RZ/protocolo/joana-integral/v18/mcp-estudio; V30=${V30:-${V}-v30}
SC=2b9e43f0e6f1cfb4379ba0b6dbebc5551b2c1dd8; git -C "$RZ" cat-file -e $SC 2>/dev/null || git -C "$RZ" fetch -q origin $SC
Z=$(mktemp -d); chmod 755 "$Z"; git -C "$RZ" archive $SC conjunto-p1-ritmo | tar -x -C "$Z"; sed -i "s|^RAIZ_CJ=[^;]*;|RAIZ_CJ=$RZ;|; s|\$RAIZ_CJ/conjunto-p1-ritmo/sql|$Z/conjunto-p1-ritmo/sql|" "$Z/conjunto-p1-ritmo/testes/base.sh"
source "$Z/conjunto-p1-ritmo/testes/base.sh" > /dev/null; set +e; VP=$AQUI/.vp.$$.test.mjs; trap 'rm -f "$VP"; parar_pg; rm -rf "$T" "$X" "$Y" "$Z"' EXIT
echo 'export { arquivos, passkey, deleg };' >> "$X/apoio.mjs"; $PSQL -q -c "create database op template antes"; ap op "$FONTE/supabase/pts_hml_v15_leitura_mcp.sql" && ap op "$CJ/conjunto.sql" && ap op "$RZ/identificacao-operacao/sql/operacao.sql" || exit 1
$PSQL -q -c "create database op_v template op"; ap op_v "$S/validade.sql" || exit 1
sed '/^test("OI-01/,$d' "$RZ/integracao-operacao/testes/ordem.test.mjs" | sed 's|molde ?? "op"|molde ?? process.env.MOLDE_OP ?? "op"|' > "$VP"; grep -q 'process.env.MOLDE_OP' "$VP" || exit 1; cat "$AQUI/validade.test.mjs" >> "$VP"
# a bancada sorteia portas na faixa de saída do sistema (32768 em diante), o que às vezes derruba a partida; nas cópias, o sorteio fica abaixo dela
PT='s/30000 + Math.floor(Math.random() \* 25000)/12000 + Math.floor(Math.random() * 20000)/'; sed -i "$PT" "$VP"; grep -q "porta = 12000" "$VP" || exit 1
N="node --test --experimental-strip-types --no-warnings --test-reporter=spec"; ok=0; pids=()
if [ -z "${SO_VP:-}" ]; then FASE=antes INDICE=${V}-v29/index.ts MOLDE_OP=op $N ${CASOS:+--test-name-pattern="$CASOS"} "$VP" > "$T/a" 2>&1 & pids+=($!); fi
FASE=depois V30=$V30 INDICE=${INDICE_V30:-$V30/index.ts} MOLDE_OP=op_v $N ${CASOS:+--test-name-pattern="$CASOS"} "$VP" > "$T/d" 2>&1 & pids+=($!)
for p in "${pids[@]}"; do wait $p || ok=1; done
for f in a d; do [ -f "$T/$f" ] || continue; echo "== $( [ $f = a ] && echo 'ANTES (v29, banco sem o validade.sql)' || echo 'DEPOIS (v30.1 + validade.sql)')"; sed '/failing tests/,$d' "$T/$f" | grep -E '^(✔|✖) |^VP-' | sed -E 's/ \([0-9.]+ms\)//'; done
if [ -z "${SO_VP:-}" ]; then
  echo "== regressão: suíte OI da v29 rodando a v30.1, com validade.sql no banco"
  sed -e "$PT" -e 's|molde ?? "op"|molde ?? "op_v"|' "$RZ/integracao-operacao/testes/ordem.test.mjs" > "$AQUI/.oi.$$.test.mjs"; INDICE=$V30/index.ts $N "$AQUI/.oi.$$.test.mjs" > "$T/o" 2>&1; ro=$?; rm -f "$AQUI/.oi.$$.test.mjs"
  sed '/failing tests/,$d' "$T/o" | grep -E '^(✔|✖) ' | sed -E 's/ \([0-9.]+ms\)//' | cut -c1-110; [ $ro = 0 ] || ok=1
fi
if [ -z "${SEM_INSTALAR:-}" ]; then echo "== instalar e voltar"
  foto() { $PSQL -d $1 -At -f "$AQUI/foto.sql"; }
  recusa() { # nome, preparo, motivo esperado: tem de parar por esse motivo e deixar o banco como estava
    $PSQL -q -c "create database r_$1 template ${4:-op}"; $PSQL -d r_$1 -q -c "$2" > /dev/null; local a=$(foto r_$1); $PSQL -d r_$1 -q -v ON_ERROR_STOP=1 -f "$S/validade.sql" > "$T/r" 2>&1
    grep -q "$3" "$T/r" && [ "$a" = "$(foto r_$1)" ] && echo "✔ IN $1: recusado, nada mudou" || { echo "✖ IN $1: $(head -2 "$T/r")"; ok=1; }; }
  recusa sem_p1 "drop trigger guarda_conclusao_p1 on pts_hml.ordem_atividade; drop function pts_hml.d1_conclusao_guarda()" "PARAR: falta a P-1"
  recusa p1_desligada "alter table pts_hml.ordem_atividade disable trigger guarda_conclusao_p1" "PARAR: falta a P-1"
  recusa p1_trocada "create or replace function pts_hml.d1_conclusao_guarda() returns trigger language plpgsql as \$\$ begin return new; end \$\$" "PARAR: falta a P-1"
  recusa repetida "select 1" "PARAR: já instalada" op_v
  f1=$(foto op); f2=$(foto op_v); ap op_v "$S/validade_volta.sql"; f3=$(foto op_v); echo "foto sem=$f1 com=$f2 depois_da_volta=$f3"
  [ "$f1" = "$f3" ] && [ "$f1" != "$f2" ] && echo "✔ IN volta: banco idêntico ao de antes" || { echo "✖ IN volta: DIFERENTE"; ok=1; }
fi
for f in a d o; do [ ! -f "$T/$f" ] || sed -n '/failing tests/,$p' "$T/$f"; done | grep -E '^✖|Error|expected|actual|\.mjs:' | cut -c1-300 | head -30
exit $ok
