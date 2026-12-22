#!/bin/bash
# D4 · CA-1, CA-2, CA-3, estados separados e aprovação técnica — testes, reversão e contraprovas em Postgres 16 descartável. Uso (raiz): bash decisao-segura-d4/testes/rodar.sh [--sem-mutacoes]
cd "$(dirname "$0")/../.."; source decisao-segura-d4/testes/base.sh
ok() { [ "$2" = "$3" ] && echo "✔ $1" || { echo "✖ $1: esperado '$3', obtido '$2'"; exit 1; }; }
export D4_APP_D8=$TMP/app; mkdir -p $D4_APP_D8; for f in index.html estilo.css; do git show e355cfe:estudio-integrado/sol20-botao-01/app-ficticio/$f > $D4_APP_D8/$f; done; chmod -R a+rX $D4_APP_D8
# a tela do D7, como está no commit dele: só leitura, para provar o encaixe
export D7_TELA=$TMP/d7/assinatura-maestro; mkdir -p $TMP/d7; git archive f1644d3 assinatura-maestro | tar -x -C $TMP/d7; chmod -R a+rX $TMP/d7
# o conferidor de custódia é de outro dono: a correção do RT-4 é uma proposta e só existe nesta cópia temporária
P=$TMP/proposta; mkdir -p $P; cp -r custodia decisao-segura-d4 $P/; (cd $P && patch -s -p1 < decisao-segura-d4/proposta-conferidor/conferir.patch) || exit 1; export D4_CONFERIDOR=$P/custodia/conferir.mjs D4_DIR=$PWD/decisao-segura-d4; chmod -R a+rX $P
# contraprova: na Central de antes, a rota por número aprova sem conteúdo e publica depois de entrega nova (CA-1 e CA-2 do D3)
MOLDE=ds_hoje node --test --test-reporter=spec $Q/testes/antes.test.mjs | grep -E '^(✔|✖)' | sed -E 's/ \([0-9.]+ms\)$//'; [ ${PIPESTATUS[0]} = 0 ] || exit 1
novo ds_antigo ds_antes_aprovada; ap ds_antigo $Q/sql/d4_decisao_segura.sql; novo ds_antiga_publicada ds_antes_publicada; ap ds_antiga_publicada $Q/sql/d4_decisao_segura.sql
# doze grupos ao mesmo tempo; cada teste tem o próprio banco
i=0; ps=(); for g in 'decisao:R|A[1-4]|D' 'decisao:A[5-7]|C[1-2]|J' 'decisao:C[3-7]|V[1-3] |P' 'decisao:V[4-9] |V10|T' 'estados:.' 'tecnica:.' 'retirada:N' 'retirada:I|S' 'retirada:Q' 'tela-d7:.' 'correcoes:G[1-6] ' 'correcoes:G[7-9] |G1[0-2]|W'; do node --test --test-reporter=spec --test-name-pattern="^(${g#*:})" $Q/testes/${g%%:*}.test.mjs > $TMP/g$i.txt 2>&1 & ps+=($!); i=$((i+1)); done
a=0; for p in ${ps[@]}; do wait $p || a=1; done
cat $TMP/g*.txt | sed -n '/failing tests/,/^ℹ/!p' | grep -E '^(✔|✖|  +(Assertion|Error|\[))' | sed -E 's/ \([0-9.]+ms\)$//'; [ $a = 0 ] || grep -hA12 'failing tests' $TMP/g*.txt
echo "testes: $(cat $TMP/g*.txt | awk '/^ℹ pass/{p+=$3}/^ℹ fail/{f+=$3}END{print p" passaram, "f" falharam"}') (os arquivos têm $(cat $Q/testes/{decisao,estados,tecnica,retirada,tela-d7,correcoes}.test.mjs | grep -c '^test('))"
# portão do D3 (cbf91c9), arquivos dele sem mudança: com o conferidor oficial só o RT-4 pode faltar; com a proposta, nada
rt() { node --test --test-reporter=spec "$@" 2>&1 | sed '/failing tests/,$d' | grep -E '^(✔|✖|(iniciar|desistir|novo_ajuste): )' | sed -E 's/ \([0-9.]+ms\)$//'; }; G=$Q/testes/portao-d3
rt $G/portao-rt.test.mjs > $TMP/p1 & D4_DIR=$P/decisao-segura-d4 SUFIXO=_p rt $P/$G/portao-rt.test.mjs > $TMP/p2 & rt $G/pts-contrato-novo.test.mjs > $TMP/p3 & wait %1 %2 %3 2>/dev/null; wait
for t in iniciar desistir novo_ajuste; do TIPO=$t rt $G/disputa-entrega.test.mjs > $TMP/p4$t & done; wait
echo "== portão do D3, conferidor oficial"; cat $TMP/p1; echo "== portão do D3, com a proposta do RT-4 aplicada numa cópia"; cat $TMP/p2; echo "== PTS e disputas do D3"; cat $TMP/p3 $TMP/p4*
ok "D3-1 com o conferidor oficial, 10 de 11, e o que falta é o RT-4" "$(grep -c ✔ $TMP/p1) $(grep ✖ $TMP/p1 | cut -c1-8)" "10 ✖ RT-4"; ok "D3-2 com a proposta, 11 de 11" "$(grep -c ✔ $TMP/p2)" 11; ok "D3-3 PTS 5 de 5 e disputas 3 de 3" "$(cat $TMP/p3 $TMP/p4* | grep -c ✔)" 8
# reversão
cat_() { $PSQL -d $1 -At -c "select n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') '||md5(pg_get_functiondef(p.oid))||' '||coalesce(p.proacl::text,'-') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('pts_hml','public') order by 1"
  $PSQL -d $1 -At -c "select tgrelid::regclass||' '||tgname||' '||md5(pg_get_triggerdef(oid)) from pg_trigger where not tgisinternal order by 1"
  $PSQL -d $1 -At -c "select table_name||'.'||column_name||' '||data_type from information_schema.columns where table_schema='pts_hml' order by 1"; }
dados() { $PSQL -d $1 -At -c "select md5(coalesce((select string_agg(o::text,'|' order by id) from pts_hml.ordens o),'')||coalesce((select string_agg(x::text,'|' order by id) from pts_hml.ordem_atividade x),'')||coalesce((select string_agg(x::text,'|' order by tarefa, seq) from pts_hml.eventos x),'')||coalesce((select string_agg(concat_ws(',',id,tarefa,motivo,decisao,por,decidido_em),'|' order by id) from pts_hml.decisoes x),''))"; }
novo ds_volta ds_antes_aprovada; c0=$(cat_ ds_volta | md5sum); d0=$(dados ds_volta)
ap ds_volta $Q/sql/d4_decisao_segura.sql $Q/sql/d4_decisao_segura.sql; ok "REV-1 aplicar duas vezes não altera ordens, eventos nem decisões" "$(dados ds_volta)" "$d0"
ap ds_volta $Q/sql/d4_decisao_segura_volta.sql; ok "REV-2 a volta devolve funções, permissões, gatilhos e colunas idênticos (S20-1 e S20-2 preservados)" "$(cat_ ds_volta | md5sum)" "$c0"; ok "REV-3 e os dados" "$(dados ds_volta)" "$d0"
ap ds_volta $Q/sql/d4_decisao_segura_volta.sql; ok "REV-4 volta repetida é inofensiva" "$(cat_ ds_volta | md5sum)" "$c0"
if [ $a = 0 ]; then novo ds_volta2 t_v3; d2=$(dados ds_volta2); ap ds_volta2 $Q/sql/d4_decisao_segura_volta.sql
  ok "REV-5 com decisões já registradas, a volta guarda as provas (colunas, apresentações e invalidações) e os dados" "$(dados ds_volta2) $($PSQL -d ds_volta2 -At -c "select count(*) from pts_hml.decisoes where conteudo is not null") $($PSQL -d ds_volta2 -At -c "select (select count(*) from pts_hml.d4_apresentacoes) > 0, (select count(*) from pts_hml.d4_invalidacoes)")" "$d2 3 t|1"
  ok "REV-6 e a tarefa que voltou ao ciclo continua íntegra na conferência" "$($PSQL -d ds_volta2 -At -c "select distinct pts_hml.conferir_cadeia(id)->>'transicoes_ok' from pts_hml.tarefas where estado = 'publicacao_autorizada'")" true
  ap ds_volta2 $Q/sql/d4_decisao_segura.sql; ok "REV-7 reaplicar depois da volta retoma as provas" "$($PSQL -d ds_volta2 -At -c "select count(*) from pts_hml.decisoes where conteudo is not null")" 3
  ok "REV-8 a volta não rebaixa nem promove: quem estava autorizada continua autorizada, com a leitura oficial de volta" "$($PSQL -d ds_volta2 -At -c "select pts_hml.d4_publicacao(id)->>'estado' from pts_hml.tarefas where estado = 'publicacao_autorizada'")" publicacao_autorizada
  novo ds_volta3 t_e1; d3=$(dados ds_volta3); ap ds_volta3 $Q/sql/d4_decisao_segura_volta.sql $Q/sql/d4_decisao_segura.sql
  ok "REV-9 publicação comprovada (no main e no site) sobrevive à volta e à reaplicação" "$(dados ds_volta3) $($PSQL -d ds_volta3 -At -c "select pts_hml.d4_publicacao(id)->>'estado', pts_hml.conferir_cadeia(id)->>'transicoes_ok' from pts_hml.tarefas where estado = 'publicada'")" "$d3 publicada|true"
  for t in t_n1 t_n2 t_g5; do novo ds_v_$t $t; d4=$(dados ds_v_$t); ap ds_v_$t $Q/sql/d4_decisao_segura_volta.sql; ok "REV-11 $(case $t in t_n1) echo desistência;; t_n2) echo 'novo ajuste';; *) echo 'interrupção assinada';; esac): a volta guarda o registro assinado, a cadeia segue íntegra e reaplicar o devolve" "$(dados ds_v_$t) $($PSQL -d ds_v_$t -At -c "select bool_and((pts_hml.conferir_cadeia(id)->>'transicoes_ok')::boolean) from pts_hml.tarefas") $(ap ds_v_$t $Q/sql/d4_decisao_segura.sql; $PSQL -d ds_v_$t -At -c "select sum(jsonb_array_length(s->'retiradas') + jsonb_array_length(jsonb_path_query_array(s, '\$.inicios[*] ? (@.decisao != null)'))) from (select public.pts_decisao_d4('situacao', jsonb_build_object('tarefa', id)) s from pts_hml.tarefas) x")" "$d4 t 1"; done
  novo ds_estranha ds_antes_aprovada; $PSQL -d ds_estranha -q -c "$($PSQL -d ds_estranha -At -c "select replace(pg_get_functiondef('pts_hml.decidir(bigint,text,text,text,jsonb)'::regprocedure), 'd.motivo = ''publicacao'' and p_resultado = ''publicada''', 'd.motivo = ''publicacao'' and p_resultado in (''publicada'')')")"; e0=$(cat_ ds_estranha | md5sum)
  $PSQL -d ds_estranha -q -v ON_ERROR_STOP=1 -f $Q/sql/d4_decisao_segura.sql > $TMP/estranha.txt 2>&1 || true; ok "REV-10 se uma função da Central não é a conhecida, nada é aplicado" "$(grep -c 'nada foi aplicado' $TMP/estranha.txt) $(cat_ ds_estranha | md5sum)" "1 $e0"; fi
[ $a = 0 ] || exit 1; [ "${1:-}" = --sem-mutacoes ] || node $Q/testes/mutacoes.mjs
