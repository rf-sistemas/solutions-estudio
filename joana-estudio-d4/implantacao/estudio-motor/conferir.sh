#!/bin/bash
# D4 · Demanda 20 · 3ª missão — confere, sem rede e sem alterar nada, que o index.ts implantável desta pasta é EXATAMENTE o estudio-motor
# implantado no HML (59075ff, = SOL v11 418354e = SOL v12 96b1317) mais as inserções da guarda v4 (8 linhas, nenhuma removida; guarda-sobre-59075ff.patch).
# S20-6: depois dela entra publicacao-sobre-9835cf8.patch (a publicação exige a passkey do Renato; este patch troca linhas de publicar/aprovar).
# Uso (da raiz do repositório): bash joana-estudio-d4/implantacao/estudio-motor/conferir.sh
set -euo pipefail
R=$(cd "$(dirname "$0")/../../.." && pwd); I="$R/joana-estudio-d4/implantacao/estudio-motor"; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
for c in 59075ff 418354e 96b1317; do
  git -C "$R" cat-file -e "$c" 2>/dev/null || { echo "aviso: $c ausente no clone (git fetch origin $c)"; continue; }
  git -C "$R" show "$c:supabase/functions/estudio-motor/index.ts" > "$T/index.ts"
  (cd "$T" && git apply "$I/guarda-sobre-59075ff.patch") || { echo "FALHA: o patch não aplica em $c"; exit 1; }
  (cd "$T" && git apply "$I/publicacao-sobre-9835cf8.patch") || { echo "FALHA: o patch do S20-6 não aplica em $c"; exit 1; }
  cmp -s "$T/index.ts" "$I/index.ts" && echo "ok: $c + guarda-sobre-59075ff.patch + publicacao-sobre-9835cf8.patch = implantacao/estudio-motor/index.ts" || { echo "FALHA: diferente em $c"; exit 1; }
done
echo "inserções: $(grep -c '^+[^+]' "$I/guarda-sobre-59075ff.patch") linhas; remoções: $(grep -c '^-[^-]' "$I/guarda-sobre-59075ff.patch" || true)"
