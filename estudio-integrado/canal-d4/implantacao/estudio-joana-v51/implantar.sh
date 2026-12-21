#!/bin/bash
# D8 · Demanda nº 20 · ATUALIZAÇÃO da função `estudio-joana` para o D4 v5.1 (passo 3 do ROTEIRO-V5 do D4). Quem roda: o Renato, SÓ DEPOIS do SQL v5.1 (passos 0–2 do ROTEIRO-V5) e do MCP com loginMcp
# e do parecer do D3 sobre o commit. Sem `--confirmo` só mostra o que faria (nada é enviado).
# Uso: bash implantar.sh <project-ref do HML> [--confirmo]
# Precisa: Supabase CLI logada (supabase login) e acesso de rede a raw.githubusercontent.com. Segredos: nenhum novo (a plataforma injeta
# SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY). verify_jwt = false de propósito: a própria função confere a sessão no Auth (auth.getUser), exige
# operador ativo e cadastro assinado; com a conferência do gateway ligada, o preflight CORS e as chaves novas de assinatura podem dar 401 antes do código.
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd)
REF="${1:-}"; CONFIRMO="${2:-}"
[[ "$REF" =~ ^[a-z0-9]{20}$ ]] || { echo "uso: bash implantar.sh <project-ref de 20 caracteres> [--confirmo]"; exit 2; }
SHA=$(grep -oE 'solutions-estudio/[0-9a-f]{40}/estudio-integrado' "$AQUI/wrapper-estudio-joana-v51-hml.ts" | cut -d/ -f2)
[ -n "$SHA" ] || { echo "o wrapper não tem o commit de 40 caracteres"; exit 2; }
bash "$AQUI/conferir-pacote.sh" --rede                 # confere o pacote e, pela rede, que o GitHub serve no commit os MESMOS bytes do ramo
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir -p "$T/supabase/functions/estudio-joana"
cp "$AQUI/wrapper-estudio-joana-v51-hml.ts" "$T/supabase/functions/estudio-joana/index.ts"
printf 'project_id = "%s"\n\n[functions.estudio-joana]\nverify_jwt = false\n' "$REF" > "$T/supabase/config.toml"
echo "função: estudio-joana · projeto: $REF · commit: $SHA · verify_jwt: false"
echo "index.ts que vai ser enviado:"; sed 's/^/    /' "$T/supabase/functions/estudio-joana/index.ts"
if [ "$CONFIRMO" != "--confirmo" ]; then echo "SIMULAÇÃO: nada foi enviado. Para implantar: bash implantar.sh $REF --confirmo"; exit 0; fi
(cd "$T" && supabase functions deploy estudio-joana --project-ref "$REF" --no-verify-jwt)
echo "implantada. Agora: bash ../estudio-joana/fumaca.sh (F1–F8) e o passo 3 do ROTEIRO-V5 (POST /estudio/v1/aprovacoes → 503)."
