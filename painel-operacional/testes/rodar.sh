#!/bin/bash
# bash painel-operacional/testes/rodar.sh      Cerca de 20 s. SEM_NAVEGADOR=1 pula o painel do D6 no Chromium.
exec </dev/null; source "$(dirname "${BASH_SOURCE[0]}")/base.sh"; cd "$AQUI"; ok=0
$RODAR_NODE rota.test.mjs > "$T/a" 2>&1 & p=$!
[ -n "${SEM_NAVEGADOR:-}" ] || { $RODAR_NODE --test-timeout=90000 navegador.test.mjs > "$T/n" 2>&1 || ok=1; }
wait $p || ok=1
cat "$T/a" "$T/n" 2>/dev/null | grep -E '^(not )?ok|^# (RO|NV)-|^# (pass|fail) '; [ $ok = 0 ] || cat "$T/a" "$T/n" 2>/dev/null | grep -vE '^\s+(at |duration|type:)' | grep -A25 '^not ok' | cut -c1-400 | head -90
exit $ok
