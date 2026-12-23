#!/usr/bin/env bash
# D7 · prova de ida e volta da Joana na conversa do Estúdio com o canal do D4 v4 (9835cf8). Só laboratório, nada sai da máquina.
# Monta (se faltar) os worktrees do D4 @9835cf8 e do D8 @3589450, sobe o Postgres 16 DESCARTÁVEL pelo testes/base.sh do PRÓPRIO D4
# (cadastro fictício assinado por passkey de teste) e roda testes/joana/ida-e-volta.test.mjs. Uso: bash testes/joana/rodar-v4.sh [saida.txt]
set -euo pipefail
RAIZ=$(cd "$(dirname "$0")/../.." && pwd); SAIDA=${1:-$RAIZ/testes/joana/saidas/sol-joana-ida-e-volta-v4.txt}
D4_WT=${D4_WT:-/tmp/d7-wt-d4-9835cf8}; D8_WT=${D8_WT:-/tmp/d7-wt-d8-3589450}
for par in "$D4_WT:9835cf8:claude/d4-joana-estudio-maestro" "$D8_WT:3589450:claude/d8-estudio-integral"; do
  IFS=: read -r wt c ramo <<<"$par"
  git -C "$RAIZ" cat-file -e "$c" 2>/dev/null || git -C "$RAIZ" fetch -q origin "$ramo"
  [ -d "$wt" ] || git -C "$RAIZ" worktree add -q --detach "$wt" "$c"
done
git -C "$RAIZ" cat-file -e c4fa4e3 2>/dev/null || git -C "$RAIZ" fetch -q origin claude/d8-encaixe-c7-anexos   # encaixe com a C-7 de anexos (J-00)
git -C "$RAIZ" cat-file -e 5e13325 2>/dev/null || git -C "$RAIZ" fetch -q origin claude/d1-v16-prot || true
cd "$D4_WT"; export TMPPG=$(mktemp -d) PORTA=${PORTA:-55710}
source joana-estudio-d4/testes/base.sh >/dev/null
export D4_PSQL="$PSQL" D4_DB=d4 D4_WT D8_WT
cd "$RAIZ"; mkdir -p "$(dirname "$SAIDA")"
node --test --test-concurrency=1 testes/joana/ida-e-volta.test.mjs > "$SAIDA" 2>&1 || true
grep -E "^(not )?ok|^# (pass|fail)" "$SAIDA"
