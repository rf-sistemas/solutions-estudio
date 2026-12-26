#!/bin/bash
# D6 · roteiro executável do piloto do D6 no Maestro. SÓ LABORATÓRIO: banco descartável em socket local, rede só em 127.0.0.1, chaves geradas na hora.
# Uso (raiz do repositório): DENO=/caminho/deno D7_TESTS=/clone/solutions-tests bash piloto-maestro-d6/rodar.sh [filtro, ex.: PM-1]
set -eu; cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"; export DENO=${DENO:-$(command -v deno || true)} D4_SQL=${D4_SQL:-8712f73}
git cat-file -e $D4_SQL^{commit} 2>/dev/null || git fetch -q origin claude/d4-comunicacao-consolidada
W=$(mktemp -d /tmp/d6-piloto-XXXXXX); trap 'git worktree remove --force "$W/r" 2>/dev/null || true; rmdir "$W" 2>/dev/null || true' EXIT
git worktree add -q --detach "$W/r" $D4_SQL; rm -rf "$W/r/adaptadores-d4-d8"; cp -r adaptadores-d4-d8 piloto-maestro-d6 "$W/r/"
cd "$W/r"; bash piloto-maestro-d6/testes/${SCRIPT:-casos}.sh "$@"
