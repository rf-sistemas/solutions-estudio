#!/usr/bin/env bash
# Sobe um PostgreSQL 16 DESCARTÁVEL (pasta temporária, só socket local), aplica a proposta, roda os testes P01..P20
# e o teste de concorrência (30 processos ao mesmo tempo contra o mesmo limite). Apaga tudo no fim.
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$AQUI/../.."
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
TMP="$(mktemp -d)"; chmod 755 "$TMP"
# o PostgreSQL não roda como root: num contêiner como root, usa o usuário de sistema "postgres"
COMO=(); if [ "$(id -u)" = 0 ]; then chown postgres "$TMP"; COMO=(runuser -u postgres --); fi
trap '"${COMO[@]}" "$BIN/pg_ctl" -D "$TMP/d" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
"${COMO[@]}" "$BIN/initdb" -D "$TMP/d" -U teste --auth=trust >/dev/null
"${COMO[@]}" "$BIN/pg_ctl" -D "$TMP/d" -o "-k $TMP -c listen_addresses='' -c max_connections=60" -l "$TMP/log" start >/dev/null
export PGHOST="$TMP" PGUSER=teste PGDATABASE=postgres PGOPTIONS="-c client_min_messages=warning"
psql -q -v ON_ERROR_STOP=1 -f "$RAIZ/sql/custos_ia_proposta.sql"
psql -q -v ON_ERROR_STOP=1 -f "$RAIZ/sql/custos_ia_proposta.sql"     # reaplicar não quebra (idempotente)
PGOPTIONS="-c client_min_messages=notice" psql -q -v ON_ERROR_STOP=1 -f "$AQUI/custos.sql" 2>&1 | sed 's/^psql:[^ ]* //'

# concorrência: limite global de R$ 5,00 para o grupo "carga"; 30 processos × 10 pedidos de R$ 0,07 a R$ 0,19
psql -q -v ON_ERROR_STOP=1 -c "insert into custos_ia.regras (id, dimensao, valor, periodo, limite_micro) values ('CARGA', 'projeto', 'carga', 'dia', 5000000)"
for p in $(seq 1 30); do
  ( for i in $(seq 1 10); do
      v=$(( 70000 + ((p * 7 + i) % 13) * 10000 ))
      psql -q -t -A -v ON_ERROR_STOP=1 -c "select case when (r->>'ok')::boolean then custos_ia.liquidar((r->>'reserva')::bigint, jsonb_build_object('brl_micro', $v))::text else 'recusada' end
        from custos_ia.reservar('{\"ia\":\"gpt-5.4-mini\",\"provedor\":\"openai\",\"rota\":\"externo\",\"funcionario\":\"f$p\",\"projeto\":\"carga\",\"cliente\":\"rf\"}', $v) r" >/dev/null
    done ) &
done
wait
TOTAL=$(psql -t -A -c "select coalesce(sum(brl_micro),0) from custos_ia.lancamentos where projeto = 'carga'")
N=$(psql -t -A -c "select count(*) from custos_ia.lancamentos where projeto = 'carga'")
B=$(psql -t -A -c "select count(*) from custos_ia.alertas where tipo = 'bloqueio' and regra = 'CARGA'")
QUEBRA=$(psql -t -A -c "select coalesce(custos_ia.conferir_livro()::text, 'nenhuma')")
echo "P21 concorrência: $N lançamentos, gasto R\$ $(awk "BEGIN{printf \"%.2f\", $TOTAL/1e6}") de R\$ 5,00; $B recusas; quebra da cadeia: $QUEBRA"
[ "$TOTAL" -le 5000000 ] || { echo "FALHA P21: limite estourado sob concorrência"; exit 1; }
[ "$B" -gt 0 ] || { echo "FALHA P21: nenhuma recusa (o teste não chegou ao limite)"; exit 1; }
[ "$QUEBRA" = "nenhuma" ] || { echo "FALHA P22: cadeia quebrada"; exit 1; }
# adulteração direta (como superusuário, desligando o gatilho) tem de ser acusada pela conferência
psql -q -c "alter table custos_ia.lancamentos disable trigger lanc_imutavel; update custos_ia.lancamentos set brl_micro = brl_micro + 1 where seq = 3; alter table custos_ia.lancamentos enable trigger lanc_imutavel;"
Q=$(psql -t -A -c "select custos_ia.conferir_livro()")
[ "$Q" = "3" ] || { echo "FALHA P23: adulteração não acusada ($Q)"; exit 1; }
echo "P22 cadeia íntegra sob concorrência; P23 adulteração acusada no seq 3"
echo "PG16: TODOS OS TESTES OK"
