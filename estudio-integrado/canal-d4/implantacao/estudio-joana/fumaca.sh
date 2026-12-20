#!/bin/bash
# D8 · Demanda nº 20 · FUMAÇA da função `estudio-joana` (passo 5 do D4). Só GET e OPTIONS, mais um POST num caminho que a função recusa antes
# de qualquer coisa (404). Nada é gravado, nada vai ao Motor.
# Variáveis: FUNC_URL (ex.: https://<ref>.supabase.co/functions/v1), ANON (chave pública), TOKEN_RENATO (access_token do login do Renato),
#            TOKEN_OUTRO (opcional: login válido que NÃO é operador). ORIGEM (padrão https://rf-sistemas.github.io).
set -uo pipefail
: "${FUNC_URL:?defina FUNC_URL}" "${ANON:?defina ANON}" "${TOKEN_RENATO:?defina TOKEN_RENATO}"
O="${ORIGEM:-https://rf-sistemas.github.io}"; U="${FUNC_URL%/}/estudio-joana"; falhas=0
st() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
ver() { local nome="$1" esperado="$2" obtido="$3"; if [[ "$obtido" =~ ^($esperado)$ ]]; then echo "PASS $nome → $obtido"; else echo "FALHA $nome → $obtido (esperado $esperado)"; falhas=$((falhas+1)); fi; }
ver "F1 sessão do Renato lista os pedidos"            200 "$(st -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN_RENATO" -H "Origin: $O" "$U/estudio/v1/pedidos")"
[ -n "${TOKEN_OUTRO:-}" ] && ver "F2 outro login (não operador)" 403 "$(st -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN_OUTRO" -H "Origin: $O" "$U/estudio/v1/pedidos")"
ver "F3 sem login"                                    401 "$(st -H "apikey: $ANON" -H "Origin: $O" "$U/estudio/v1/pedidos")"
ver "F4 preflight da origem do Estúdio"               204 "$(st -X OPTIONS -H "Origin: $O" -H 'Access-Control-Request-Method: POST' "$U/estudio/v1/pedidos")"
ver "F5 preflight de outra origem"                    403 "$(st -X OPTIONS -H 'Origin: https://outra.invalid' -H 'Access-Control-Request-Method: POST' "$U/estudio/v1/pedidos")"
ver "F6 outra origem com a sessão do Renato"          403 "$(st -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN_RENATO" -H 'Origin: https://outra.invalid' "$U/estudio/v1/pedidos")"
ver "F7 caminho do Motor não existe aqui"             404 "$(st -X POST -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN_RENATO" -H "Origin: $O" -H 'Content-Type: application/json' -d '{}' "$U/estudio-motor")"
H=$(curl -s -D - -o /dev/null -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN_RENATO" -H "Origin: $O" "$U/estudio/v1/pedidos" | tr -d '\r' | tr 'A-Z' 'a-z')
ver "F8 resposta sem cache e com a origem certa"      1 "$(grep -q '^cache-control: no-store' <<<"$H" && grep -q "^access-control-allow-origin: $(tr 'A-Z' 'a-z' <<<"$O")" <<<"$H" && echo 1 || echo 0)"
echo "conferir também (SQL, só leitura): select count(*) from estudio_joana.autorizacoes_motor;  → 0"
[ $falhas -eq 0 ] && echo "fumaça: tudo PASS" || { echo "fumaça: $falhas FALHA(S) → reverter (bash reverter.sh <ref> --confirmo)"; exit 1; }
