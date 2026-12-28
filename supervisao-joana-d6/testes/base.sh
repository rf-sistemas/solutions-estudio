#!/bin/bash
# LABORATÓRIO (PG16 descartável, só socket local; nada alcança o real). SOLUTIONS_TESTS=<clone privado de rf-sistemas/solutions-tests>
# Apoio de testes: a bancada do D2 (87ce8d0). Banco: o espelho do HML do D8 (b66906f) com os dados fictícios da bancada e as peças instaladas até 28/12 (d1496651), montado como na prova conjunta do D4 (95bb651);
#   a lista de md5 do D4 e a daqui conferem as funções do caminho com o HML. Uma diferente = PARA. Nada privado é gravado neste repositório, que é público.
# Função: v30 publicada (cópia do D4) → C1–C3 → vínculo do D4 → supervisão. Bancos: s_v30 = HML + supervisão · s_tudo = HML + conjunto da autonomia do D4 (78efead, o pacote único: C1–C3, contorno, ordem de outra via, 429 do D3, liberação por sistema, uma sessão por ordem, vínculo) + supervisão (b_* = os mesmos sem ela)
# D4_REF=<commit> troca a versão do D4
AQS=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); SUP=$(cd "$AQS/.." && pwd); RGS=$(git -C "$AQS" rev-parse --show-toplevel); SHA_D2=87ce8d0 PEC=d1496651 ESP=b66906f C1C3=${C1C3:-78efead} D4_REF=${D4_REF:-95bb651} CAD=ebcb953
export SOLUTIONS_TESTS=${SOLUTIONS_TESTS:-$(dirname "$RGS")/solutions-tests}
for s in $SHA_D2 $PEC $D4_REF; do git -C "$RGS" cat-file -e $s^{commit} 2>/dev/null || { echo "FALTA o commit $s: git fetch origin (todos os ramos, histórico inteiro)"; exit 1; }; done
for s in $ESP $C1C3 $CAD; do git -C "$SOLUTIONS_TESTS" cat-file -e $s^{commit} 2>/dev/null || { echo "FALTA o commit $s em SOLUTIONS_TESTS"; exit 1; }; done
BS=$(mktemp -d); chmod 755 "$BS"; git -C "$RGS" worktree add -q --detach "$BS/d2" $SHA_D2 || exit 1
source "$BS/d2/integracao-d2/testes/base.sh"
limpar_sup() { parar_pg; rm -rf "$T" "$X" "$RC" "$BX"; for w in "$WT" "$BD/jr" "$BS/d2"; do git -C "$RGS" worktree remove --force "$w" 2>/dev/null; done; rm -rf "$BD" "$BS"; }; trap limpar_sup EXIT
export Y=$BS/y PASTAS=$BS/f; mkdir "$Y" "$BS/d4" "$BS/pec" "$BS/d1" "$PASTAS"; git -C "$RGS" archive $D4_REF duas-joanas-d4 continuidade-d4/sql | tar -x -C "$BS/d4"; git -C "$RGS" archive $PEC integracao-d2 joana-classificacao/sql integridade-missao-d2/sql joana-orcamento/sql material-d4/sql | tar -x -C "$BS/pec"
git -C "$SOLUTIONS_TESTS" archive $C1C3 homologacao/od016/joana-coordenadora-20261228 | tar -x -C "$BS/d1" --strip-components=3; for f in base espelho; do git -C "$SOLUTIONS_TESTS" show $ESP:canal-d8/fontes-hml/$f.sql > "$Y/$f.sql"; done
DJ=$BS/d4/duas-joanas-d4; ap() { $PSQL -1 -d "$1" -q -v ON_ERROR_STOP=1 < "$2" > /dev/null 2> "$Y/erro" || { echo "FALHA $1 $(basename "$2"): $(grep -m2 -E 'ERROR|PARAR' "$Y/erro")"; exit 1; }; }
# banco
i=0; for f in integracao-d2/sql/d2_integracao joana-classificacao/sql/enc_neutro integridade-missao-d2/sql/instalar joana-orcamento/sql/instalar material-d4/sql/material integracao-d2/testes/hml-tarde; do sed '/^begin;$/d;/^commit;$/d' "$BS/pec/$f.sql" > "$Y/p$i.sql"; i=$((i+1)); done
python3 -I -c 'import json,sys; print("set check_function_bodies = off;"); [print(v["def"].rstrip() + ";") for v in json.load(sys.stdin).values()]' < "$BS/pec/integracao-d2/sql/base/funcoes-hml.json" > "$Y/base15.sql"
$PSQL -q -c "create database b_v30"; $PSQL -d b_v30 -q -v DBNAME=b_v30 < "$Y/base.sql" > /dev/null 2>&1; $PSQL -d b_v30 -q < "$Y/espelho.sql" > /dev/null 2>&1
"${PGDUMP:-/usr/lib/postgresql/16/bin/pg_dump}" ${PSQL#* -X} --data-only --disable-triggers -d d2_antes -n public -n estudio_joana -n joana_memoria -n pts_hml -n auth -n vault -n cron -T joana_memoria.ensaio_api -T joana_memoria.ensaio_api_id_seq > "$Y/dados.sql" 2> /dev/null; ap b_v30 "$Y/dados.sql"
{ echo "create table if not exists net.fila (id bigserial primary key, url text, body jsonb, headers jsonb, feito boolean not null default false);"; $PSQL -d d2_antes -tA -c "select pg_get_functiondef('net.http_post(text,jsonb,jsonb,jsonb,integer)'::regprocedure) || ';'"; } > "$Y/net.sql"; ap b_v30 "$Y/net.sql"
for f in "$BS/d4/continuidade-d4/sql/isolamento.sql" "$Y/p5.sql" "$Y/base15.sql" "$Y"/p[0-4].sql; do ap b_v30 "$f"; done
$PSQL -d b_v30 -tA -c "select n.nspname || '.' || p.proname || ' ' || left(md5(p.prosrc), 8) from pg_proc p join pg_namespace n on n.oid = p.pronamespace" > "$Y/tem"; cat "$DJ/testes/md5-hml-28-12.txt" "$AQS/md5-hml-28-12.txt" | grep -v '^#' | sort -u > "$Y/md5"
d=$(grep -vxF -f "$Y/tem" "$Y/md5" || true); [ -z "$d" ] || { echo "PARAR: a bancada difere do HML em: $d"; exit 1; }
$PSQL -d d2_antes -tA -c "select pg_get_functiondef('pts_hml.d1_chave_renato()'::regprocedure) || ';'" > "$Y/chave.sql"; ap b_v30 "$BS/d1/bancada/hml-28-12-texto.sql"; ap b_v30 "$Y/chave.sql"   # a passkey fictícia da bancada
$PSQL -q -c "create database b_tudo template b_v30"; echo "delete from public.projetos p where id in ('mr', 'sol', 'teste') and not exists (select 1 from public.demandas d where d.projeto = p.id);" | cat - "$BS/d1/bancada/projetos.sql" > "$Y/proj.sql"
PK=$BS/d1/pacote; for f in instalar ligar; do sed '/^begin;$/d;/^commit;$/d' "$PK/$f.sql" > "$Y/pk_$f.sql"; done; cp "$PK/ligar-contorno.sql" "$X/pk_ligar-contorno.sql"; cp "$PK/volta.sql" "$X/pk_volta.sql"; cp "$BS/d1/testes/foto.sql" "$X/pk_foto.sql"
for f in "$Y/proj.sql" "$Y/pk_instalar.sql" "$Y/pk_ligar.sql"; do ap b_tudo "$f"; done
for f in 1_instalar 2_cadastrar; do git -C "$SOLUTIONS_TESTS" show $CAD:cadastro-d4-d8/sql/$f.sql > "$X/cad_$f.sql"; done; chmod a+r "$X"/cad_*   # cadastro de D4 a D8: a SA-36 o instala por cima do conjunto
for m in v30 tudo; do $PSQL -q -c "create database s_$m template b_$m"; $PSQL -d s_$m -q -v ON_ERROR_STOP=1 -f "$SUP/sql/supervisao.sql" > /dev/null || exit 1; done
# função
export ENC_D6=$SUP/funcao/encaixar.mjs ENC_D4=$DJ/funcao/encaixar.mjs ENC_D1=$BS/d1/funcao/encaixar.mjs; cp -r "$DJ/evidencias/funcao-v30" "$PASTAS/v30"
for e in "$ENC_D1:v30:c13" "$ENC_D4:v30:vinc" "$ENC_D4:c13:c13vinc" "$ENC_D6:v30:s_v30" "$ENC_D6:c13vinc:s_tudo"; do IFS=: read -r q a b <<< "$e"; node "$q" "$PASTAS/$a" "$PASTAS/$b" > /dev/null || { echo "FALHA: encaixe $b"; exit 1; }; done; ln -s "$FONTE" "$PASTAS/fonte" 2>/dev/null; ln -s "$FONTE" "$BS/fonte" 2>/dev/null
for f in "$SUP"/sql/*.sql; do cp "$f" "$X/sup_$(basename "$f")"; done; for f in d2_integracao d2_integracao_volta ligar desligar conferir; do cp "$BS/pec/integracao-d2/sql/$f.sql" "$X/d2_$f.sql"; done; chmod -R a+rX "$X" "$BD" "$BS"
usar() { export MOLDE_S=s_$1 FUNCAO="file://$PASTAS/s_$1/"; export FUNCAO_RN=$FUNCAO; }   # usar v30 | usar tudo
export AQS SUP BD BS DJ X AD2="$BS/d2/integracao-d2/testes"; usar v30
