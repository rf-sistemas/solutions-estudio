#!/bin/bash
# D8 · integração D1 × D4 × D7 em LABORATÓRIO — monta o banco integrado num Postgres 16 DESCARTÁVEL (só socket local, sem rede).
# 1. D4 v5.4 (c7ad67c): o próprio testes/base.sh do D4 (cadeia do supabase/ do D4 + d4_joana_estudio.sql + cadastro fictício assinado) → banco d4.
# 2. banco "int" = d4 + Joana integral do D1, NA ORDEM DA IMPLANTAÇÃO: v1 (sql/joana_integral_v1.sql @ebefe36) → o que a implantação
#    experimental tem a mais (apoio-implantado + funções implantadas, solutions-tests 9861c06, só leitura) → v1.1 TST (@ebefe36).
#    Cada passo é aplicado como está no commit do dono; o que falhar fica registrado em $SAIDA_BANCO (é achado de compatibilidade).
# 3. SIMULADO só no laboratório: pg_net (net.http_post vira pg_notify 'd8_net' para o executor local da função) e o segredo do Vault.
# Uso: source bin/banco-integrado.sh   (precisa D4_WT, D1_WT, T_WT; deixa $PSQL e o Postgres no ar; INT_DB=int)
set -euo pipefail
: "${D4_WT:?}" "${D1_WT:?}" "${T_WT:?}"; SAIDA_BANCO=${SAIDA_BANCO:-/dev/stderr}
( cd "$D4_WT"; source joana-estudio-d4/testes/base.sh >/dev/null; trap - EXIT; echo "$PSQL" > "$TMPPG/psql" )
export PSQL=$(cat "$TMPPG/psql") INT_DB=${INT_DB:-int}
$PSQL -q -c "drop database if exists $INT_DB" -c "create database $INT_DB template d4"
JI=$D1_WT/protocolo/joana-integral; AP=$T_WT/homologacao/joana-integral/v11
passo() { local nome=$1; shift; if "$@" > "$TMPPG/passo.log" 2>&1; then echo "OK    $nome" >> "$SAIDA_BANCO"; else echo "FALHA $nome: $(grep -v NOTICE "$TMPPG/passo.log" | head -3 | tr '\n' ' ')" >> "$SAIDA_BANCO"; fi; }
sqlf() { $PSQL -d $INT_DB -q -v ON_ERROR_STOP=1 -1 -f "$1"; }
sqlc() { $PSQL -d $INT_DB -q -v ON_ERROR_STOP=1 -1 -c "$1"; }
# o v1 do D1 traz o próprio prelúdio (extensions/net/vault/papéis) — NÃO se aplica: o banco do D4 já tem os stubs do Supabase
passo "D1 v1 sql/joana_integral_v1.sql sobre o D4 v5.4" sqlf "$JI/sql/joana_integral_v1.sql"
# o apoio do D1 foi escrito para a réplica nua; o banco do D4 já traz prova_eventos (p0 do D1, como no HML) → só o que falta (if not exists)
sed -E 's/^create table (prova_eventos\.)/create table if not exists \1/' "$AP/apoio-implantado.sql" > "$TMPPG/apoio-implantado.sql"
passo "D1 implantado: apoio-implantado.sql (9861c06; prova_eventos já existente no banco do D4)" sqlf "$TMPPG/apoio-implantado.sql"
for f in implantado-funcoes.sql implantado-prova_eventos.sql; do
  python3 -c "
import sys; t=open(sys.argv[1]).read(); parts=[x.strip() for x in t.split('-- ====') if x.strip()]; sys.stdout.write(';\n'.join(parts)+';\n')" "$AP/$f" > "$TMPPG/$f"
  passo "D1 implantado: $f (9861c06)" sqlf "$TMPPG/$f"
done
passo "D1 v1.1 v11/joana_integral_v1_1_tst.sql" sqlf "$JI/v11/joana_integral_v1_1_tst.sql"
# SIMULADO (laboratório): pg_net → NOTIFY ao executor local; segredo de teste no Vault; config de laboratório (url local, sem custo real)
sqlc "create or replace function net.http_post(url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb, headers jsonb default '{}'::jsonb, timeout_milliseconds integer default 5000)
  returns bigint language plpgsql as \$\$ declare i bigint := nextval('net.req_seq'); begin perform pg_notify('d8_net', jsonb_build_object('id', i, 'url', url, 'body', body, 'segredo', headers->>'x-joana-segredo')::text); return i; end \$\$;
  insert into vault.secrets (name, secret) values ('joana_integral_segredo', repeat('d8', 32)) on conflict do nothing;"
# no Supabase, as funções novas do public ganham EXECUTE para service_role pelos privilégios padrão; o PG16 puro não tem isso.
# A v1.1 do D1 conta com esse padrão (só revoga de public/anon/authenticated) → no laboratório a concessão é feita à mão (ver C-6).
sqlc "grant execute on function public.joana_integral_trava(text, jsonb), public.joana_integral_recuperar() to service_role"
echo "OK    laboratório: execute de joana_integral_trava/recuperar para service_role (padrão do Supabase, SIMULADO)" >> "$SAIDA_BANCO"
echo "OK    laboratório: net.http_post → pg_notify('d8_net') e segredo de teste no Vault (SIMULADO)" >> "$SAIDA_BANCO"
