#!/usr/bin/env bash
# D8 · prova do erro "invalid column for filter protocolo" com o Realtime VERDADEIRO (contêineres descartáveis, só nesta máquina).
#   Postgres do Supabase 17.6.1.141 + Supabase Realtime v2.196.0 + supabase-js 2.120.0 (o mesmo arquivo da página, com a integridade conferida
#   pelo navegador) + index.html deste ramo no Chromium. Login, rota da Joana e textos são fictícios; nada vai ao HML.
# Leva cerca de 3 min. Uso: bash testes/realtime-protocolo/rodar.sh [saida.txt]      (MANTER=1 deixa os contêineres de pé; precisa de docker, node 20+ e playwright)
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); SAIDA=${1:-$AQUI/saidas/realtime-protocolo.txt}
export LAB_DB=lab-rt-db; LAB_RT=lab-rt; export LAB_SEGREDO=segredo-ficticio-do-laboratorio-com-mais-de-32 LAB_PORTA_RT=${LAB_PORTA_RT:-55991}
limpar() { [ -n "${MANTER:-}" ] || { docker rm -f $LAB_RT $LAB_DB >/dev/null 2>&1 || true; docker network rm lab-rt >/dev/null 2>&1 || true; rm -rf "${SDK_DIR:-}"; }; }
trap limpar EXIT
docker rm -f $LAB_RT $LAB_DB >/dev/null 2>&1 || true; docker network create lab-rt >/dev/null 2>&1 || true
SDK_DIR=$(mktemp -d); (cd "$SDK_DIR" && npm pack --silent @supabase/supabase-js@2.120.0 >/dev/null && tar xzf ./*.tgz package/dist/umd/supabase.js)
export LAB_SDK="$SDK_DIR/package/dist/umd/supabase.js"
sql() { docker exec -i -e PGPASSWORD=postgres $LAB_DB psql -h localhost -U supabase_admin -d postgres -X -q -v ON_ERROR_STOP=1 "$@"; }
docker run -d --name $LAB_DB --network lab-rt -e POSTGRES_PASSWORD=postgres supabase/postgres:17.6.1.141 >/dev/null
for _ in $(seq 60); do docker logs $LAB_DB 2>&1 | grep -q "init process complete" && sql -c "select 1" >/dev/null 2>&1 && break; sleep 1; done
sql -c "create schema if not exists _realtime"
docker run -d --name $LAB_RT --network lab-rt -p 127.0.0.1:$LAB_PORTA_RT:4000 -e PORT=4000 -e APP_NAME=realtime -e DB_HOST=$LAB_DB -e DB_PORT=5432 \
  -e DB_USER=supabase_admin -e DB_PASSWORD=postgres -e DB_NAME=postgres -e DB_AFTER_CONNECT_QUERY="SET search_path TO _realtime" \
  -e DB_ENC_KEY=1234567890123456 -e DB_ENC_KEY_GCM=12345678901234567890123456789012 -e API_JWT_SECRET=$LAB_SEGREDO -e METRICS_JWT_SECRET=$LAB_SEGREDO \
  -e SECRET_KEY_BASE=$(printf 'laboratorio%.0s' $(seq 8)) -e ERL_AFLAGS="-proto_dist inet_tcp" -e DNS_NODES="''" -e RLIMIT_NOFILE=10000 \
  -e SEED_SELF_HOST=true -e RUN_JANITOR=false -e REGION=local -e SLOT_NAME_SUFFIX=lab supabase/realtime:v2.196.0 /app/bin/server >/dev/null
for _ in $(seq 60); do curl -fso /dev/null "http://127.0.0.1:$LAB_PORTA_RT/" 2>/dev/null && break; sleep 1; done
sql < "$AQUI/banco.sql"
mkdir -p "$(dirname "$SAIDA")"; cod=0
node --test --test-reporter=tap "$AQUI/realtime-protocolo.test.mjs" > "$SAIDA" 2>&1 || cod=$?
grep -E "^(not )?ok|^# (medida|pass|fail)" "$SAIDA" || tail -30 "$SAIDA"; exit $cod
