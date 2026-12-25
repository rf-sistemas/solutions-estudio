#!/bin/bash
# D7 · a tela do Maestro publicada por este ramo × a pts-hml montada (Edge inteira em Deno) × o banco com os 19 passos do D4. Tudo descartável e local; nada alcança o HML.
# Usa a bancada do D4 (8c5430d), sem mudá-la. Uso: DENO=<deno 2.9.10> TESTS=<clone do solutions-tests> [FOTOS=<pasta>] bash publicacao-unica-d7/testes/maestro.sh
exec </dev/null; AQ=$(cd "$(dirname "$0")" && pwd); export RAIZ_PUB=$(git -C "$AQ" rev-parse --show-toplevel); L=$(mktemp -d); chmod 755 "$L"
git -C "$RAIZ_PUB" worktree add -q --detach "$L/d4" 8c5430d || exit 1
source "$L/d4/rota-aprovacao-d4/testes/base.sh"; trap 'fim_lab 2>/dev/null; git -C "$RAIZ_PUB" worktree remove --force "$L/d4"' EXIT
bash "$AQ/../central/montar.sh" "$R" "$TESTS" "$L/m" || exit 1; export MONTADAS=$L/m APOIO=$B/suite
# o autenticador do navegador devolve a credencial em base64url exato; a da bancada tem bits que sobram no último caractere
sed -i 's/credencial-de-teste-d4/credencial-de-teste-dw/' "$S_/testes/apoio/assinar.mjs"; mkdir -p "$B/suite/pub"; cp "$AQ/maestro.test.mjs" "$B/suite/pub/"; chmod -R a+rX "$B" "$L"
$NODE_I2 --test-timeout=110000 ${SO:+--test-name-pattern="$SO"} "$B/suite/pub/maestro.test.mjs" > "$L/saida" 2>&1; r=$?
if [ -n "${DEPURAR:-}" ]; then cat "$L/saida"; else sed '/failing tests/,$d' "$L/saida" | grep -E '^(✔|✖|#|ℹ (pass|fail))' | sed -E 's/ \([0-9.]+ms\)$//'; sed -n '/failing tests/,$p' "$L/saida" | head -60; fi; exit $r
