#!/usr/bin/env bash
# Ensaio da PROPOSTA de SQL do C-2 num PostgreSQL 16 DESCARTÁVEL (diretório temporário, socket local, sem rede). Não toca em banco nenhum.
# Uso (como root, com o usuário "postgres" do sistema): bash aprovacao-visual/demandas/c2/ensaiar-sql-c2.sh
set -euo pipefail
B=/usr/lib/postgresql/16/bin
SQL="$(cd "$(dirname "$0")" && pwd)/c2-aprovacoes-proposta.sql"
TMP="$(mktemp -d)"; chown postgres "$TMP"
parar() { su postgres -s /bin/bash -c "$B/pg_ctl -D '$TMP/data' stop -m fast" >/dev/null 2>&1 || true; rm -rf -- "$TMP"; }
trap parar EXIT
su postgres -s /bin/bash -c "$B/initdb -D '$TMP/data' -A trust -U postgres >/dev/null && $B/pg_ctl -D '$TMP/data' -o '-k $TMP -p 55432 -c listen_addresses=' -l '$TMP/log' start >/dev/null"
sleep 2
U1=00000000-0000-0000-0000-000000000001; U2=00000000-0000-0000-0000-000000000002
psql -h "$TMP" -p 55432 -U postgres -v ON_ERROR_STOP=1 -q <<EOF
create role anon; create role authenticated;
create schema auth; create table auth.users(id uuid primary key);
create schema estudio_joana; create table estudio_joana.acessos(projeto text, pessoa uuid, papel text, primary key(projeto,pessoa));  -- stub do cadastro do D4
insert into auth.users values ('$U1'),('$U2');
insert into estudio_joana.acessos values ('TST','$U1','dono'),('TST','$U2','desenvolvimento');
\i $SQL
insert into estudio_joana.revisores_visuais values ('TST','$U1','$U1');
select seq, tipo from estudio_joana.registrar_aprovacao('$U1','aprovacao','TST','REV-1','DV-001',null,'sha256:'||repeat('a',64),'sha256:'||repeat('b',64),null,null,'apv-'||repeat('1',24),'sha256:'||repeat('c',64),repeat('0',64),'sig','k1');
select seq as mesmo_idem_mesma_linha from estudio_joana.registrar_aprovacao('$U1','aprovacao','TST','REV-1','DV-001',null,'sha256:'||repeat('a',64),'sha256:'||repeat('b',64),null,null,'apv-'||repeat('1',24),'sha256:'||repeat('c',64),repeat('0',64),'sig','k1');
select estudio_joana.guarda_maestro_visual('TST','DV-001','sha256:'||repeat('a',64)) as ok, estudio_joana.guarda_maestro_visual('TST','DV-001','sha256:'||repeat('f',64)) as outro, estudio_joana.guarda_maestro_visual('TST','DV-002','sha256:'||repeat('a',64)) as sem;
do \$\$ begin perform estudio_joana.registrar_aprovacao('$U2','aprovacao','TST','REV-1','DV-001',null,'sha256:'||repeat('a',64),'sha256:'||repeat('b',64),null,null,'apv-'||repeat('2',24),'sha256:'||repeat('d',64),'sha256:'||repeat('c',64),'sig','k1'); raise exception 'FALHA: desenvolvimento registrou'; exception when sqlstate 'P0403' then raise notice 'OK desenvolvimento recusado: %', sqlerrm; end \$\$;
do \$\$ begin update estudio_joana.aprovacoes_visuais set tipo='revogacao'; raise exception 'FALHA update'; exception when raise_exception then if sqlerrm like 'FALHA%' then raise; end if; raise notice 'OK update recusado: %', sqlerrm; end \$\$;
do \$\$ begin delete from estudio_joana.aprovacoes_visuais; raise exception 'FALHA delete'; exception when raise_exception then if sqlerrm like 'FALHA%' then raise; end if; raise notice 'OK delete recusado: %', sqlerrm; end \$\$;
do \$\$ begin perform estudio_joana.registrar_aprovacao('$U1','aprovacao','TST','REV-1','DV-001',null,'sha256:'||repeat('a',64),'sha256:'||repeat('b',64),null,null,'apv-'||repeat('3',24),'sha256:'||repeat('e',64),repeat('0',64),'sig','k1'); raise exception 'FALHA cadeia'; exception when sqlstate 'P0409' then raise notice 'OK cadeia velha recusada: %', sqlerrm; end \$\$;
do \$\$ begin perform estudio_joana.registrar_aprovacao('$U1','pedido_correcao','TST','REV-1','DV-001',null,'sha256:'||repeat('a',64),'sha256:'||repeat('b',64),'sha256:'||repeat('9',64),null,'apv-'||repeat('4',24),'sha256:'||repeat('8',64),'sha256:'||repeat('c',64),'sig','k1'); raise exception 'FALHA correção sem nota'; exception when check_violation then raise notice 'OK pedido de correção sem nota recusado'; end \$\$;
do \$\$ begin insert into estudio_joana.aprovacoes_visuais(tipo,pessoa,papel,projeto,revisao,demanda,hash_conteudo,versao_marcada,idem,anterior,hash,assinatura,kid,publicacao_autorizada) values ('aprovacao','$U1','dono','TST','R','DV-009','sha256:'||repeat('a',64),'sha256:'||repeat('a',64),'apv-'||repeat('9',24),'x','y','s','k',true); raise exception 'FALHA publicação'; exception when check_violation then raise notice 'OK publicacao_autorizada=true recusado'; end \$\$;
select count(*) as eventos from estudio_joana.aprovacoes_visuais;
EOF
echo "ENSAIO SQL C-2 OK (PostgreSQL 16 descartável)"
