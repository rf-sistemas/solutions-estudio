#!/bin/bash
# LABORATÓRIO (PG16 descartável, só socket local; nada alcança o real). A bancada é a da própria nativa (v183/testes/base.sh), lida do git por SHA:
#   BASE=r91 → 919bde4 (r9.1, a do HML) · BASE=r92 → 3123f76 (r9.2) · e085645 = despertar do ChatGPT v0.3, instalado junto, como no HML
# Deixa: jn183 (nativa, sem o retorno), rn (com o retorno instalado e DESLIGADO), $PSQL, $X, $FONTE, $BASEV (pasta v183 da base), $FUNCAO_RN (função encaixada)
QUI=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); export RN=${RN_DIR:-$(cd "$QUI/.." && pwd)}; REPO_GIT=$(git -C "$QUI" rev-parse --show-toplevel); export REPO_GIT
case "${BASE:-r91}" in r91) SB=919bde4a6349c7ec7c2e479f27a70697f833266e;; r92) SB=3123f7601ae6f46de34d9ec4148ed4c4253bc1f2;; *) echo "BASE=r91|r92"; exit 2;; esac
DESP=e085645aade95c904f573e3e745fecafbda7ba8b; for s in $SB $DESP; do git -C "$REPO_GIT" cat-file -e $s 2>/dev/null || git -C "$REPO_GIT" fetch -q origin $s; done
BX=$(mktemp -d); chmod 755 "$BX"; git -C "$REPO_GIT" archive $SB protocolo/joana-integral | tar -x -C "$BX"; export BASEV=$BX/protocolo/joana-integral/v183
# o index.ts real só aceita segredo de 64 hexadecimais: a bancada passa a usar um fictício nesse formato
grep -rl segredo-de-teste "$BASEV/testes" | xargs sed -i "s/segredo-de-teste/$(printf 5e%.0s {1..32})/g"
source "$BASEV/testes/base.sh"; trap 'parar_pg; rm -rf "$T" "$X" "$RC" "$BX"' EXIT
git -C "$REPO_GIT" show $DESP:protocolo/despertar-joana/sql/despertar_joana_v03.sql > "$X/desp.sql"; cp "$RN"/sql/*.sql "$X/"; chmod a+r "$X"/*.sql
# pg_net com fila: a linha só existe se a transação confirmar, como no pg_net real. cron.job.active existe no pg_cron real
echo "create table net.fila (id bigserial primary key, url text, body jsonb, headers jsonb, feito boolean not null default false);
create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql security definer as \$\$ insert into net.fila (url, body, headers) values (url, body, headers) returning id \$\$;
alter table cron.job add column if not exists active boolean not null default true; select cron.schedule('joana-integral-recuperar', '* * * * *', 'select public.joana_integral_recuperar()');" > "$X/net.sql"
for d in jn182 jn183; do ap2 $d "$X/net.sql"; ap2 $d "$X/desp.sql"; done
$PSQL -q -c "create database rn template jn183"; ap2 rn "$X/retorno_nativo.sql"
export FUNCAO_RN=$BX/funcao-rn/; node "$RN/funcao/encaixar.mjs" "$BASEV/funcao" "$FUNCAO_RN" > /dev/null || exit 1
R92=3123f7601ae6f46de34d9ec4148ed4c4253bc1f2; git -C "$REPO_GIT" cat-file -e $R92 2>/dev/null || git -C "$REPO_GIT" fetch -q origin $R92
for n in r9_2 r9_2_volta; do git -C "$REPO_GIT" show $R92:protocolo/joana-integral/v183/joana_integral_v1_8_3_$n.sql > "$X/$n.sql"; done; chmod a+r "$X"/*.sql
