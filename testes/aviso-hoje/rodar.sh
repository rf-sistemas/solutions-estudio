#!/bin/bash
# PIL-03 na Central "Hoje" (D7). Usa o laboratório do D1 (Postgres 16 descartável, PostgREST e Realtime simulados, supabase-js de verdade) do commit em
# origem.json, com ESTA árvore no lugar do Estúdio dele. Nada alcança o HML. Uso: DEPS=<pasta com pg, ws, @supabase/supabase-js@2.120.0> bash testes/aviso-hoje/rodar.sh [d1]
#   sem argumento: testes do D7 (T01–T15), junto com os do banco do D1;  d1: a suíte de tela do próprio D1 sobre o módulo que está aqui.
#   JUNTO=<ramo ou commit>: antes, junta esse ramo a esta árvore, só no laboratório (precisa estar tudo em commit).
set -euo pipefail
R=$(cd "$(dirname "$0")/../.." && pwd); cd "$R"; : "${DEPS:?informe DEPS}"; C=$(sed -E 's/.*"commit": "([0-9a-f]{40})".*/\1/;q' testes/aviso-hoje/origem.json)
for c in "$C" 4b4bd02 3ff0307 e085645; do git cat-file -e "$c^{commit}" 2>/dev/null || { echo "falta o commit $c (git fetch)"; exit 1; }; done
L=$(mktemp -d); chmod 755 "$L"; trap 'git worktree remove --force "$L/w" >/dev/null 2>&1; git worktree prune; rm -rf "$L"' EXIT
git worktree add -q --detach "$L/w" HEAD; W=$L/w
if [ -n "${JUNTO:-}" ]; then git -C "$W" -c user.name=lab -c user.email=lab@lab.invalid merge -q --no-edit "$JUNTO" || { echo "NÃO JUNTA com $JUNTO"; git -C "$W" diff --name-only --diff-filter=U; exit 1; }; echo "== junto com $JUNTO"
else for f in $(git diff --name-only --diff-filter=d HEAD; git ls-files --others --exclude-standard); do mkdir -p "$W/$(dirname "$f")"; cp "$f" "$W/$f"; done; fi   # o que ainda não está em commit também é testado
meu=$(sha256sum < aviso-imediato/aviso-imediato.js); git archive "$C" aviso-imediato | tar -x -C "$W"; cp aviso-imediato/aviso-imediato.js "$W/aviso-imediato/"
[ "$meu" = "$(git show "$C:aviso-imediato/aviso-imediato.js" | sha256sum)" ] || { echo "aviso-imediato.js difere do D1 $C"; exit 1; }; echo "== módulo do D1 ${C:0:7}: cópia exata"
if [ "${1:-}" = d1 ]; then git show "$C^:index.html" > "$W/index.html"   # o patch do D1 é sobre o index.html de onde ele saiu
else cp testes/aviso-hoje/hoje.test.mjs "$W/aviso-imediato/testes/tela.test.mjs"; fi
[ -z "${SO:-}" ] || sed -i "s/\"^T0\"/\"^$SO\"/; s/\"^T\[12\]\"/\"^$SO\"/" "$W/aviso-imediato/testes/rodar.sh"   # SO=T15: só esse caso de tela
bash "$W/aviso-imediato/testes/rodar.sh"
