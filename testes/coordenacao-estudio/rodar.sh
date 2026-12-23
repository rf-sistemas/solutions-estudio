#!/bin/bash
# D7 · coordenação pela Joana no Estúdio. Uso (raiz): bash testes/coordenacao-estudio/rodar.sh    Postgres 16 e Chromium; tudo descartável e local.
# O D4 é lido do commit fixado, numa cópia temporária; nada dele é alterado.
set -uo pipefail; cd "$(dirname "$0")/../.."; R=$PWD; T=$R/testes/coordenacao-estudio; export D4_COMMIT=2ca9fc4
git cat-file -e $D4_COMMIT^{commit} 2>/dev/null || git fetch -q origin claude/d4-coordenacao-joana
export D4_WT=$(mktemp -d)/d4; git worktree add -q --detach "$D4_WT" $D4_COMMIT || exit 1; chmod -R a+rX "$(dirname "$D4_WT")"; S=$(mktemp -d)
N="node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-force-exit --test-timeout=60000"
F=(${1:+--test-name-pattern="$1"})   # filtro opcional pelo nome
$N "${F[@]}" $T/nucleo.test.mjs > $S/1 2>&1 & a=$!
(cd "$D4_WT"; PORTA=55771; source coordenacao-d4/testes/base.sh; $N "${F[@]}" $T/d4-coordenacao.test.mjs) > $S/2 2>&1 & b=$!
(cd "$D4_WT"; PORTA=55781; source decisao-segura-d4/testes/base.sh; $N "${F[@]}" $T/d4-interrupcao.test.mjs) > $S/3 2>&1 & c=$!
ok=0; for p in $a $b $c; do wait $p || ok=1; done
cat $S/1 $S/2 $S/3 | sed '/failing tests/,$d' | grep -E '^(✔|✖)' | sed -E 's/ \([0-9.]+ms\)$//'; [ $ok = 0 ] || { sed -n '/failing tests/,$p' $S/*; }
git worktree remove --force "$D4_WT"; exit $ok
