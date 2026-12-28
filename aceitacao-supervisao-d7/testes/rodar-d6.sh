#!/bin/bash
# D7 · os mesmos casos contra a solução publicada do D6, na bancada dele, lida do git pelo SHA (nada do D6 é alterado). PostgreSQL 16 DESCARTÁVEL, só socket local; nada alcança o HML nem a rede.
# Uso: [D6_SHA=ce5a445] [D7_D2=1] [MODO=d6|ausente] [SO=SA-06] SOLUTIONS_TESTS=<clone de rf-sistemas/solutions-tests> bash aceitacao-supervisao-d7/testes/rodar-d6.sh
#   D7_D2=1: com o D2 habilitado para receber trabalho. Sem isso: v24 sem o D2, como o HML em 28/12.
A7=$(cd "$(dirname "$0")/.." && pwd); R7=$(cd "$A7/.." && pwd); D6_SHA=${D6_SHA:-ce5a445}; export MODO=${MODO:-d6} PARTES=${PARTES:-4} D7_D2=${D7_D2:-0} PORTA=${PORTA:-$((56460 + ${D7_D2:-0}))}
git -C "$R7" cat-file -e "$D6_SHA^{commit}" 2>/dev/null || git -C "$R7" fetch -q origin claude/d6-supervisao-joana
W7=$(mktemp -d); chmod 755 "$W7"; git -C "$R7" worktree add -q --detach "$W7/d6" "$D6_SHA" || exit 1
source "$W7/d6/supervisao-joana-d6/testes/base.sh" || exit 1; set +eu +o pipefail; fim7() { limpar_sup; git -C "$R7" worktree remove --force "$W7/d6" 2>/dev/null; rm -rf "$W7"; }; trap fim7 EXIT
LAB=ac15bc867f98bb1830fc521b2c9f727d7e6c1f94; git -C "$R7" cat-file -e $LAB^{commit} 2>/dev/null || git -C "$R7" fetch -q origin claude/d8-continuidade-200
# ciclos da Central como no HML (prazos por agente e parada do D3), da cópia que o D8 leu; o d1_vencida_ciclo da bancada já é o do HML
git -C "$R7" show $LAB:retomada-automatica-d8/testes/centrais-hml.sql | awk '/function pts_hml.d1_vencida_ciclo/{p=1} !p{print} /^end \$f\$;/{p=0}' > "$X/d7_hml.sql"
cat >> "$X/d7_hml.sql" <<'S'
do $x$ begin execute replace(pg_get_functiondef('pts_hml.central_ciclo()'::regprocedure), '''sem sessão em '' || prazo ||', '''sem sessão em '' || pts_hml._prazo_agente(r.para, ''prazo_sessao_min'', prazo) ||'); end $x$;
S
chmod a+r "$X/d7_hml.sql"; for m in d2_antes:d7_sem d2:d7_com; do $PSQL -q -c "create database ${m##*:} template ${m%%:*}"; ap2 ${m##*:} "$X/d7_hml.sql"; done
echo "D6 $D6_SHA; D2 $([ "$D7_D2" = 1 ] && echo habilitado || echo 'desligado, como o HML'); Central x HML (28/12): $($PSQL -d d7_com -qtAc "select string_agg(proname || ' ' || case when m in (md5(prosrc), md5(regexp_replace(prosrc, E'\\n *--[^\\n]*', '', 'g'))) then 'igual' else 'DIFERENTE' end, ', ' order by proname) from pg_proc join (values ('central_ciclo','b847cf5afd2130c341496296dbf256da'),('_fase','36ee2a61dab8915d009f82676f3a588f'),('d3_parada_ciclo','b36ddc5d04d1749ffa31d0449cc994c4'),('d1_vencida_ciclo','97df79ea0c18f4ed2b52cd752974d6fd'),('jd_rodada','6fa029944d6409bebf6034048eac31fb'),('_central_saldo','55d748288a59c9fe4b5c1a1fdf3c9537')) v(n, m) on n = proname where pronamespace = 'pts_hml'::regnamespace")"
T7=$W7/t; mkdir "$T7"; cp "$A7"/testes/*.mjs "$T7/"; cp "$T7/bancada-d6.mjs" "$T7/apoio-continuidade.mjs"; echo 'export { psqlAvulso } from "./apoio-continuidade.mjs";' > "$T7/.lab.mjs"
export D6_SQL=$W7/d6/supervisao-joana-d6/sql ADAPTADOR=$T7/adaptador-d6.mjs D7_LIMITES=${D7_LIMITES:-$A7/limites.json}; [ "$D7_D2" = 1 ] || export FUNCAO=$FUNCAO_S24 FUNCAO_RN=$FUNCAO_S24
for a in ${ARQUIVOS:-aceitacao}; do ps7=(); for ((k = 0; k < PARTES; k++)); do PARTE=$k node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec "$T7/$a.test.mjs" > "$W7/s$a$k" 2>&1 & ps7+=($!); done; for x in "${ps7[@]}"; do wait "$x"; done; done
for f in "$W7"/s*; do sed '/failing tests/,$d' "$f"; done | grep -E '^(✔|✖) (SA|DF|RC)-' > "$W7/r"
for f in "$W7"/s*; do sed -n '/failing tests/,$p' "$f"; done | awk '/^✖ (SA|DF|RC)-/{n=$2" "$3} /(AssertionError|Error|TypeError)[^:]*: /&&n{sub(/^ */,""); print "    " n " " substr($0,1,400); n=""}' > "$W7/m"
sed 's/ ([0-9.]*ms)//' "$W7/r" | sort -k2 | while read -r x; do echo "$x"; i=$(echo "$x" | awk '{print $2" "$3}'); case $x in ✖*) grep -F "    $i " "$W7/m" | head -1 | sed "s/$i //; s/AssertionError \[ERR_ASSERTION\]: //; s/^ */      motivo: /";; esac; done
grep -hE "^## (FOTO|LINHA)" "$W7"/s* 2>/dev/null | sort
n=$(grep -c '^✔' "$W7/r"); f=$(grep -c '^✖' "$W7/r"); echo "MODO=$MODO D7_D2=$D7_D2: $n aprovados, $f reprovados"; [ $((n + f)) -gt 0 ] || { head -40 "$W7"/s*0; exit 1; }; [ -n "${CRU:-}" ] && head -c 4000 "$W7"/s*0; [ "$f" = 0 ]
