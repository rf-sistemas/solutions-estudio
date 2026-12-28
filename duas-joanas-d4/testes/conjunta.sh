#!/bin/bash
# SOLUTIONS_TESTS=<clone privado de rf-sistemas/solutions-tests> [FILTRO=^CV-01] bash conjunta.sh    LABORATÓRIO (PG16 descartável). Prova conjunta: C1–C3 do D1 e, por cima, o vínculo do D4.
# Banco: espelho do HML do D8 (b66906f) com os dados fictícios da bancada da continuidade + as peças instaladas no HML até 28/12, lidas do git por commit (D2, classificação, integridade, orçamento, material).
#   testes/md5-hml-28-12.txt confere 48 funções do caminho com o HML; uma diferente = PARA. Nada aqui é dublê do banco.
# Função: v30 publicada → encaixe do D1 (6064457, rev3.1) → encaixe do D4. Simulados: o texto e o plano do modelo, o /fire, o GitHub, a passkey e as sessões dos agentes.
AQT=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); ST=${SOLUTIONS_TESTS:?informe SOLUTIONS_TESTS}; C1C3=${C1C3:-6064457}; ESP=b66906f PEC=d1496651e13d9ce50ee94f8ac57ffbf8a7b3c788
for s in $C1C3 $ESP; do git -C "$ST" cat-file -e $s^{commit} || { echo "FALTA o commit $s em SOLUTIONS_TESTS"; exit 1; }; done
V30=1 source "$AQT/base.sh"; set +e; Y=$X/conj; mkdir "$Y" "$Y/d1"; git -C "$CR" cat-file -e $PEC^{commit} 2>/dev/null || git -C "$CR" fetch -q origin $PEC
for f in base espelho; do git -C "$ST" show $ESP:canal-d8/fontes-hml/$f.sql > "$Y/$f.sql"; done; git -C "$ST" archive $C1C3 homologacao/od016/joana-coordenadora-20261228 | tar -x -C "$Y/d1" --strip-components=3
i=0; for f in integracao-d2/sql/d2_integracao joana-classificacao/sql/enc_neutro integridade-missao-d2/sql/instalar joana-orcamento/sql/instalar material-d4/sql/material integracao-d2/testes/hml-tarde; do git -C "$CR" show $PEC:$f.sql | sed '/^begin;$/d;/^commit;$/d' > "$Y/p$i.sql"; i=$((i+1)); done
git -C "$CR" show $PEC:integracao-d2/sql/base/funcoes-hml.json | python3 -I -c 'import json,sys; print("set check_function_bodies = off;"); [print(v["def"].rstrip() + ";") for v in json.load(sys.stdin).values()]' > "$Y/base15.sql"
ap() { $PSQL -1 -d "$1" -q -v ON_ERROR_STOP=1 < "$2" > /dev/null 2> "$Y/erro" || { echo "FALHA $1 $(basename "$2"): $(grep -m2 -E 'ERROR|PARAR' "$Y/erro")"; exit 1; }; }
$PSQL -q -c "create database hml"; $PSQL -d hml -q -v DBNAME=hml < "$Y/base.sql" > /dev/null 2>&1; $PSQL -d hml -q < "$Y/espelho.sql" > /dev/null 2>&1
"${PGDUMP:-/usr/lib/postgresql/16/bin/pg_dump}" ${PSQL#* -X} --data-only --disable-triggers -d cj_sem -n public -n estudio_joana -n joana_memoria -n pts_hml -n auth -n vault -n cron -T joana_memoria.ensaio_api -T joana_memoria.ensaio_api_id_seq > "$Y/dados.sql" 2> /dev/null; ap hml "$Y/dados.sql"
$PSQL -d cj_sem -tA -c "select pg_get_functiondef('net.http_post(text,jsonb,jsonb,jsonb,integer)'::regprocedure) || ';'" > "$Y/net.sql"; echo "create table if not exists net.fila (id bigserial primary key, url text, body jsonb, headers jsonb, feito boolean not null default false);" | cat - "$Y/net.sql" > "$Y/net2.sql"; ap hml "$Y/net2.sql"
for f in "$X/cont/isolamento.sql" "$Y/p5.sql" "$Y/base15.sql" "$Y"/p[0-4].sql; do ap hml "$f"; done
echo "delete from public.projetos p where id in ('mr', 'sol', 'teste') and not exists (select 1 from public.demandas d where d.projeto = p.id);" | cat - "$Y/d1/bancada/projetos.sql" > "$Y/proj.sql"; ap hml "$Y/proj.sql"   # o cadastro de projetos do HML, como o D1 leu
$PSQL -d hml -tA -c "select n.nspname || '.' || p.proname || ' ' || left(md5(p.prosrc), 8) from pg_proc p join pg_namespace n on n.oid = p.pronamespace" > "$Y/tem"; d=$(grep -v '^#' "$AQT/md5-hml-28-12.txt" | grep -vxF -f "$Y/tem"); [ -z "$d" ] || { echo "PARAR: a bancada difere do HML em: $d"; exit 1; }
echo "bancada igual ao HML de 28/12: $(grep -vc '^#' "$AQT/md5-hml-28-12.txt") funções conferidas por md5"
# ordem de instalação: C1–C3 inteira e, depois, o vínculo. O inverso da função tem de PARAR
$PSQL -q -c "create database conj_c13 template hml"; for f in c1_entendimento c2_c3_coordenacao c1_c3_caminho c1_c3_encaixe_missao; do ap conj_c13 "$Y/d1/sql/$f.sql"; done
$PSQL -q -c "create database conj template conj_c13"; ap conj "$X/vinc/vinculo.sql"; ap conj "$X/vinc/isolamento_lista.sql"; ap conj "$X/vinc/ligar.sql"
F30=$DJ/evidencias/funcao-v30; node "$Y/d1/funcao/encaixar.mjs" "$F30" "$Y/f-c13" > /dev/null && node "$DJ/funcao/encaixar.mjs" "$Y/f-c13" "$Y/f-conj" > /dev/null || { echo "FALHA: encaixe C1–C3 e vínculo"; exit 1; }
node "$Y/d1/funcao/encaixar.mjs" "$BX/f-vinc" "$Y/f-inv" 2>&1 | grep -m1 -o 'PARAR: a função não é a v30 conferida' | sed 's/^/ordem inversa (vínculo antes da C1–C3): /'
chmod -R a+rX "$X"; export FUNCAO=file://$Y/f-conj/ FUNCAO_RN=file://$Y/f-conj/ MOLDE_CJ=conj Y RNT
node --test --test-concurrency=1 --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="${FILTRO:-^CV}" "$DJ/testes/conjunta.test.mjs" > "$Y/saida" 2>&1; [ -n "${CRU:-}" ] && cat "$Y/saida"
sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$Y/saida" | grep -E '^(✔|✖) CV|^·'; f=$(sed '/failing tests:/,$d' "$Y/saida" | grep -c '^✖'); o=$(sed '/failing tests:/,$d' "$Y/saida" | grep -c '^✔ CV'); echo "$o ok, $f falhas"; [ "$f" = 0 ] && [ "$o" -gt 0 ]
