#!/bin/bash
# Ensaio da função estudio-joana no Deno (Supabase simulado + banco v4 descartável). Uso: bash …/ensaio/ensaiar.sh [--wrapper]
# Deno: use o do sistema ou DENO=<caminho>. Sem Deno: (mkdir -p /tmp/denoi && cd /tmp/denoi && npm i deno@2) e DENO=/tmp/denoi/node_modules/.bin/deno
set -euo pipefail
E=$(cd "$(dirname "$0")" && pwd); C=$(cd "$E/../.." && pwd)
node "$C/alheios.mjs" "$C/.alheios" >/dev/null 2>&1
source "$C/bin/banco-laboratorio.sh"
node --no-warnings "$E/ensaiar.mjs" "$@"
