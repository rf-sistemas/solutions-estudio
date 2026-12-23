#!/usr/bin/env bash
# D1 · validação CONJUNTA da consolidação da Joana (ramo claude/d1-joana-consolidada). Só laboratório: Postgres 16 DESCARTÁVEL, prints fictícios,
# modelo simulado; nada sai da máquina. Uso: bash testes/joana/rodar-consolidada.sh [saida.txt]
#   1. worktree do D4 v5.5 + C-3c (1b25853) com os 4 arquivos deste ramo (C-8/C-9/C-10) por cima; worktree do D8 (3589450) para o anfitrião
#   2. banco: protocolo/joana-integral/v15/bin/banco-d455.sh (base do D4 + D4 deste ramo + Joana integral v1 → v1.4 → v1.5)
#   3. node --test testes/joana/consolidada.test.mjs
# Precisa de protocolo/joana-integral/v11/{apoio-implantado.sql,implantado-*.sql} (cópia conferida da implantação; ficam no repositório privado
# solutions-tests 9861c06 — APOIO_V11=<pasta> aponta para elas) e do pg (npm i em protocolo/joana-integral ou PG_MODULO=<…/pg/lib/index.js>).
set -euo pipefail
RAIZ=$(cd "$(dirname "$0")/../.." && pwd); SAIDA=${1:-$RAIZ/testes/joana/saidas/consolidada.txt}
D4_WT=${D4_WT:-/tmp/d1-wt-d4-c3c}; D8_WT=${D8_WT:-/tmp/d7-wt-d8-3589450}
git -C "$RAIZ" cat-file -e 1b25853 2>/dev/null || git -C "$RAIZ" fetch -q origin claude/d4-v55-c3c
git -C "$RAIZ" cat-file -e 3589450 2>/dev/null || git -C "$RAIZ" fetch -q origin claude/d8-estudio-integral
[ -d "$D4_WT" ] || git -C "$RAIZ" worktree add -q --detach "$D4_WT" 1b25853
[ -d "$D8_WT" ] || git -C "$RAIZ" worktree add -q --detach "$D8_WT" 3589450
for f in sql/d4_joana_estudio.sql nucleo/cliente-estudio.mjs rota/estudio-joana.ts adaptador/canal-joana-d4.mjs; do cp "$RAIZ/joana-estudio-d4/$f" "$D4_WT/joana-estudio-d4/$f"; done
J=${J:-$RAIZ/protocolo/joana-integral}
export TMPPG=${TMPPG:-/tmp/d1-consolidada} PORTA=${PORTA:-55851}
D4_WT="$D4_WT" TMPPG="$TMPPG" PORTA="$PORTA" bash "$J/v15/bin/banco-d455.sh" >/dev/null
# v1.6 (JOANA_V=v16): a porta do painel por cima do banco "ji"; a função da Joana passa a ser a da v1.6
case "${JOANA_V:-v15}" in v16|v17|v18) psql -X -h "$TMPPG" -p "$PORTA" -U postgres -d ji -q -v ON_ERROR_STOP=1 -f "$J/v16/joana_integral_v1_6_painel.sql" >/dev/null;; esac
# v1.7 (JOANA_V=v17): memória única e painel ampliado por cima da v1.6
case "${JOANA_V:-v15}" in v17|v18) psql -X -h "$TMPPG" -p "$PORTA" -U postgres -d ji -q -v ON_ERROR_STOP=1 -f "$J/v17/joana_integral_v1_7_continuidade.sql" >/dev/null;; esac
# v1.8 (JOANA_V=v18): índice e busca de longo prazo por cima da v1.7
if [ "${JOANA_V:-v15}" = "v18" ]; then psql -X -h "$TMPPG" -p "$PORTA" -U postgres -d ji -q -v ON_ERROR_STOP=1 -f "$J/v18/joana_integral_v1_8_busca.sql" >/dev/null; fi
# v1.8.1: ajustes da homologação real por cima da v1.8 (quando o arquivo existir)
if [ "${JOANA_V:-v15}" = "v18" ] && [ -f "$J/v18/joana_integral_v1_8_1_ajustes.sql" ]; then psql -X -h "$TMPPG" -p "$PORTA" -U postgres -d ji -q -v ON_ERROR_STOP=1 -f "$J/v18/joana_integral_v1_8_1_ajustes.sql" >/dev/null; fi
export JOANA_V=${JOANA_V:-v15}
export D4_PSQL="psql -X -h $TMPPG -p $PORTA -U postgres" D4_DB=ji D4_WT D8_WT
export JI_CONN="{\"host\":\"$TMPPG\",\"port\":$PORTA,\"user\":\"postgres\",\"database\":\"ji\"}"
mkdir -p "$(dirname "$SAIDA")"
RESULTADO="${SAIDA%.txt}.json" node --test --test-concurrency=1 ${PADRAO:+--test-name-pattern="$PADRAO"} testes/joana/consolidada.test.mjs > "$SAIDA" 2>&1 || true
grep -E "^(not )?ok|^# (pass|fail)" "$SAIDA"
