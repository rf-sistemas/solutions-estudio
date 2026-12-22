#!/bin/bash
# D1 · v1.3 sobre o canal do D4 v5.4 (c7ad67c) num Postgres 16 DESCARTÁVEL. Mesmo caminho do laboratório do D8 (dbdacd9, banco-integrado.sh):
# base.sh do próprio D4 → banco d4 → banco "ji" = d4 + Joana integral NA ORDEM DA IMPLANTAÇÃO (v1 → implantado → v1.1) → v1.2 → v1.3.
# Variante "jic3b" = ji + a C-3b do D8 (proposta ao D4). SIMULADO só aqui: pg_net (vira NOTIFY) e o segredo do Vault.
# NÃO concede EXECUTE à mão ao service_role (o D8 precisou): a v1.3 traz a concessão (C-6) e o teste confere.
# Uso: D4_WT=<worktree c7ad67c> D8_CORR=<pasta correcoes do D8> bash bin/banco-d454.sh   → deixa o Postgres no ar em $TMPPG:$PORTA
set -euo pipefail
: "${D4_WT:?}" "${D8_CORR:?}"; J=$(cd "$(dirname "$0")/../.." && pwd)
export TMPPG=${TMPPG:-/tmp/ji-d454} PORTA=${PORTA:-55821}
[ -d "$TMPPG/data" ] && { su postgres -c "/usr/lib/postgresql/16/bin/pg_ctl -D $TMPPG/data stop -m fast" >/dev/null 2>&1 || true; rm -rf "$TMPPG"; }
( cd "$D4_WT"; source joana-estudio-d4/testes/base.sh >/dev/null; trap - EXIT; echo "$PSQL" > "$TMPPG/psql" )
PSQL=$(cat "$TMPPG/psql")
$PSQL -q -c "create database ji template d4"
f() { $PSQL -d ji -q -v ON_ERROR_STOP=1 -1 -f "$1" >/dev/null 2>"$TMPPG/err" || { echo "FALHA $1: $(grep -v NOTICE "$TMPPG/err" | head -3)"; exit 1; }; echo "OK    $(basename "$1")"; }
f "$J/sql/joana_integral_v1.sql"
sed -E 's/^create table (prova_eventos\.)/create table if not exists \1/' "$J/v11/apoio-implantado.sql" > "$TMPPG/apoio.sql"; f "$TMPPG/apoio.sql"
for a in implantado-funcoes.sql implantado-prova_eventos.sql; do
  python3 -c "import sys; t=open(sys.argv[1]).read(); p=[x.strip() for x in t.split('-- ====') if x.strip()]; sys.stdout.write(';\n'.join(p)+';\n')" "$J/v11/$a" > "$TMPPG/$a"; f "$TMPPG/$a"
done
f "$J/v11/joana_integral_v1_1_tst.sql"; f "$J/v12/joana_integral_v1_2_imagens.sql"; f "$J/v13/joana_integral_v1_3_d4.sql"
$PSQL -d ji -q -c "create or replace function net.http_post(url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb, headers jsonb default '{}'::jsonb, timeout_milliseconds integer default 5000)
  returns bigint language plpgsql as \$\$ declare i bigint := nextval('net.req_seq'); begin perform pg_notify('ji_net', body::text); return i; end \$\$;
  insert into vault.secrets (name, secret) values ('joana_integral_segredo', 'segredo-de-teste') on conflict do nothing;
  update joana_memoria.config set valor = '\"http://local/functions/v1/joana-integral-tst\"' where chave = 'url_funcao';
  update joana_memoria.config set valor = 'true' where chave = 'ligada';
  alter table estudio_joana.eventos enable trigger joana_integral_imediato;" >/dev/null
echo "OK    simulado: pg_net → NOTIFY, segredo de teste no Vault, TST ligado"
$PSQL -q -c "create database jic3b template ji"; $PSQL -d jic3b -q -v ON_ERROR_STOP=1 -f "$D8_CORR/C3b-d4-resposta-ligada.sql" >/dev/null && echo "OK    jic3b = ji + C-3b do D8 (proposta ao D4)"
$PSQL -q -c "create database jic3c template ji"; $PSQL -d jic3c -q -v ON_ERROR_STOP=1 -f "$(dirname "$0")/../propostas-d4/C3c-d4-resposta-so-da-mensagem.sql" >/dev/null && echo "OK    jic3c = ji + C-3c do D1 (proposta ao D4: resposta ligada fecha só a sua mensagem)"
# a outra ordem: o D4 v5.4 reaplicado por cima da Joana integral v1.3 (como seria no HML)
$PSQL -q -c "create database ji_ordem template ji"; $PSQL -d ji_ordem -q -v ON_ERROR_STOP=1 -1 -f "$D4_WT/joana-estudio-d4/sql/d4_joana_estudio.sql" >/dev/null 2>"$TMPPG/err" && echo "OK    D4 v5.4 reaplicado depois da v1.3" || echo "FALHA D4 v5.4 depois da v1.3: $(grep -v NOTICE "$TMPPG/err" | head -3)"
