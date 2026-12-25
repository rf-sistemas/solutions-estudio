#!/bin/bash
# D4 · S20-1 e S20-2 (parecer D3 98d7424) — suíte própria, com contraprovas e reversão, em Postgres 16 descartável (só socket local).
# Uso (raiz do repositório): bash autonomia-d4/testes/s20.sh [--sem-mutacoes]
# s20_hoje = Central como está no HML segundo o D3 (sem o gatilho, pts_central_d4 de f54473b); s20_novo = s20_hoje + as três propostas.
export PORTA=${PORTA:-55671}
RAIZ=$(cd "$(dirname "$0")/../.." && pwd); cd "$RAIZ"; source autonomia-d4/testes/base.sh
S=autonomia-d4/sql; ANT=f54473b; B=autonomia-d4/testes/apoio
ap() { local d=$1; shift; for f in "$@"; do $PSQL -d $d -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>"$TMP/err" || { echo "FALHA ao aplicar $f em $d"; grep -v NOTICE "$TMP/err" | head -5; exit 1; }; done; }
novo() { $PSQL -q -c "create database $1 template $2"; }
ok() { [ "$2" = "$3" ] && echo "✔ $1" || { echo "✖ $1: esperado '$3', obtido '$2'"; exit 1; }; }
novo s20_hoje jbase; ap s20_hoje $B/20_estado_hml_20261220.sql supabase/pts_hml_joana_v2.sql $S/d4_fila_classificada.sql
git show $ANT:$S/d4_central_seguro.sql | $PSQL -d s20_hoje -q -v ON_ERROR_STOP=1 -f - >/dev/null
$PSQL -d s20_hoje -q -v ON_ERROR_STOP=1 -c "insert into pts_hml.tarefas select (jsonb_populate_record(t, jsonb_build_object('id', x.id, 'projeto', x.pj, 'chave_idempotencia', x.id))).* from pts_hml.tarefas t, (values ('TSK-20261222-S20SOL','sol'),('TSK-20261222-S20IAP','iap'),('TSK-20261222-S20CLI','mr')) x(id,pj) where t.id = 'TSK-20261213-DEV102'"
$PSQL -d s20_hoje -q -v ON_ERROR_STOP=1 -c "create table if not exists public.projetos (id text primary key, repo text not null); insert into public.projetos values ('sol','rf-sistemas/solutions-estudio'),('mr','rf-sistemas/contas-por-empresa')"   # só as colunas lidas pela conferência prévia
novo s20_novo s20_hoje; ap s20_novo $S/d4_central_seguro.sql $S/d4_projeto_repositorio.sql $S/d4_ordem_unica.sql
export D4_PSQL="$PSQL"; a=0
node --test --test-reporter=spec --test-concurrency=1 autonomia-d4/testes/s20.test.mjs | sed -E 's/ \([0-9.]+ms\)$//; /^\s*$/d; /duration_ms|suites|cancelled/d'; a=${PIPESTATUS[0]}

# ---- reversão: catálogo (funções, gatilhos, permissões) e dados idênticos ao de antes ----
cat_() { $PSQL -d $1 -At -c "select n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') '||md5(pg_get_functiondef(p.oid))||' '||coalesce(p.proacl::text,'-') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('pts_hml','public') order by 1"
  $PSQL -d $1 -At -c "select tgrelid::regclass||' '||tgname||' '||md5(pg_get_triggerdef(oid)) from pg_trigger where not tgisinternal order by 1"; }
dados() { $PSQL -d $1 -At -c "select md5(coalesce((select string_agg(o::text,'|' order by id) from pts_hml.ordens o),'')||coalesce((select string_agg(x::text,'|' order by id) from pts_hml.ordem_atividade x),''))"; }
emite() { $PSQL -d $1 -At -q -c "select public.pts_central('emitir', jsonb_build_object('conferida',true,'origem','painel','humano','joana','assinatura','{}'::jsonb,'ord',jsonb_build_object('versao','ORD/1','ordem_id','$2','emissor','joana','chave_id','j1','classe','hml_baixo_risco','para','dev1-claude','tipo','executar','tarefa','TSK-20261222-S20SOL','texto','[finalidade: volta] x','emitida_em',now(),'expira_em',now()+interval '6 hours')))->>'status'" 2>/dev/null || echo recusada; }
novo s20_volta s20_hoje; ok "REV-0 com ordens antigas no banco, aplicar as três propostas não altera nenhuma ordem" "$(emite s20_volta ORD-20261222-REVAAAA1)" 201
d0=$(dados s20_volta); c0=$(cat_ s20_volta)
for i in 1 2; do ap s20_volta $S/d4_central_seguro.sql $S/d4_projeto_repositorio.sql $S/d4_ordem_unica.sql; done
ok "REV-1 aplicar duas vezes é inofensivo e os dados ficam iguais" "$(dados s20_volta)" "$d0"
ok "REV-2 com a correção, a 2ª ordem da mesma chave é recusada" "$(emite s20_volta ORD-20261222-REVBBBB1)" recusada
ap s20_volta $S/d4_s20_volta.sql
ok "REV-3 a volta devolve funções, permissões e gatilhos idênticos aos de antes" "$(cat_ s20_volta | md5sum)" "$(echo "$c0" | md5sum)"
ok "REV-4 a volta não altera ordem nem atividade" "$(dados s20_volta)" "$d0"
ok "REV-5 depois da volta a Central emite (e o S20-2 reaparece, como hoje)" "$(emite s20_volta ORD-20261222-REVBBBB1)" 201
ap s20_volta $S/d4_s20_volta.sql; ok "REV-6 volta repetida é inofensiva" "$(cat_ s20_volta | md5sum)" "$(echo "$c0" | md5sum)"
# agora há duas ativas na mesma chave (feitas em REV-5): a instalação tem de se recusar, e a conferência prévia tem de listá-las
r=$($PSQL -d s20_volta -v ON_ERROR_STOP=1 -f $S/d4_ordem_unica.sql 2>&1 || true)
ok "INST-1 com duas ordens ativas na mesma chave a instalação se recusa e lista os códigos" "$(grep -c 'S20-2 NÃO INSTALADO' <<<"$r") $(grep -c 'REVAAAA1.*REVBBBB1' <<<"$r") $($PSQL -d s20_volta -At -c "select count(*) from pg_trigger where tgname like 'd4_ordem_unica%'")" "1 1 0"
ok "INST-2 a conferência prévia aponta o mesmo caso, sem escrever" "$($PSQL -d s20_volta -At -f $S/d4_s20_conferir_antes.sql | grep -c 'repetidas.*REVAAAA1.*REVBBBB1') $($PSQL -d s20_novo -At -f $S/d4_s20_conferir_antes.sql | grep -c repetidas)" "1 0"
[ "$a" = 0 ] || exit 1
[ "${1:-}" = --sem-mutacoes ] || node autonomia-d4/testes/s20-mutacoes.mjs
