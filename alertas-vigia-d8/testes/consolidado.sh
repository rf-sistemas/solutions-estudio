#!/bin/bash
# D8 · só as interações novas: vigia do D7 a9b6654 (ordem_vencendo) e comunicação consolidada do D4 39df072. Uso (raiz): DENO=... DEPS=... bash alertas-vigia-d8/testes/consolidado.sh
# A versão junta é montada numa cópia descartável (árvore a9b6654 + 39df072, sem conflito e sem criar commit). TUDO=1 roda também os casos já aprovados.
set -e; cd "$(git rev-parse --show-toplevel)"; RAIZ=$PWD; W=$(mktemp -d); P=${PORTA:-56391}; N=${TUDO:+AV-}; N=${N:-'AV-(2[4-9]|30)'}; arvore=$(git merge-tree --write-tree a9b6654 39df072)
trap 'cd /; git -C "$RAIZ" worktree remove --force "$W/r" 2>/dev/null; rm -rf "$W"' EXIT; git worktree add -q --detach --no-checkout "$W/r" HEAD; chmod 755 "$W"; git -C "$W/r" read-tree -u --reset "$arvore"; rm -rf "$W/r/alertas-vigia-d8"; cp -r alertas-vigia-d8 "$W/r/"; set +e; F=0
parte() { env "${@:3}" SO=${SO:-banco} bash alertas-vigia-d8/testes/rodar.sh "$2" > "$W/$1" 2>&1; echo $? > "$W/$1.f"; }
PORTA=$P parte 1 "$N" & cd "$W/r"; PORTA=$((P + 1)) parte 2 "$N" NOVAS=1 CONJUNTO=1 & PORTA=$((P + 2)) SO=mutacoes parte 3 "$([ -n "${TUDO:-}" ] && echo . || echo 'AV-2[4-9]')" NOVAS=1 & wait
t=("" "sobre a a9b6654 sozinha (coordenação 3e2fb8c, despertar v0.3)" "com a comunicação consolidada 39df072 (coordenação 95f4e26, despertar v0.3.1, canal contínuo ligado)" "defeitos plantados nas linhas novas")
for k in 1 2 3; do echo "== $k. ${t[$k]}"; grep -v '^== ' "$W/$k"; [ "$(cat "$W/$k.f")" = 0 ] || F=1; done
[ $F = 0 ] && echo "RESULTADO: tudo certo" || echo "RESULTADO: HÁ FALHA"; exit $F
