#!/bin/bash
# D4 · CA-1, CA-2, CA-3, estados separados e aprovação técnica — testes, reversão e contraprovas em Postgres 16 descartável. Uso (raiz): bash decisao-segura-d4/testes/rodar.sh [--sem-mutacoes]
cd "$(dirname "$0")/../.."; source decisao-segura-d4/testes/base.sh
ok() { [ "$2" = "$3" ] && echo "✔ $1" || { echo "✖ $1: esperado '$3', obtido '$2'"; exit 1; }; }
export D4_APP_D8=$TMP/app; mkdir -p $D4_APP_D8; for f in index.html estilo.css; do git show e355cfe:estudio-integrado/sol20-botao-01/app-ficticio/$f > $D4_APP_D8/$f; done; chmod -R a+rX $D4_APP_D8
# contraprova: na Central de antes, a rota por número aprova sem conteúdo e publica depois de entrega nova (CA-1 e CA-2 do D3)
MOLDE=ds_hoje node --test --test-reporter=spec $Q/testes/antes.test.mjs | grep -E '^(✔|✖)' | sed -E 's/ \([0-9.]+ms\)$//'; [ ${PIPESTATUS[0]} = 0 ] || exit 1
novo ds_antigo ds_antes_aprovada; ap ds_antigo $Q/sql/d4_decisao_segura.sql; novo ds_antiga_publicada ds_antes_publicada; ap ds_antiga_publicada $Q/sql/d4_decisao_segura.sql
# seis grupos ao mesmo tempo; cada teste tem o próprio banco
i=0; ps=(); for g in 'decisao:R|A[1-4]|D' 'decisao:A[5-7]|C[1-2]|J' 'decisao:C[3-7]|V[1-3] |P' 'decisao:V[4-9] |V10|T' 'estados:.' 'tecnica:.'; do node --test --test-reporter=spec --test-name-pattern="^(${g#*:})" $Q/testes/${g%%:*}.test.mjs > $TMP/g$i.txt 2>&1 & ps+=($!); i=$((i+1)); done
a=0; for p in ${ps[@]}; do wait $p || a=1; done
cat $TMP/g?.txt | sed -n '/failing tests/,/^ℹ/!p' | grep -E '^(✔|✖|  +(Assertion|Error|\[))' | sed -E 's/ \([0-9.]+ms\)$//'; [ $a = 0 ] || grep -hA12 'failing tests' $TMP/g?.txt
echo "testes: $(cat $TMP/g?.txt | awk '/^ℹ pass/{p+=$3}/^ℹ fail/{f+=$3}END{print p" passaram, "f" falharam"}') (os arquivos têm $(cat $Q/testes/{decisao,estados,tecnica}.test.mjs | grep -c '^test('))"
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
  ok "REV-9 publicação comprovada sobrevive à volta e à reaplicação" "$(dados ds_volta3) $($PSQL -d ds_volta3 -At -c "select pts_hml.d4_publicacao(id)->>'estado', pts_hml.conferir_cadeia(id)->>'transicoes_ok' from pts_hml.tarefas where estado = 'publicada'")" "$d3 publicada|true"
  novo ds_estranha ds_antes_aprovada; $PSQL -d ds_estranha -q -c "$($PSQL -d ds_estranha -At -c "select replace(pg_get_functiondef('pts_hml.decidir(bigint,text,text,text,jsonb)'::regprocedure), 'd.motivo = ''publicacao'' and p_resultado = ''publicada''', 'd.motivo = ''publicacao'' and p_resultado in (''publicada'')')")"; e0=$(cat_ ds_estranha | md5sum)
  $PSQL -d ds_estranha -q -v ON_ERROR_STOP=1 -f $Q/sql/d4_decisao_segura.sql > $TMP/estranha.txt 2>&1 || true; ok "REV-10 se uma função da Central não é a conhecida, nada é aplicado" "$(grep -c 'nada foi aplicado' $TMP/estranha.txt) $(cat_ ds_estranha | md5sum)" "1 $e0"; fi
[ $a = 0 ] || exit 1; [ "${1:-}" = --sem-mutacoes ] || node $Q/testes/mutacoes.mjs
