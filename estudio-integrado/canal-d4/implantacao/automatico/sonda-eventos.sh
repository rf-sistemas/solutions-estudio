#!/bin/bash
# D8 · teste automático completo — sonda HTTP do servidor de eventos do D1 (mcp-eventos-prova) NO HML, sem login e sem efeito.
# S1 saúde = v0.2 (passo 2 do D1 feito) · S2 sem token = 401 com WWW-Authenticate · S3 /despachar com token falso = 403 (nada é enviado:
# a operação "pegar" do D1 recusa antes de qualquer escrita) · S4 metadados OAuth com o nome do conector de eventos.
# Uso: bash sonda-eventos.sh [--com-estudio-joana]   (a 2ª opção repete F3–F8 da estudio-joana, já PASS em 21/12; use só se a função mudar)
set -uo pipefail
B="${FUNC_URL:-https://lxotkjkthjviuectamtl.supabase.co/functions/v1}"; U="$B/mcp-eventos-prova"; falhas=0; AQUI=$(cd "$(dirname "$0")" && pwd)
ver() { if [[ "$3" =~ ^($2)$ ]]; then echo "PASS $1 → $3"; else echo "PENDENTE $1 → $3 (esperado $2)"; falhas=$((falhas+1)); fi; }
S1=$(curl -s -m 20 "$U?saude=1"); ver "S1 saúde (versão publicada)" '.*"servidor":"mcp-eventos-prova v0\.2".*' "$S1"
H=$(curl -s -m 20 -D - -o /dev/null -X POST -H 'Content-Type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"ping"}' "$U" | tr -d '\r')
ver "S2 sem token → 401 + WWW-Authenticate" '1' "$(grep -qi '^HTTP/[0-9.]* 401' <<<"$H" && grep -qi '^www-authenticate: Bearer resource_metadata=.*oauth-protected-resource' <<<"$H" && echo 1 || echo 0)"
ver "S3 /despachar com token falso → 403" '403' "$(curl -s -m 20 -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d '{"envio":0,"token":"x"}' "$U/despachar")"
ver "S4 metadados OAuth do conector de eventos" '1' "$(curl -s -m 20 "$U/.well-known/oauth-protected-resource" | grep -q 'Solutions Estúdio — eventos' && echo 1 || echo 0)"
if [ "${1:-}" = "--com-estudio-joana" ]; then bash "$AQUI/../hml/fumaca-sem-sessao.sh" || falhas=$((falhas+1)); fi
[ $falhas -eq 0 ] && echo "sonda: tudo PASS (servidor de eventos pronto)" || { echo "sonda: $falhas item(ns) PENDENTE(S)"; exit 1; }
