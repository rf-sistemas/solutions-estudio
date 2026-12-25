#!/bin/bash
# Bancada: a do D1 (e8b99c1: PostgreSQL 16 descartável com pts_api, Central, S20 e JANELA/2 reais) + a função joana_operacional + o painel do D6 (c7aa5bd).
# Tudo sai do git, por SHA. Nada é lido ou gravado no HML. Precisa de Node 22, PostgreSQL 16, deno (ou DENO=<caminho>) e rede para os módulos fixados.
AQUI=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); RAIZ_RO=$(cd "$AQUI/../.." && pwd); W=$(mktemp -d); chmod 755 "$W"
export GIT_DIR=$(git -C "$RAIZ_RO" rev-parse --absolute-git-dir)
V13=0011b750426117e8fdf6094fd6c98f7a53f64ac9 D1C=e8b99c17ba985f1f282b7b314885c0855acea8b1 D6C=c7aa5bdfbb564c97328215f1f2085f8dc1521472
P1=96d00c1ff6df266cd3ec609f3b97697b83bce1e4 CJ=2b9e43f0e6f1cfb4379ba0b6dbebc5551b2c1dd8   # as peças do molde conjunto
for s in $V13 $D1C $D6C $P1 $CJ; do git cat-file -e $s 2>/dev/null || git fetch -q origin $s || exit 1; done
mkdir "$W/d1" "$W/d6" "$W/v13" "$W/cj"
git archive $D1C ritmo-central operacional-joana | tar -x -C "$W/d1"
git archive $D6C index.html aprovacao-visual paineis conta.js sw.js manifest.webmanifest marca | tar -x -C "$W/d6"
git archive $V13 supabase/functions/pts-hml custodia | tar -x -C "$W/v13"
git archive $P1 protocolo/conclusao-p1/sql | tar -x -C "$W/cj"; git archive $CJ conjunto-p1-ritmo/sql | tar -x -C "$W/cj"; chmod -R a+rX "$W/cj"
source "$W/d1/ritmo-central/testes/base.sh"; set +e
trap 'parar_pg; rm -rf "$T" "$X" "$W"' EXIT
# a tabela de operadores é do Estúdio e não vem na bancada: aqui, um operador ativo e um inativo, fictícios
$PSQL -d ritmo -q -c "create table public.operadores (email text primary key, ativo boolean not null); insert into public.operadores values ('operador@teste.invalid', true); update pts_hml.config set valor = '{\"renato.couto\": \"operador@teste.invalid\"}' where chave = 'humanos_email'; update pts_hml.config set valor = '100000' where chave = 'taxa_min_anonimo'"
# DOIS MOLDES: ritmo = Central atual relatada (S20 + piloto + ritmo); conjunto = molde + P-1 96d00c1 + ritmo + conjunto 2b9e43f. Os dois com a exceção de prazo por agente do HML.
SQL_RO=${SQL_RO:-$AQUI/../sql}; J=$W/d1/operacional-joana/sql/joana_operacional.sql
$PSQL -q -c "create database conjunto template molde"
ap conjunto "$W/cj/protocolo/conclusao-p1/sql/p1_conclusao_guarda.sql" && ap conjunto "$RITMO/ritmo.sql" && ap conjunto "$W/cj/conjunto-p1-ritmo/sql/conjunto.sql" || exit 1
$PSQL -d conjunto -q -c "create table public.operadores (email text primary key, ativo boolean not null); insert into public.operadores values ('operador@teste.invalid', true); update pts_hml.config set valor = '{\"renato.couto\": \"operador@teste.invalid\"}' where chave = 'humanos_email'; update pts_hml.config set valor = '100000' where chave = 'taxa_min_anonimo'"
$PSQL -q -c "create database sem_funcao template ritmo"
for m in ritmo conjunto; do ap $m "$AQUI/prazo-agente-hml.sql" && ap $m "$J" || exit 1; done
$PSQL -q -c "create database sem_limites template ritmo"
for m in ritmo conjunto; do ap $m "$SQL_RO/limites.sql" || exit 1; done
unset GIT_DIR
export SQL_RO; export PSQL X RITMO DENO=${DENO:-deno} V13_DIR=$W/v13/supabase/functions/pts-hml D6=$W/d6 EDGE_DIR=${EDGE_DIR:-$AQUI/../edge} NODE_NO_WARNINGS=1
RODAR_NODE="node --test --experimental-strip-types --no-warnings --test-reporter=tap"
