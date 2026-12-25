#!/bin/bash
# D7 · prova da pts-hml v2.14-d3 com a rota do painel. PostgreSQL 16 descartável pela bancada do D1 (1e59dea), sem mudá-la.
# Uso: DENO=<deno 2.9.10> bash publicacao-unica-d7/testes/central.sh <clone do solutions-tests>      A pasta temporária fica em /tmp.
exec </dev/null; set -uo pipefail; AQ=$(cd "$(dirname "$0")" && pwd); REPO_D7=$(cd "$AQ/../.." && pwd); TES=$(cd "$1" && pwd); L=$(mktemp -d); chmod 755 "$L"
git -C "$REPO_D7" worktree add -q --detach "$L/d1" 1e59dea || exit 1
bash "$AQ/../central/montar.sh" "$REPO_D7" "$TES" "$L/m" || exit 1; cp "$L/m/SHA256SUMS" "${SAIDA_HASHES:-/dev/null}"
( source "$L/d1/painel-operacional/testes/base.sh"; export MONTADAS=$L/m D1_TESTES=$L/d1/painel-operacional/testes; $RODAR_NODE --test-timeout=90000 "$AQ/central.test.mjs" ) > "$L/saida" 2>&1; r=$?
if [ -n "${DEPURAR:-}" ]; then cat "$L/saida"; else grep -E '^(not )?ok|^# (\\# )?CP|^# (pass|fail) |^  error|^    [+-]|PARAR' "$L/saida"; fi
git -C "$REPO_D7" worktree remove --force "$L/d1"; exit $r
