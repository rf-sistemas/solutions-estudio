#!/usr/bin/env bash
# Ensaio de sql/joana_comunicacao_v1.sql num Postgres DESCARTÁVEL (dados fictícios). Nada toca o HML. Uso: bash aprovacao-visual/comunicacao/teste/sql.sh
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); BIN=$(ls -d /usr/lib/postgresql/*/bin | tail -1); D=$(mktemp -d /tmp/pgcom.XXXXXX); chmod 777 "$D"
como() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$1"; else bash -c "$1"; fi; }
trap 'como "$BIN/pg_ctl -D $D/d -m immediate stop" >/dev/null 2>&1; rm -rf "$D"' EXIT
como "$BIN/initdb -D $D/d -A trust -U postgres >/dev/null && $BIN/pg_ctl -D $D/d -o '-k $D -c listen_addresses= -c fsync=off' -w -l $D/log start >/dev/null"
Q() { psql -h "$D" -U postgres -d postgres -v ON_ERROR_STOP=1 -qAt "$@"; }
Q <<'SQL'
create role anon; create role authenticated; create schema auth; create schema estudio_joana; create schema joana_memoria;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$; grant usage on schema auth to authenticated, anon;
create table estudio_joana.pedidos (protocolo text primary key, projeto text, solicitante uuid);
create table estudio_joana.eventos (seq bigint primary key, protocolo text, tipo text, autor text, texto text, fonte text, em timestamptz, dados jsonb default '{}');
create table joana_memoria.chamadas (protocolo text, seq_origem bigint, tentativas int, ultima_em timestamptz);
create table joana_memoria.rascunhos (protocolo text, seq_origem bigint, erro text);
create table joana_memoria.uso (id serial, protocolo text, seq_origem bigint, ms_primeiro int, ms_total int);
create function estudio_joana._membro(text, uuid, text) returns jsonb language sql stable as $$ select case when $1 = 'fechado' then '{"status":403}'::jsonb end $$;
insert into estudio_joana.pedidos values ('DEM-A','p','00000000-0000-0000-0000-00000000000a'), ('DEM-B','p','00000000-0000-0000-0000-00000000000b'), ('DEM-F','fechado','00000000-0000-0000-0000-00000000000a');
insert into estudio_joana.eventos values
 (1,'DEM-A','pedido','solicitante','SEGREDO','x',now()-interval '1 min'), (2,'DEM-A','mensagem_solicitante','solicitante','SEGREDO','x',now()-interval '50 s'),
 (3,'DEM-A','resposta_joana','joana','SEGREDO','responder:jin-'||left(encode(sha256(convert_to('DEM-A|1','UTF8')),'hex'),24),now()-interval '40 s'),
 (4,'DEM-B','pedido','solicitante','SEGREDO','x',now()), (5,'DEM-F','pedido','solicitante','SEGREDO','x',now()), (6,'DEM-A','mensagem_solicitante','solicitante','SEGREDO','x',now()-interval '60 days');
insert into joana_memoria.chamadas select 'DEM-A', 1, 1, em + interval '300 ms' from estudio_joana.eventos where seq = 1; insert into joana_memoria.chamadas values ('DEM-A',2,3,now());
insert into joana_memoria.rascunhos values ('DEM-A',2,'OpenAI 401: Incorrect API key provided: sk-SEGREDO'); insert into joana_memoria.uso (protocolo,seq_origem,ms_primeiro,ms_total) values ('DEM-A',1,900,1300);
SQL
Q -c "insert into estudio_joana.pedidos values ('DEM-V','p','00000000-0000-0000-0000-00000000000c'); insert into estudio_joana.eventos values
 (20,'DEM-V','pedido','solicitante','x','x',now(),'{}'), (21,'DEM-V','mensagem_solicitante','solicitante','x','x',now(),'{}'), (22,'DEM-V','mensagem_solicitante','solicitante','x','x',now(),'{}'),
 (23,'DEM-V','resposta_joana','joana','x','responder:jna-1',now(),'{\"responde_a\":21}'), (24,'DEM-V','resposta_joana','joana','x','responder:jna-2',now(),'{\"responde_a\":20}'), (25,'DEM-V','resposta_joana','joana','x','responder:jna-3',now(),'{\"responde_a\":21}')"
Q -f "$AQUI/../sql/joana_comunicacao_v1.sql"
N=0; ok() { [ "$2" = "$3" ] && { echo "ok   $1"; N=$((N+1)); } || { echo "FALHA $1: '$2' ≠ '$3'"; exit 1; }; }
U="set role authenticated; set t.uid = '00000000-0000-0000-0000-00000000000a';"
ok "só as mensagens da própria pessoa, no período e com acesso ao projeto" "$(Q -c "$U select string_agg(x->>'seq', ',') from jsonb_array_elements(public.joana_comunicacao(168)->'mensagens') x")" "1,2"
ok "vínculo exato, espera, modelo e 1º trecho" "$(Q -c "$U select concat_ws(',', x->>'resposta_seq', x->>'espera_ms', x->>'modelo_ms', x->>'primeiro_ms') from jsonb_array_elements(public.joana_comunicacao(168)->'mensagens') x where x->>'seq' = '1'")" "3,300,1300,900"
ok "falha classificada e tentativas; sem espera quando houve nova tentativa" "$(Q -c "$U select concat_ws(',', x->>'falha', x->>'tentativas', x->>'espera_ms') from jsonb_array_elements(public.joana_comunicacao(168)->'mensagens') x where x->>'seq' = '2'")" "o modelo recusou (401),3"
ok "nenhum texto de mensagem nem credencial na saída" "$(Q -c "$U select public.joana_comunicacao(720)::text ~ 'SEGREDO|sk-'")" "f"
ok "responde_a: duas seguidas fora de ordem, a 1ª de duas repetidas, e a 3ª sem resposta" "$(Q -c "set role authenticated; set t.uid = '00000000-0000-0000-0000-00000000000c'; select string_agg(concat(x->>'seq', '>', x->>'resposta_seq'), ',') from jsonb_array_elements(public.joana_comunicacao(168)->'mensagens') x")" "20>24,21>23,22>"
ok "sem login: vazio" "$(Q -c "set role authenticated; select public.joana_comunicacao(168)->'mensagens'")" "[]"
ok "anon não executa" "$(Q -c "set role anon; select public.joana_comunicacao(168)" 2>&1 | grep -c 'permission denied')" "1"
echo "== SQL: $N de 7"
