#!/bin/bash
# D4 · as suítes anteriores (S20-1, S20-2 e acionamento) com d4_decisao_segura.sql aplicado POR CIMA. Uso (raiz): bash decisao-segura-d4/testes/regressao.sh
# Roda numa árvore de trabalho temporária do mesmo commit; os arquivos das suítes anteriores não são alterados no ramo.
cd "$(dirname "$0")/../.."; W=$(mktemp -d)/w; git worktree add -q --detach "$W" HEAD; trap 'git worktree remove --force "$W"' EXIT; rm -rf "$W/decisao-segura-d4"; cp -r decisao-segura-d4 "$W/"; cd "$W"
N=decisao-segura-d4/sql/d4_decisao_segura.sql
sed -i "s#^novo s20_novo s20_hoje;.*#&; ap s20_novo $N#" autonomia-d4/testes/s20.sh; sed -i "s#autonomia-d4/sql/d4_ordem_unica.sql; do#autonomia-d4/sql/d4_ordem_unica.sql $N; do#" acionamento-d4/testes/base.sh
[ "$(git diff --name-only -- autonomia-d4 acionamento-d4 | wc -l)" = 2 ] || { echo "não consegui pôr o SQL por cima"; exit 1; }
L=$(dirname "$W"); PORTA=55691 bash autonomia-d4/testes/s20.sh --sem-mutacoes >"$L/s20" 2>&1 & a=$!; PORTA=55692 bash acionamento-d4/testes/rodar.sh >"$L/ac" 2>&1 & b=$!
r=0; wait $a || r=1; wait $b || r=1
for f in s20 ac; do echo "== $f"; grep -E '^ *(✔|✖|ℹ (pass|fail))|FALHA|não aplicad' "$L/$f" | sed -E 's/ \([0-9.]+ms\)$//'; done; exit $r
