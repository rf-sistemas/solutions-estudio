#!/bin/bash
# D8 · F3–F8 da função estudio-joana NO HML REAL sem nenhuma sessão nem credencial (a função confere caminho → método → origem → login).
# Nada é gravado: só GET/OPTIONS e um POST num caminho que a função recusa antes de tudo (404). Uso: bash fumaca-sem-sessao.sh
set -uo pipefail
U="${FUNC_URL:-https://lxotkjkthjviuectamtl.supabase.co/functions/v1}/estudio-joana"; O=https://rf-sistemas.github.io; falhas=0
st() { curl -s -m 20 -o /dev/null -w '%{http_code}' "$@"; }
ver() { if [[ "$3" =~ ^($2)$ ]]; then echo "PASS $1 → $3"; else echo "FALHA $1 → $3 (esperado $2)"; falhas=$((falhas+1)); fi; }
ver "F3 sem login"                          401 "$(st -H "Origin: $O" "$U/estudio/v1/pedidos")"
ver "F4 preflight da origem do Estúdio"     204 "$(st -X OPTIONS -H "Origin: $O" -H 'Access-Control-Request-Method: POST' -H 'Access-Control-Request-Headers: authorization, apikey, content-type' "$U/estudio/v1/pedidos")"
ver "F5 preflight de outra origem"          403 "$(st -X OPTIONS -H 'Origin: https://outra.invalid' -H 'Access-Control-Request-Method: POST' "$U/estudio/v1/pedidos")"
ver "F6 outra origem (sem login)"           403 "$(st -H 'Origin: https://outra.invalid' "$U/estudio/v1/pedidos")"
ver "F7 caminho do Motor"                   404 "$(st -X POST -H "Origin: $O" -H 'Content-Type: application/json' -d '{}' "$U/estudio-motor")"
H=$(curl -s -m 20 -D - -o /dev/null -H "Origin: $O" "$U/estudio/v1/pedidos" | tr -d '\r' | tr 'A-Z' 'a-z')
ver "F8 no-store e origem certa (na 401)"   1 "$(grep -q '^cache-control: no-store' <<<"$H" && grep -q '^access-control-allow-origin: https://rf-sistemas.github.io' <<<"$H" && echo 1 || echo 0)"
echo "F1 (Renato → 200) e F2 (outro login → 403) só com a sessão no aparelho: conferir pelo log da função (pessoa + status)."
[ $falhas -eq 0 ] && echo "F3–F8: tudo PASS" || { echo "F3–F8: $falhas FALHA(S)"; exit 1; }
