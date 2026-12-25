#!/bin/bash
# DENO=/caminho/deno-2.1.4 bash validade-pos-janela/testes/recuperacao-d7.sh   A suíte de vencimento do D7 (a9b6654, sem alteração nos casos) com o validade.sql no banco. ~50 s.
# SQL=arquivo troca a peça (ex.: a de 8a95c8b, para ver VE-01 e VE-03 reprovarem); SQL= (vazio) roda sem ela. A bancada do D7 não aceita Deno mais novo que o dela: npm i deno@2.1.4.
set -uo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); RZ=$(cd "$AQUI/../.." && pwd); SD=a9b66545b48eb77f09d2a41f463028924a6534cb; export VALIDADE=${SQL-$AQUI/../sql/validade.sql}
git -C "$RZ" cat-file -e $SD 2>/dev/null || git -C "$RZ" fetch -q origin $SD; W=$(mktemp -d); trap 'cd /; git -C "$RZ" worktree remove --force "$W/d7"; rm -rf "$W"' EXIT; git -C "$RZ" worktree add -q --detach "$W/d7" $SD || exit 1
echo '[ -z "${VALIDADE:-}" ] || { cp "$VALIDADE" "$TMP/validade.sql"; chmod a+r "$TMP/validade.sql"; ap d7base "$TMP/validade.sql"; }' >> "$W/d7/adaptadores-d4-d8/testes/base.sh"
cd "$W/d7" && DENO_DIR=${DENO_DIR:-$W/deno} PARTES=${PARTES:-4} PORTA=${PORTA:-57300} bash adaptadores-d4-d8/testes/vencimento.sh "$@" 2>&1 | grep -v '^Download'; exit ${PIPESTATUS[0]}
