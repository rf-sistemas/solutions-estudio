#!/bin/bash
# D7 · a vigia deste commit com a Edge v31 (2e536f5) e os alertas do D8 (0d7bad7), na bancada da validação dele (c87b5ba), sem alterar nada dele: a troca é feita numa cópia descartável.
# Uso (raiz): DENO=<2.1.4> DENO29=<pasta com o deno 2.9.10> DEPS=<pasta com npm i http_ece> bash adaptadores-d4-d8/testes/limites-v31.sh [filtro]
# O IV-10 do D8 TEM de reprovar aqui: ele registra o alerta falso que esta vigia corrige.
R=$(git rev-parse --show-toplevel); C=$(mktemp -d); chmod 755 "$C"; trap 'cd /; git -C "$R" worktree remove --force "$C/w" 2>/dev/null; rm -rf "$C"' EXIT
git cat-file -e c87b5baf^{commit} 2>/dev/null || git fetch -q origin claude/d8-validacao-alertas-v31
git worktree add -q --detach "$C/w" c87b5baf || exit 1; T=alertas-vigia-d8-validacao-v31/testes; install -m 644 "$R/adaptadores-d4-d8/operacao/vigia.sql" "$C/vigia.sql"
sed -i "s#^VIGIA=adaptadores-d4-d8/operacao/vigia.sql;.*#VIGIA=$C/vigia.sql#" "$C/w/$T/base.sh"; grep -q "^VIGIA=$C" "$C/w/$T/base.sh" || { echo "a bancada do D8 mudou"; exit 1; }
cat "$R/adaptadores-d4-d8/testes/limites-v31.mjs" >> "$C/w/$T/interacoes.test.mjs"; cd "$C/w"
[ -n "${1:-}" ] || bash $T/instalacao.sh | grep -E '^(✔|✖)'
bash $T/interacoes.sh "$@"
