#!/usr/bin/env bash
# Núcleo + navegador em grupos paralelos (≈ 1 min 30 s; o cenário "sem resposta" espera de verdade). Uso: bash aprovacao-visual/comunicacao/teste/rodar.sh
cd "$(dirname "$0")" || exit 2; S=$(mktemp -d); trap 'rm -rf "$S"' EXIT
node --test comunicacao.test.cjs > "$S/1" 2>&1 &
for g in 'P-(galaxy|dell|celular)' 'P-situa' 'P-v' 'S-0[1-4]' 'S-0[5-7]' 'S-(08|09|10)'; do node --test --test-name-pattern="$g" comunicacao-e2e.mjs > "$S/$(echo "$g" | tr -dc 'A-Za-z0-9')" 2>&1 & done; wait
grep -hE '^(ok|not ok)|^  error:|^    [A-Z+-].*' "$S"/* | grep -v 'SKIP' ; F=$(grep -hc '^not ok' "$S"/* | paste -sd+ | bc); echo "== $(grep -hE '^ok' "$S"/* | grep -vc SKIP) passaram, $F falharam"; [ "$F" = 0 ]
