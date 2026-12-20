# D4 · DEV102 correções finais v16 (pareceres D3 db9a5df e D5 1e2cc2d) — só o delta posterior ao 1014d11. Chamado por ciclo.sh ($PSQL, $R, $T).
# G-3 em shell (reversão em qualquer ordem, com contraprova da volta do 1014d11); bancos da suíte final.test.mjs (item 6, item 8, G-4, G-5).
SQL4="$R/autonomia-d4/sql"; V0=1014d11
velho() { git -C "$R" show "$V0:autonomia-d4/sql/$1.sql"; }
lst5() { $PSQL -d "$1" -At -c "select n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') '||md5(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('pts_hml','public') order by 1"
  $PSQL -d "$1" -At -c "select tgrelid::regclass||' '||tgname||' '||md5(pg_get_triggerdef(oid)) from pg_trigger where not tgisinternal order by 1"; }
emite() { $PSQL -d "$1" -At -q -c "select public.pts_central('emitir', jsonb_build_object('conferida',true,'origem','joana_mcp','humano','joana','assinatura','{}'::jsonb,'ord',jsonb_build_object('versao','ORD/1','ordem_id','$2','emissor','joana','chave_id','j1','classe','hml_baixo_risco','para','dev1-claude','tipo','executar','tarefa','TSK-20261213-DEV102','texto','[finalidade: g3] x','emitida_em',now(),'expira_em',now()+interval '6 hours')))->>'status'" 2>/dev/null || echo erro; }
fok() { [ "$2" = "$3" ] && echo "$1 (obtido: $2)" || { echo "$1 FALHA: esperado '$3', obtido '$2'"; exit 1; }; }
# G-3: só d4_volta.sql, com o gatilho opcional aplicado — nada órfão, catálogo igual ao da Central sem as propostas, emissão oficial funciona
$PSQL -q -c "create database g3_so template jbase"; $PSQL -q -c "create database g3_ref template jbase"
for f in d4_fila_classificada d4_central_seguro d4_ordem_unica; do $PSQL -d g3_so -q -v ON_ERROR_STOP=1 -f "$SQL4/$f.sql" >/dev/null 2>&1; done
$PSQL -d g3_so -q -v ON_ERROR_STOP=1 -f "$SQL4/d4_volta.sql" >/dev/null
[ -z "$(diff <(lst5 g3_ref) <(lst5 g3_so))" ] && echo "G3-1 só sql/d4_volta.sql (sem a volta do gatilho antes): funções E gatilhos idênticos à Central sem as propostas" || { echo "G3-1 FALHA"; diff <(lst5 g3_ref) <(lst5 g3_so) | head; exit 1; }
fok "G3-2 depois disso a emissão oficial da Central funciona" "$(emite g3_so ORD-20261220-G3AAAAA1)" "201"
# ordem inversa (d4_volta e depois a volta do gatilho) e volta repetida: idempotente
$PSQL -d g3_so -q -v ON_ERROR_STOP=1 -f "$SQL4/d4_ordem_unica_volta.sql" >/dev/null 2>&1; $PSQL -d g3_so -q -v ON_ERROR_STOP=1 -f "$SQL4/d4_volta.sql" >/dev/null 2>&1
[ -z "$(diff <(lst5 g3_ref) <(lst5 g3_so))" ] && echo "G3-3 ordem inversa e volta repetida: sem erro e sem sobra (idempotente)" || { echo "G3-3 FALHA"; exit 1; }
# contraprova: as propostas e a volta do 1014d11 — o gatilho fica órfão e TODA emissão da Central falha (o achado G-3)
$PSQL -q -c "create database g3_velho template jbase"
for f in d4_fila_classificada d4_central_seguro d4_ordem_unica; do velho $f | $PSQL -d g3_velho -q -v ON_ERROR_STOP=1 -f - >/dev/null 2>&1; done
velho d4_volta | $PSQL -d g3_velho -q -v ON_ERROR_STOP=1 -f - >/dev/null
fok "G3-1' contraprova (1014d11): o gatilho sobra e a emissão oficial falha" "$($PSQL -d g3_velho -At -c "select count(*) from pg_trigger where tgname='d4_ordem_unica'") $(emite g3_velho ORD-20261220-G3BBBBB1)" "1 erro"
# defesa em profundidade: o gatilho NOVO com a volta ANTIGA (só as 4 funções) não derruba a Central — deixa passar e avisa
$PSQL -q -c "create database g3_aberto template jbase"
for f in d4_fila_classificada d4_central_seguro d4_ordem_unica; do $PSQL -d g3_aberto -q -v ON_ERROR_STOP=1 -f "$SQL4/$f.sql" >/dev/null 2>&1; done
velho d4_volta | $PSQL -d g3_aberto -q -v ON_ERROR_STOP=1 -f - >/dev/null
fok "G3-4 gatilho novo + volta antiga: a emissão oficial passa (com aviso) em vez de falhar" "$(emite g3_aberto ORD-20261220-G3CCCCC1)" "201"
# ---- bancos da suíte Node ----
$PSQL -q -c "create database f_rotas template hml"; $PSQL -d f_rotas -q -v ON_ERROR_STOP=1 -f "$SQL4/d4_ordem_unica.sql" >/dev/null 2>&1
for d in f_par f_g4; do $PSQL -q -c "create database $d template f_rotas"; done
$PSQL -q -c "create database f_g4_velho template hml"; velho d4_ordem_unica | $PSQL -d f_g4_velho -q -v ON_ERROR_STOP=1 -f - >/dev/null 2>&1
for d in f_modoc f_modoc_cru f_modoc_blq f_g5; do $PSQL -q -c "create database $d template hml"; done
$PSQL -q -c "create database f_g5_velho template hml"; velho d4_central_seguro | $PSQL -d f_g5_velho -q -v ON_ERROR_STOP=1 -f - >/dev/null 2>&1
D4_PSQL="$PSQL" node --test --test-reporter=spec --test-concurrency=1 "$T/final.test.mjs" 2>&1 | grep -vE '^\s*$' | sed -E 's/ \([0-9.]+ms\)$//'
