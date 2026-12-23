#!/bin/bash
# D4 · S20 — roda a suíte ORIGINAL do D3 (solutions-tests 98d7424, sem alterar nenhum arquivo dela) sobre as correções do D4.
# Uso: bash autonomia-d4/testes/suite-d3.sh <clone do solutions-tests> <commit do ramo claude/d4-s20-motor> [porta|sem-porta]
#   porta      aplica as três propostas da Central (inclusive a recusa da entrega na própria Central)
#   sem-porta  tudo menos d4_projeto_repositorio.sql: mostra que só o passo já barra o S20-1 (é o que o teste ISO-4 do D3 mede)
set -uo pipefail; ST=$(cd "$1" && pwd); export MOTOR=$2; MODO=${3:-porta}; D4R=$(cd "$(dirname "$0")/../.." && pwd)
X=$(mktemp -d); chmod 755 $X; P=homologacao/od016/sol20-botao-01-20261222; git -C "$ST" archive 98d7424 $P | tar -x -C $X; Q=$X/$P
export PASSO=$(git -C "$D4R" rev-parse HEAD); source "$Q/ambiente/montar.sh" "$D4R"; set +e
for d in d4v16sem d4v16; do for f in d4_central_seguro d4_projeto_repositorio d4_ordem_unica; do [ $MODO/$f = sem-porta/d4_projeto_repositorio ] && continue
  $PSQL -d $d -q -v ON_ERROR_STOP=1 -f "$D4R/autonomia-d4/sql/$f.sql" >/dev/null 2>"$LAB/e" || { echo "FALHA $f"; cat "$LAB/e"; exit 1; }; done; done
node --test --test-reporter=spec "$Q"/testes/{conferidor,coletor-git,maestro,motor,central}.test.mjs | sed -E 's/ \([0-9.]+ms\)//' | grep -E '^(✔|✖|⚠|ℹ (tests|pass|fail|todo))' | awk '!v[$0]++'
for x in maestro passo canal motor; do git -C "$D4R" worktree remove --force "$LAB/$x"; done
