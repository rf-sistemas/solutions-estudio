#!/bin/bash
# D1 · integração com o D4 (regra única): aplica D1 + proposta ao D4 na base da coordenação e confere a volta conjunta.
set -uo pipefail; cd "$(dirname "$0")/../.."; export PORTA=${PORTA:-55861} AJUSTE_D1=nao; source coordenacao-d4/testes/base.sh >/dev/null; set +e
fn() { $PSQL -d $1 -At -c "select md5(string_agg(md5(pg_get_functiondef(p.oid)) || coalesce(p.proacl::text,'-'), '' order by p.oid::regprocedure::text)) from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname in ('pts_hml','public')"
  $PSQL -d $1 -At -c "select string_agg(tgname, ',' order by tgname) from pg_trigger where not tgisinternal"; }
$PSQL -q -c "create database x template cobase"; a=$(fn x | md5sum)
git show 3a314c8:joana-estudio-d4/testes/apoio/assinar.mjs > "$TMP/assinar.mjs"; node --input-type=module -e "import { CHAVE_TESTE } from '$TMP/assinar.mjs'; console.log(JSON.stringify(CHAVE_TESTE))" > "$TMP/chave.json"
node custodia/sql/gerar-chave-banco.mjs "$TMP/chave.json" > "$TMP/chave.sql"; chmod a+r "$TMP/chave.sql"
ap x "$TMP/chave.sql" custodia/sql/d1_passkey_banco.sql custodia/sql/d1_custodia_estados.sql custodia/integracao-d4/c8_registro_regra_unica.sql custodia/sql/d1_janela_passkey.sql
# a chave de serviço não executa nenhuma função interna do D1 (nem as do D4 que chamam a regra): só pelas portas security definer
acl=$($PSQL -d x -At -c "select coalesce(string_agg(p.proname || ' ' || coalesce(p.proacl::text,'(padrão: PUBLIC)'), '; '), '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'pts_hml' and (p.proname like 'd1\\_%' or p.proname like 'd4\\_c8\\_%') and (p.proacl is null or p.proacl::text ~ '(service_role|anon|authenticated)=|[{,]=X/')")
u=$($PSQL -d x -At -c "select count(*) from pg_proc where proname = 'd4_c8_fatos'")/$($PSQL -d x -At -c "select count(*) from pg_trigger where tgname = 'd4_c8_trava'")
ap x custodia/sql/d1_janela_passkey_volta.sql custodia/integracao-d4/c8_registro_regra_unica_volta.sql custodia/sql/d1_custodia_estados_volta.sql custodia/sql/d1_passkey_banco_volta.sql; b=$(fn x | md5sum)
echo "funções internas executáveis pela chave de serviço, anon, authenticated ou PUBLIC: ${acl:-nenhuma ✔}"
echo "regra única: d4_c8_fatos ausente e trava presente → $u (esperado 0/1)"; echo "volta conjunta: $( [ "$a" = "$b" ] && echo 'funções, permissões e gatilhos idênticos ✔' || echo 'DIFERENTE ✖')"
[ "$u" = "0/1" ] && [ "$a" = "$b" ] && [ -z "$acl" ]
