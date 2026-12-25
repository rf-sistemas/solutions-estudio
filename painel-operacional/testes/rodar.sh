#!/bin/bash
# bash painel-operacional/testes/rodar.sh      Cerca de 20 s. SEM_NAVEGADOR=1 pula o painel do D6 no Chromium.
exec </dev/null; source "$(dirname "${BASH_SOURCE[0]}")/base.sh"; cd "$AQUI"; ok=0
$RODAR_NODE rota.test.mjs > "$T/a" 2>&1 & p=$!; ql=()
for m in ritmo conjunto; do LC_MOLDE=$m $RODAR_NODE limites.test.mjs > "$T/l-$m" 2>&1 & ql+=($!); done
[ -n "${SEM_NAVEGADOR:-}" ] || { $RODAR_NODE --test-timeout=90000 navegador.test.mjs > "$T/n" 2>&1 || ok=1; }
for q in $p "${ql[@]}"; do wait $q || ok=1; done
cat "$T/a" "$T"/l-* "$T/n" 2>/dev/null | grep -E '^(not )?ok|^# (\\# )?(RO|NV|LC)-|^# (pass|fail) '; [ $ok = 0 ] || cat "$T/a" "$T"/l-* "$T/n" 2>/dev/null | grep -vE '^\s+(at |duration|type:)' | grep -A25 '^not ok' | cut -c1-400 | head -90
exit $ok
