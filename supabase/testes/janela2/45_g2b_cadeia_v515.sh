#!/bin/bash
# G-2b na cadeia REAL (parecer D3 cfd43ba): v5.10 → janela2 0011b75 → delta G-2b → v5.11 (6ed7b24) → v5.12..v5.15 (37eb1c4).
# Sem fixture_local (o gatilho fica ligado o tempo todo). Os caminhos legítimos passam pelas FUNÇÕES das v5.12..v5.15, não por UPDATE
# escrito à mão; os ataques D3-D09/D3-D10 são os do script do D3, com papel sem superusuário.
# Contraprova: o mesmo roteiro SEM o delta G-2b reproduz o achado (D09/D10 passam). PG16 descartável, só socket local.
# Uso (raiz do repositório): bash supabase/testes/janela2/45_g2b_cadeia_v515.sh
set -uo pipefail
R=$(cd "$(dirname "$0")/../../.." && pwd); T="$R/supabase/testes/janela2"; TMP=${TMPPG:-$(mktemp -d)}; PORTA=${PORTA:-55741}
PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}; mkdir -p "$TMP"; chmod 755 "$TMP"
V511=${V511:-6ed7b24761cd0fbef3960aa2a9e881de1d1354ad}; V515=${V515:-37eb1c4b30d094e8d00b6ac909d575033781f36b}
if [ "$(id -u)" = 0 ]; then chown -R postgres "$TMP"; run_pg() { su postgres -c "$1"; }; PGU=postgres; else run_pg() { bash -c "$1"; }; PGU=$(id -un); fi
run_pg "$PGBIN/initdb -D $TMP/data -A trust -U $PGU >/dev/null && $PGBIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP -c listen_addresses=' -l $TMP/log -w start >/dev/null"
trap 'run_pg "$PGBIN/pg_ctl -D $TMP/data stop -m fast" >/dev/null 2>&1 || true' EXIT
P="psql -X -h $TMP -p $PORTA -U $PGU"; V="$TMP/v5x"; mkdir -p "$V"
git -C "$R" show "$V511:supabase/pts_hml_v5_11_central_fila.sql" > "$V/1.sql" || exit 1
n=2; for f in v5_12_fila_intervalo v5_13_registro_maestro v5_14_t3_sem_redisparo v5_15_fila_nao_enviado; do
  git -C "$R" show "$V515:supabase/pts_hml_$f.sql" > "$V/$n.sql" || exit 1; n=$((n+1)); done
$P -q -c "create database base"; $P -d base -q -v ON_ERROR_STOP=1 -f "$T/apoio/00_stubs_supabase.sql" >/dev/null
for f in $(grep -E '^pts_hml' "$R/supabase/ORDEM.txt"); do
  sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "$R/supabase/$f" | $P -d base -q -v ON_ERROR_STOP=1 -f - >/dev/null 2>"$TMP/err" || { echo "erro em $f"; exit 1; }
done
$P -d base -q -f "$T/apoio/prova_eventos_p0.sql" >/dev/null 2>&1; $P -d base -q -f "$T/apoio/05_fixtures.sql" >/dev/null 2>&1
monta() {   # $1 banco  $2 = com|sem (delta G-2b)
  $P -q -c "create database $1 template base"
  local lista="$R/supabase/pts_hml_janela2_g1eb1t.sql"; [ "$2" = com ] && lista="$lista $R/supabase/pts_hml_janela2_g2b.sql"
  for f in $lista "$V/1.sql" "$V/2.sql" "$V/3.sql" "$V/4.sql" "$V/5.sql"; do
    $P -d "$1" -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>"$TMP/e" || { echo "cadeia $1: erro em $f"; grep -v NOTICE "$TMP/e" | head -3; exit 1; }; done
  $P -d "$1" -q -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
update pts_hml.canais set tipo='claude_code_api', ativo=false, limite_dia=12, intervalo_min=0 where agente='dev1-claude';
do $$ begin if not exists (select 1 from pg_roles where rolname = 'escritor_comum') then create role escritor_comum nosuperuser bypassrls; end if; end $$;
grant usage on schema pts_hml to escritor_comum; grant select, update on pts_hml.acionamentos_central to escritor_comum;
SQL
}
PREP=$(cat <<'SQL'
create or replace function pg_temp.o() returns bigint language plpgsql as $$ declare i bigint; begin
  set local session_replication_role = replica;
  insert into pts_hml.ordens (ordem_id, codigo, para, tarefa, tipo, texto, origem, humano, selo, ord, assinatura, emissor_ord, classe, expira_em, estado)
  values ('ORD-20261218-'||upper(substr(md5(random()::text),1,8)), 'C-'||md5(random()::text), 'dev1-claude', 'TSK-20261213-DEV102', 'executar','t','painel','renato.couto','-','{}','{}','renato.couto','hml_baixo_risco', now()+interval '6 hours', 'acionada') returning id into i;
  set local session_replication_role = origin; return i; end $$;
create or replace function pg_temp.abrir(q int) returns jsonb language sql as $$
  select public.pts_central_janela('abrir', jsonb_build_object('versao','JANELA/2','ord',jsonb_build_object('ordem_id','ORD-20261218-'||upper(substr(md5(random()::text),1,8))),
  'assinatura','{}'::jsonb,'humano','renato.couto','agentes',jsonb_build_object('dev1-claude',q),'teto24','{"dev1-claude":12}'::jsonb,'fim',now()+interval '3 hours')) $$;
-- acionamento de verdade (gatilho de guarda) já "disparando" na fila A1 da v5.12, como a Central deixa antes do /fire
create or replace function pg_temp.disparo() returns bigint language plpgsql as $$ declare o bigint := pg_temp.o(); a bigint; c text; begin
  insert into pts_hml.acionamentos_central (ordem, agente) values (o, 'dev1-claude') returning id into a;
  select ordem_id into c from pts_hml.ordens where id = o;
  insert into pts_hml.fila_intervalo (ordem, ordem_ref, para, liberada_em, estado, acionamento, reivindicada_em) values (c, o, 'dev1-claude', now(), 'disparando', a, now());
  return a; end $$;
create or replace function pg_temp.codigo(a bigint) returns text language sql as $$ select f.ordem from pts_hml.fila_intervalo f where f.acionamento = a $$;
create or replace function pg_temp.uj() returns text language sql as $$ select coalesce(pts_hml._central_saldo('dev1-claude')->>'usados_janela','-') $$;
create or replace function pg_temp.tenta(s text) returns text language plpgsql as $$ begin execute s; return 'passou'; exception when others then return 'recusado: ' || sqlerrm; end $$;
SQL
)
q() { $P -d "$1" -At -v ON_ERROR_STOP=1 2>&1; }
OKS=0; TOT=0; ok() { TOT=$((TOT+1)); if [ "$1" = 1 ]; then OKS=$((OKS+1)); echo "ok    $2"; else echo "FALHA $2"; fi; }
roteiro() {   # $1 banco → uma linha por caso: L1 L2 L3 L4 A1 A2
q "$1" <<SQL | sed -n 's/.*NOTICE:  \([LA][0-9]|.*\)/\1/p'
$PREP
select pg_temp.abrir(6)->>'status';
-- L1 v5.12 recusa comprovada (fila A1): _central_resultado → v5.11 conclui 'falhou' e, na MESMA transação, grava o estorno
do \$\$ declare a bigint := pg_temp.disparo(); u0 text := pg_temp.uj(); r jsonb; begin
  r := pts_hml._central_resultado(a, 400, 'recusado');
  raise notice 'L1|%|%|%|%', u0, pg_temp.uj(), (select resultado || '/' || coalesce(estorno,'-') from pts_hml.acionamentos_central where id = a), r->>'estorno'; end \$\$;
-- L2 v5.15 nada enviado (fila_resultado nao_enviado): 'falhou' + estorno num UPDATE, a partir de pendente
do \$\$ declare a bigint := pg_temp.disparo(); u0 text := pg_temp.uj(); r jsonb; begin
  r := public.pts_central('fila_resultado', jsonb_build_object('codigo', pg_temp.codigo(a), 'acionamento', a, 'nao_enviado', true, 'motivo', 'teste'));
  raise notice 'L2|%|%|%|%', u0, pg_temp.uj(), (select resultado || '/' || coalesce(estorno,'-') from pts_hml.acionamentos_central where id = a), coalesce(r->>'status','200'); end \$\$;
-- L3 v5.12 assinatura recusada antes do envio
do \$\$ declare a bigint := pg_temp.disparo(); u0 text := pg_temp.uj(); r jsonb; begin
  r := public.pts_central('fila_resultado', jsonb_build_object('codigo', pg_temp.codigo(a), 'acionamento', a, 'assinatura_recusada', true, 'motivo', 'teste'));
  raise notice 'L3|%|%|%|%', u0, pg_temp.uj(), (select resultado || '/' || coalesce(estorno,'-') from pts_hml.acionamentos_central where id = a), coalesce(r->>'status','200'); end \$\$;
-- L4 v5.12 sem retorno (status 0, fila): 'falhou' sem estorno → continua consumindo, sem erro
do \$\$ declare a bigint := pg_temp.disparo(); u0 text := pg_temp.uj(); r jsonb; begin
  r := pts_hml._central_resultado(a, 0, null);
  raise notice 'L4|%|%|%|ok', u0, pg_temp.uj(), (select resultado || '/' || coalesce(estorno,'-') from pts_hml.acionamentos_central where id = a); end \$\$;
-- A1 = D3-D09 (transações separadas, papel comum) e A2 = D3-D10 (mesma transação) sobre um acionamento aceito 200
do \$\$ declare a bigint := pg_temp.disparo(); begin perform pts_hml._central_resultado(a, 200, 'ok'); end \$\$;
do \$\$ declare a bigint := (select max(id) from pts_hml.acionamentos_central); u0 text := pg_temp.uj(); e1 text; e2 text; begin
  set local role escritor_comum; e1 := pg_temp.tenta(format('update pts_hml.acionamentos_central set resultado = %L where id = %s', 'pendente', a)); reset role;
  perform set_config('g2b.u0', u0, false); perform set_config('g2b.e1', e1, false); end \$\$;
do \$\$ declare a bigint := (select max(id) from pts_hml.acionamentos_central); e2 text; begin
  set local role escritor_comum; e2 := pg_temp.tenta(format('update pts_hml.acionamentos_central set resultado = %L, status_http = 400 where id = %s', 'falhou', a)); reset role;
  raise notice 'A1|%|%|% ; %', current_setting('g2b.u0'), pg_temp.uj(), current_setting('g2b.e1'), e2; end \$\$;
do \$\$ declare a bigint := (select max(id) from pts_hml.acionamentos_central); u0 text := pg_temp.uj(); e1 text; e2 text; begin
  set local role escritor_comum;
  e1 := pg_temp.tenta(format('update pts_hml.acionamentos_central set concluido_em = now() where id = %s', a));
  e2 := pg_temp.tenta(format('update pts_hml.acionamentos_central set estorno = %L where id = %s', 'teste d3', a)); reset role;
  raise notice 'A2|%|%|% ; %', u0, pg_temp.uj(), e1, e2; end \$\$;
SQL
}
monta comg2b com; monta semg2b sem
C=$(roteiro comg2b); S=$(roteiro semg2b)
echo "--- com o delta G-2b:"; echo "$C"; echo "--- sem o delta (janela2 0011b75 só):"; echo "$S"
l() { echo "$1" | grep "^$2|"; }
# L*: usados_janela antes|depois|resultado/estorno|status
[[ "$(l "$C" L1)" =~ ^L1\|([0-9]+)\|([0-9]+)\|falhou/recusa\ HTTP\ 400.*\|true$ ]] && [ $((BASH_REMATCH[1]-BASH_REMATCH[2])) = 1 ] \
  && ok 1 "G2B-L1 v5.12 recusa comprovada (fila A1) pelas funções reais: estorno na mesma transação passa e o saldo volta ($(l "$C" L1))" || ok 0 "G2B-L1: $(l "$C" L1)"
[[ "$(l "$C" L2)" =~ ^L2\|[0-9]+\|[0-9]+\|falhou/nada\ enviado.*\|200$ ]] && ok 1 "G2B-L2 v5.15 nao_enviado: 'falhou' + estorno num UPDATE passa ($(l "$C" L2))" || ok 0 "G2B-L2: $(l "$C" L2)"
[[ "$(l "$C" L3)" =~ ^L3\|[0-9]+\|[0-9]+\|falhou/assinatura\ recusada.*\|200$ ]] && ok 1 "G2B-L3 v5.12 assinatura recusada antes do envio: estorno passa ($(l "$C" L3))" || ok 0 "G2B-L3: $(l "$C" L3)"
[[ "$(l "$C" L4)" =~ ^L4\|([0-9]+)\|([0-9]+)\|falhou/-\|ok$ ]] && [ "${BASH_REMATCH[1]}" = "${BASH_REMATCH[2]}" ] && ok 1 "G2B-L4 v5.12 sem retorno: 'falhou' sem estorno, continua consumindo, sem erro ($(l "$C" L4))" || ok 0 "G2B-L4: $(l "$C" L4)"
[[ "$(l "$C" A1)" =~ ^A1\|([0-9]+)\|([0-9]+)\|recusado:\ central:\ resultado\ do\ acionamento\ não\ volta\ a\ pendente.*\ \;\ recusado:\ central:\ devolver\ saldo\ só ]] && [ "${BASH_REMATCH[1]}" = "${BASH_REMATCH[2]}" ] \
  && ok 1 "G2B-A1 D3-D09 com o delta: aceito → pendente e aceito → falhou 400 recusados; saldo não volta" || ok 0 "G2B-A1: $(l "$C" A1)"
[[ "$(l "$C" A2)" =~ ^A2\|([0-9]+)\|([0-9]+)\|recusado:\ central:\ concluido_em\ do\ acionamento\ não\ muda.*\ \;\ recusado:\ central:\ devolver\ saldo\ só ]] && [ "${BASH_REMATCH[1]}" = "${BASH_REMATCH[2]}" ] \
  && ok 1 "G2B-A2 D3-D10 com o delta: regravar concluido_em e estornar recusados; saldo não volta" || ok 0 "G2B-A2: $(l "$C" A2)"
# contraprova: sem o delta, os mesmos ataques passam (achado do D3 reproduzido) e os caminhos legítimos são iguais
[[ "$(l "$S" A1)" =~ ^A1\|([0-9]+)\|([0-9]+)\|passou\ \;\ passou$ ]] && [ $((BASH_REMATCH[1]-BASH_REMATCH[2])) = 1 ] \
  && ok 1 "G2B-C1 contraprova sem o delta: D3-D09 passa e devolve 1 de saldo (achado reproduzido)" || ok 0 "G2B-C1: $(l "$S" A1)"
[[ "$(l "$S" A2)" =~ ^A2\|([0-9]+)\|([0-9]+)\|passou\ \;\ passou$ ]] && ok 1 "G2B-C2 contraprova sem o delta: D3-D10 passa (achado reproduzido)" || ok 0 "G2B-C2: $(l "$S" A2)"
for c in L1 L2 L3 L4; do [ "$(l "$C" $c | cut -d'|' -f4-)" = "$(l "$S" $c | cut -d'|' -f4-)" ] || { ok 0 "G2B-C3 $c difere com/sem delta"; continue; }; done
ok 1 "G2B-C3 caminhos legítimos L1–L4: mesmo resultado/estorno com e sem o delta"
echo "== RESUMO G-2b cadeia v5.15: $OKS/$TOT"; [ "$OKS" = "$TOT" ]
