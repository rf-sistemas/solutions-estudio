#!/bin/bash
# Suítes do painel, um processo por teste, 3 de cada vez. bash testes/joana-rapida/rodar-paralelo.sh "historico-envio historico-caixa" [filtro]      (RAIZ_SOL vale só para historico-envio)
D=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); export D T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; L=${1:-"historico-envio historico-caixa conversa-limpa nova-conversa previa d5-integrado"}
export ESTUDIO=$(git -C "$D" rev-parse --show-toplevel) PREVIA=$T/.prev CHROME=${CHROME:-$(ls /usr/bin/google-chrome /opt/pw-browsers/chromium 2>/dev/null | head -1)}
case "$L" in *previa*) node "$D/gerar-previa.mjs" "$PREVIA" > /dev/null 2>&1 || { echo "FALHA: prévia"; exit 1; };; esac
um() { timeout 100 node --test --test-reporter=spec --test-name-pattern="^$2" "$D/$1.test.mjs" > "$T/$1-$2" 2>&1; }; export -f um
for f in $L; do grep -oE 'test\([`"][A-Z]-?[0-9A-Z]*-?[0-9]+' "$D/$f.test.mjs" | sed -E 's/test\([`"]//' | sort -u | sed "s/^/$f /"; done | grep -E "${2:-.}" > "$T/.l"
xargs -P "${JOBS:-3}" -d '\n' -I{} bash -c 'set -- $1; um $1 $2' _ {} < "$T/.l"
cat "$T"/* | sed -E 's/ \([0-9.]+ms\)//' | grep -E '^(✔|✖) [A-Z]+-|^# GET' | sort -u -k2; echo "total: $(cat "$T"/* | grep -cE '^✔ [A-Z]+-') ok, $(sed -s '/failing tests:/,$d' "$T"/* | grep -cE '^✖ [A-Z]+-') falhas, de $(wc -l < "$T/.l") pedidos"
[ -n "${CRU:-}" ] && grep -hE "Assertion|rror:|^\s+[+-] " "$T"/* | cut -c1-300 | head -40; true
