#!/bin/bash
# D7 · roda um teste do pacote sobre o banco do D4 na versão vigente (db6f67a, com a fila corrigida), sem tocar na pasta de trabalho.
# Uso (raiz do repositório): DENO=/caminho/deno D7_TESTS=/clone/solutions-tests bash adaptadores-d4-d8/testes/sobre.sh <script.sh> [argumentos]
# Monta uma cópia temporária do commit do D4 com a pasta adaptadores-d4-d8 DAQUI por cima e apaga a cópia no fim.
set -eu; cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"; D4_SQL=${D4_SQL:-db6f67a}
git cat-file -e $D4_SQL^{commit} 2>/dev/null || git fetch -q origin claude/d4-fila-canceladas
W=$(mktemp -d /tmp/d7-sobre-XXXXXX); trap 'git worktree remove --force "$W/r" 2>/dev/null || true; rmdir "$W" 2>/dev/null || true' EXIT
git worktree add -q --detach "$W/r" $D4_SQL; rm -rf "$W/r/adaptadores-d4-d8"; cp -r adaptadores-d4-d8 "$W/r/"
S=$1; shift; (cd "$W/r" && bash "adaptadores-d4-d8/testes/$S" "$@")
