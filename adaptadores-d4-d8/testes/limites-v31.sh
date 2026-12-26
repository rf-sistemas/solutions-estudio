#!/bin/bash
# D7 · a vigia deste commit com a Edge v31 (2e536f5) e os alertas do D8, na bancada dele, tudo do 9cc23f9, sem alterar nada dele: a troca é feita numa cópia descartável.
# Uso (raiz): DENO=<2.1.4> DENO29=<pasta com o deno 2.9.10> DEPS=<pasta com npm i http_ece> bash adaptadores-d4-d8/testes/limites-v31.sh [filtro]
R=$(git rev-parse --show-toplevel); C=$(mktemp -d); chmod 755 "$C"; trap 'cd /; git -C "$R" worktree remove --force "$C/w" 2>/dev/null; rm -rf "$C"' EXIT
git cat-file -e 9cc23f93^{commit} 2>/dev/null || git fetch -q origin claude/d8-alertas-vigia-ef74a75
git worktree add -q --detach "$C/w" 9cc23f93 || exit 1; T=alertas-vigia-d8-validacao-v31/testes; install -m 644 "$R/adaptadores-d4-d8/operacao/vigia.sql" "$C/vigia.sql"
sed -i "s#^VIGIA=adaptadores-d4-d8/operacao/vigia.sql;.*#VIGIA=$C/vigia.sql#" "$C/w/$T/base.sh"; grep -q "^VIGIA=$C" "$C/w/$T/base.sh" || { echo "a bancada do D8 mudou"; exit 1; }
cat "$R/adaptadores-d4-d8/testes/limites-v31.mjs" >> "$C/w/$T/interacoes.test.mjs"; cd "$C/w"
[ -n "${1:-}" ] || bash $T/instalacao.sh | grep -E '^(✔|✖)'
bash $T/interacoes.sh "$@"
