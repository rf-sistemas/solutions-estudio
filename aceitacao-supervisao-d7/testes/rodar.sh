#!/bin/bash
# D7 · aceitação da supervisão do D6. PostgreSQL 16 DESCARTÁVEL, só socket local; nada alcança o HML nem a rede. A Central vem do laboratório do D8 (ac15bc8), lido do git sem alterar.
# Uso: MODO=ausente|gabarito|defeitos|d6 [ADAPTADOR=/caminho/adaptador.mjs] [SO=SA-06] bash aceitacao-supervisao-d7/testes/rodar.sh
A=$(cd "$(dirname "$0")/.." && pwd); R=$(cd "$A/.." && pwd); LAB=ac15bc867f98bb1830fc521b2c9f727d7e6c1f94; export MODO=${MODO:-ausente} PORTA=${PORTA:-56447} PARTES=${PARTES:-4}
[ "$MODO" != d6 ] || [ -f "${ADAPTADOR:-}" ] || { echo "falta ADAPTADOR=<arquivo do D6>"; exit 2; }
[ -z "${ADAPTADOR:-}" ] || export ADAPTADOR=$(realpath "$ADAPTADOR")
git -C "$R" cat-file -e $LAB^{commit} 2>/dev/null || git -C "$R" fetch -q origin claude/d8-continuidade-200
W=$(mktemp -d); git -C "$R" worktree add -q --detach "$W/c" $LAB || exit 1
fim() { git -C "$R" worktree remove --force "$W/c" 2>/dev/null; rm -rf "$W"; }
cd "$W/c"; source coordenacao-d4/testes/conjunto/base.sh; set +eu +o pipefail; D=$(trap -p EXIT | sed "s/^trap -- '//; s/' EXIT$//"); trap "cd /; $D; fim" EXIT
D8=retomada-automatica-d8 JD=janelas-delegadas-d4
for c in 3ff0307 e085645; do git cat-file -e $c^{commit} 2>/dev/null || git fetch -q origin claude/d1-despertar-joana; done; git cat-file -e ecd1db1^{commit} 2>/dev/null || git fetch -q origin claude/d4-janelas-delegadas; git cat-file -e 3a314c8^{commit} 2>/dev/null || git fetch -q origin main
git show 3ff0307:supabase/prova/prova_eventos_v02.sql > "$TMP/v02.sql"; git show e085645:protocolo/despertar-joana/sql/despertar_joana_v03.sql > "$TMP/v03.sql"; git show e085645:protocolo/despertar-joana/funcao/nucleo.ts > "$TMP/n0.ts"
node $D8/edge/encaixar-retomada.mjs "$TMP/n0.ts" "$TMP/nucleo.ts" || exit 1; mkdir "$TMP/jd" "$TMP/t"; git archive ecd1db1 $JD/sql $JD/cliente | tar -x -C "$TMP/jd"; git show 3a314c8:joana-estudio-d4/testes/apoio/assinar.mjs > "$TMP/assinar.mjs"; chmod -R a+rX "$TMP"/*.sql "$TMP"/*.ts "$TMP/jd"
$PSQL -q -c "create database d7molde template junto"; ap d7molde "$TMP/v02.sql" "$TMP/v03.sql" $D8/testes/base.sql "$TMP/jd/$JD/sql/janelas_delegadas.sql" "$TMP/jd/$JD/sql/ligar.sql" $D8/sql/retomada.sql $D8/testes/centrais-hml.sql
# a central_ciclo do laboratório do D8 difere da do HML só no texto da retomada; aqui fica igual
$PSQL -d d7molde -q -c "do \$x\$ begin execute replace(pg_get_functiondef('pts_hml.central_ciclo()'::regprocedure), '''sem sessão em '' || prazo ||', '''sem sessão em '' || pts_hml._prazo_agente(r.para, ''prazo_sessao_min'', prazo) ||'); end \$x\$"
# prazos lidos no HML em 27/12, só leitura
$PSQL -d d7molde -q -c "insert into pts_hml.config (chave, valor) values ('vigia_universal_min', '{\"sem_recebida\": 5, \"recado_parado\": 30, \"pendente_sem_canal\": 30}'), ('central_prazo_sessao_min', '20') on conflict (chave) do update set valor = excluded.valor"
echo "Central do laboratório x HML: $(q d7molde "select string_agg(proname || ' ' || case when m in (md5(prosrc), md5(regexp_replace(prosrc, E'\\n *--[^\\n]*', '', 'g'))) then 'igual' else 'DIFERENTE' end, ', ' order by proname) from pg_proc join (values ('central_ciclo','b847cf5afd2130c341496296dbf256da'),('_fase','36ee2a61dab8915d009f82676f3a588f'),('d3_parada_ciclo','b36ddc5d04d1749ffa31d0449cc994c4'),('d1_vencida_ciclo','046a2d3ff411395db3359f65c23c8a03'),('jd_rodada','6fa029944d6409bebf6034048eac31fb'),('_central_saldo','55d748288a59c9fe4b5c1a1fdf3c9537')) v(n, m) on n = proname where pronamespace = 'pts_hml'::regnamespace")"
cp $D8/testes/{lab,apoio-continuidade}.mjs $D8/testes/d5/ap.mjs "$A"/testes/*.mjs "$TMP/t/"; cp "$TMP/t/lab.mjs" "$TMP/t/.lab.mjs"
export D8_NUCLEO=$TMP/nucleo.ts D8_PASTA=$PWD/$D8/sql D4_PSQL="$PSQL" D5_ASSINAR=$TMP/assinar.mjs D5_CLIENTE=$TMP/jd/$JD/cliente/delegacao.mjs D8_SESSAO=1 MOLDE=d7molde D7_LIMITES=${D7_LIMITES:-$A/limites.json}
ps=(); for ((k = 0; k < PARTES; k++)); do PARTE=$k node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec "$TMP/t/aceitacao.test.mjs" > "$TMP/s$k" 2>&1 & ps+=($!); done; for x in "${ps[@]}"; do wait $x; done
for ((k = 0; k < PARTES; k++)); do awk '/failing tests/{exit} /^(✔|✖) (SA|DF)-/{print} /^  *(AssertionError|Error|TypeError).*: /{sub(/^ */, "    → "); print}' "$TMP/s$k"; done > "$TMP/r"
for ((k = 0; k < PARTES; k++)); do sed -n '/failing tests/,$p' "$TMP/s$k"; done | awk '/^✖ (SA|DF)-/{n=$2" "$3} /(AssertionError|Error|TypeError)[^:]*: /&&n{sub(/^ */,""); print "    " n " " substr($0,1,260); n=""}' > "$TMP/m"
grep -E '^(✔|✖)' "$TMP/r" | sed 's/ ([0-9.]*ms)//' | sort -k2 | while read -r x; do echo "$x"; i=$(echo "$x" | awk '{print $2" "$3}'); case $x in ✖*) grep -F "    $i " "$TMP/m" | head -1 | sed "s/$i //; s/AssertionError \[ERR_ASSERTION\]: //; s/^ */      motivo: /";; esac; done
grep -h "^## FOTO" "$TMP"/s? 2>/dev/null | sort
n=$(grep -c '^✔' "$TMP/r"); f=$(grep -c '^✖' "$TMP/r"); echo "MODO=$MODO: $n aprovados, $f reprovados"; [ $((n + f)) -gt 0 ] || { head -40 "$TMP/s0"; exit 1; }; [ "$f" = 0 ]
