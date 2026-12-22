# D4 · prioridade 3 — duplicidade em emissões CONCORRENTES e retomada concorrente, com duas sessões reais ao mesmo tempo (PG16 descartável).
# A sessão A emite e segura a transação 2 s; a B emite a MESMA chave 0,5 s depois. Chamado por ciclo.sh (usa $PSQL, $R).
ordp() { echo "jsonb_build_object('conferida',true,'origem','joana_mcp','humano','joana','assinatura','{}'::jsonb,'ord',jsonb_build_object('versao','ORD/1','ordem_id','$1','emissor','joana','chave_id','j1','classe','hml_baixo_risco','para','dev1-claude','tipo','executar','tarefa','TSK-20261213-DEV102','texto','[finalidade: concorrente] x','emitida_em',now(),'expira_em',now()+interval '6 hours'))"; }
corrida() {   # banco, função ('pts_central' = hoje | 'pts_central_d4' com emitir_unico = proposto), op
  local db=$1 fn=$2 op=$3
  $PSQL -q -c "create database $db template hml"
  ( $PSQL -d $db -At -q -c "begin; select $fn('$op', $(ordp ORD-20261220-CONCORA1))->>'status'; select pg_sleep(2); commit;" > /tmp/d4_$db.a ) &
  sleep 0.5
  $PSQL -d $db -At -q -c "select $fn('$op', $(ordp ORD-20261220-CONCORB1))->>'status'" > /tmp/d4_$db.b
  wait
  echo "$(tr -d '\n' < /tmp/d4_$db.a) $(tr -d '\n' < /tmp/d4_$db.b) $($PSQL -d $db -At -c "select count(*) from pts_hml.ordens where texto like '[finalidade: concorrente]%'")"
}
r=$(corrida conc_hoje pts_central emitir)
[ "$r" = "201 201 2" ] && echo "X-1 hoje: duas emissões concorrentes da mesma chave entram as duas (201 201, 2 ordens) — a duplicata passa" || { echo "X-1 FALHA: $r"; exit 1; }
r=$(corrida conc_d4 pts_central_d4 emitir_unico)
[ "$r" = "201 409 1" ] && echo "X-2 proposto: emitir_unico serializa pela chave — 201 e 409, 1 ordem só" || { echo "X-2 FALHA: $r"; exit 1; }
# X-3 retomada concorrente da mesma ordem: só uma aciona
$PSQL -q -c "create database conc_ret template hml"
$PSQL -d conc_ret -At -q -c "select public.pts_central('emitir', $(ordp ORD-20261220-RETCONC1))->>'status'" >/dev/null
$PSQL -d conc_ret -At -q -c "set pts_hml.fixture_local = on; select public.pts_central_janela('abrir', jsonb_build_object('versao','JANELA/2','ord',jsonb_build_object('ordem_id','ORD-20261220-JANCONC1'),'assinatura','{}'::jsonb,'humano','renato.couto','agentes','{\"dev1-claude\":4}'::jsonb,'teto24','{\"dev1-claude\":12}'::jsonb,'fim',now()+interval '4 hours'))->>'status'" >/dev/null
id=$($PSQL -d conc_ret -At -c "select id from pts_hml.ordens where ordem_id = 'ORD-20261220-RETCONC1'")
( $PSQL -d conc_ret -At -q -c "begin; select coalesce((public.pts_central_d4('acionar_retomada', '{\"id\":$id,\"quem\":\"joana\"}')->>'acionar'),'false'); select pg_sleep(2); commit;" > /tmp/d4_ret.a ) &
sleep 0.5
$PSQL -d conc_ret -At -q -c "select coalesce((public.pts_central_d4('acionar_retomada', '{\"id\":$id,\"quem\":\"joana\"}')->>'acionar'),'false')" > /tmp/d4_ret.b
wait
r="$(tr -d '\n' < /tmp/d4_ret.a) $(tr -d '\n' < /tmp/d4_ret.b) $($PSQL -d conc_ret -At -c "select count(*) from pts_hml.acionamentos_central where ordem = $id")"
[ "$r" = "true false 1" ] && echo "X-3 retomada concorrente da mesma ordem: só uma aciona (true false, 1 acionamento)" || { echo "X-3 FALHA: $r"; exit 1; }
# X-4 a porta pts_central_d4 é reaplicável e a volta (1 drop) deixa a Central como estava (só com a leitura da fila)
$PSQL -q -c "create database seg_volta template hml"; $PSQL -q -c "create database seg_sem template jbase"
$PSQL -d seg_volta -q -v ON_ERROR_STOP=1 -f "$R/autonomia-d4/sql/d4_central_seguro.sql" >/dev/null
$PSQL -d seg_volta -q -v ON_ERROR_STOP=1 -c "drop function public.pts_central_d4(text, jsonb); drop function public.pts_central_fila(jsonb); drop function pts_hml.d4_fila_classificada(timestamptz); drop function pts_hml.d4_finalidade(text, text); drop function pts_hml.d4_repos_do_projeto(text);"
lst() { $PSQL -d "$1" -At -c "select n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') '||md5(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('pts_hml','public') and p.proname not like 'pts_hml_joana%' order by 1"; }
[ -z "$(diff <(lst seg_sem) <(lst seg_volta))" ] && echo "X-4 d4_central_seguro reaplicável; volta = Central sem as propostas, função a função" || { echo "X-4 FALHA"; diff <(lst seg_sem) <(lst seg_volta) | head; exit 1; }
