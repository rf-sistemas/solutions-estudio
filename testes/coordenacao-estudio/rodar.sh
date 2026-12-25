#!/bin/bash
# D7 e D8 · coordenação pela Joana no Estúdio. Uso (raiz): bash testes/coordenacao-estudio/rodar.sh    Postgres 16 e Chromium; tudo descartável e local.
# O D4 é lido do commit fixado, numa cópia temporária; nada dele é alterado.
set -uo pipefail; cd "$(dirname "$0")/../.."; R=$PWD; T=$R/testes/coordenacao-estudio; export D4_COMMIT=${D4_COMMIT:-e1ea322}   # D4 com a rota interromper (ramo claude/d4-interromper)
git cat-file -e $D4_COMMIT^{commit} 2>/dev/null || git fetch -q origin claude/d4-interromper
export D4_WT=$(mktemp -d)/d4; git worktree add -q --detach "$D4_WT" $D4_COMMIT || exit 1; chmod -R a+rX "$(dirname "$D4_WT")"; S=$(mktemp -d)
N="node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-force-exit --test-timeout=90000"
F=(${1:+--test-name-pattern="$1"})   # filtro opcional pelo nome; sem ele, a tela é dividida em dois grupos
if [ -n "${1:-}" ]; then G1=("${F[@]}"); G2=(--test-name-pattern="^nenhum$"); G3=("${G2[@]}"); else G1=(--test-name-pattern="^T-0[1-8]"); G2=(--test-name-pattern="^T-(09|1)"); G3=(--test-name-pattern="^T-2"); fi
if [ -n "${MUTACOES:-}" ]; then (cd "$D4_WT"; PORTA=55771; source coordenacao-d4/testes/base.sh >/dev/null; node $T/mutacoes.mjs); r=$?; git worktree remove --force "$D4_WT"; exit $r; fi   # defeitos plantados
$N "${F[@]}" $T/nucleo.test.mjs > $S/1 2>&1 & a=$!
(cd "$D4_WT"; PORTA=55771; source coordenacao-d4/testes/base.sh; [ -z "${RETRATO:-}" ] || node --experimental-strip-types --no-warnings $T/retrato.mjs; $N "${G1[@]}" $T/d4-coordenacao.test.mjs) > $S/2 2>&1 & b=$!
(cd "$D4_WT"; PORTA=55791; source coordenacao-d4/testes/base.sh; $N "${G2[@]}" $T/d4-coordenacao.test.mjs) > $S/4 2>&1 & e=$!
(cd "$D4_WT"; PORTA=55811; source coordenacao-d4/testes/base.sh; $N "${G3[@]}" $T/d4-coordenacao.test.mjs) > $S/6 2>&1 & h=$!
(cd "$D4_WT"; PORTA=55781; source decisao-segura-d4/testes/base.sh; $N "${F[@]}" $T/d4-interrupcao.test.mjs) > $S/3 2>&1 & c=$!
(cd "$D4_WT"; PORTA=55801; source coordenacao-d4/testes/base.sh; $N "${F[@]}" $T/d8-porta.test.mjs) > $S/5 2>&1 & d=$!
ok=0; for p in $a $b $c $d $e $h; do wait $p || ok=1; done
cat $S/1 $S/2 $S/4 $S/6 $S/3 $S/5 | sed '/failing tests/,$d' | grep -E '^(✔|✖|﹣)' | sed -E 's/ \([0-9.]+ms\)$//'; [ $ok = 0 ] || { sed -n '/failing tests/,$p' $S/*; }
git worktree remove --force "$D4_WT"; exit $ok
