#!/bin/bash
# ORD-20261227-7N61AYDE · bash joana-classificacao/testes/rodar.sh   (Node 22+, PostgreSQL 16; SOLUTIONS_TESTS = clone privado de rf-sistemas/solutions-tests)
# Sobe um PG16 descartável só em socket local, busca no solutions-tests (privado) a função em uso (2bc9f2e) e os dados reais (0ed2dc2), e roda: antes (defeito), depois, SQL/paridade e defeitos plantados.
AQ=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd); RG=$(git -C "$AQ" rev-parse --show-toplevel); ST=${SOLUTIONS_TESTS:-$RG/../solutions-tests}; [ -d "$ST" ] || ST=/home/claude/solutions-tests
for s in 2bc9f2e 0ed2dc2; do git -C "$ST" cat-file -e $s^{commit} 2>/dev/null || { echo "FALTA o commit $s em SOLUTIONS_TESTS"; exit 1; }; done
T=$(mktemp -d); chmod 755 "$T"; PGB=$(ls -d /usr/lib/postgresql/16/bin 2>/dev/null || dirname "$(command -v initdb)"); export PATH=$PGB:$PATH
FU=homologacao/od016/funcao-em-uso-v23; DA=homologacao/od016/ord-20261227-7n61ayde
git -C "$ST" archive 2bc9f2e $FU | tar -x -C "$T"; rm -f "$T/$FU"/{SHA256SUMS,LEIA-ME.md,versao.json}; git -C "$ST" archive 0ed2dc2 $DA | tar -x -C "$T"
export FUNCAO_ANTES="$T/$FU" INCIDENTES="$T/$DA/mensagens-incidentes.json" SQL_LEITURA="$T/$DA/sql-leitura" FUNCAO="$T/fn"
node "$AQ/encaixar.mjs" "$FUNCAO_ANTES" "$FUNCAO" || exit 1
U=postgres; [ "$(id -u)" = 0 ] && { chown -R postgres "$T"; RUN="su postgres -c"; } || RUN="bash -c"
$RUN "$PGB/initdb -D $T/pg -A trust -U $U > /dev/null && $PGB/pg_ctl -D $T/pg -o '-k $T -p 56478 -c listen_addresses=' -l $T/pg.log start > /dev/null" || exit 1
trap '$RUN "$PGB/pg_ctl -D $T/pg stop -m immediate" > /dev/null 2>&1; rm -rf "$T"' EXIT; export PGHOST=$T PGPORT=56478 PGUSER=$U
r() { node --test --test-reporter=spec "$@" 2>&1 | sed -E 's/ \([0-9.]+ms\)//' | grep -E '^(✔|✖|﹣)|^ℹ (tests|pass|fail|todo)' | awk '!v[$0]++'; }
echo "== antes: função em uso sem encaixe (C-01..03 e L-01 TÊM de falhar)"; FUNCAO=$FUNCAO_ANTES r "$AQ/testes/classificacao.test.mjs" | grep -E '^✖ [CL]|^ℹ (pass|fail)'
echo "== depois: classificação, contraprovas e motivo do limite"; r "$AQ/testes/classificacao.test.mjs"
echo "== SQL em PG16 descartável, paridade JS/SQL, volta e tela"; r "$AQ/testes/sql.test.mjs"
echo "== defeitos plantados"; bash "$AQ/testes/mutacoes.sh"
