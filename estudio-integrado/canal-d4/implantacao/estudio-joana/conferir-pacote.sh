#!/bin/bash
# D8 · Demanda nº 20 · CONFERÊNCIA do pacote da função `estudio-joana`. Não altera nada. Sem rede: integridade e versões fixas.
# Com --rede: baixa do GitHub, no commit do wrapper, cada módulo que a função importa e confere byte a byte (D8 = arquivos deste pacote;
# D4 @9835cf8 = SHA-256 de REMOTO-D4.sha256). Uso: bash conferir-pacote.sh [--rede]
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); cd "$AQUI"; falhas=0
ok() { echo "ok    $1"; }; ruim() { echo "FALHA $1"; falhas=$((falhas+1)); }
sha256sum -c --quiet MANIFESTO.sha256 && ok "MANIFESTO.sha256 ($(wc -l < MANIFESTO.sha256) arquivos)" || ruim "MANIFESTO.sha256"
grep -q 'from "npm:@supabase/supabase-js@2.49.4"' index.ts && ok "CV-3: supabase-js fixo em 2.49.4" || ruim "CV-3: supabase-js sem versão fixa"
! grep -rqE 'esm\.sh|supabase-js@2"|@latest' index.ts servico.mjs ../../anfitriao-rota.mjs && ok "nenhum import sem versão" || ruim "import sem versão"
D4=9835cf80c6c66ac1cfc275631ca2674e08529781
[ "$(grep -c "solutions-estudio/$D4/joana-estudio-d4/rota/" index.ts)" = 2 ] && ok "rota e cadastro do D4 fixados em $D4" || ruim "D4 não fixado"
! cat servico.mjs ../../anfitriao-rota.mjs index.ts | grep -vE '^\s*(//|\*|/\*)' | sed 's#//.*##' | grep -qiE 'motor|anthropic|api_key' && ok "nenhuma referência ao Motor ou à IA fora de comentários" || ruim "referência ao Motor ou à IA no código"
SHA=$(grep -oE 'solutions-estudio/[0-9a-f]{40}/estudio-integrado' wrapper-estudio-joana-hml.ts | cut -d/ -f2 || true)
[ -n "$SHA" ] && ok "wrapper aponta para o commit $SHA" || ruim "wrapper sem commit de 40 caracteres"
if [ "${1:-}" = "--rede" ] && [ -n "$SHA" ]; then
  R=https://raw.githubusercontent.com/rf-sistemas/solutions-estudio
  for f in implantacao/estudio-joana/index.ts implantacao/estudio-joana/servico.mjs anfitriao-rota.mjs; do
    a=$(curl -fsSL "$R/$SHA/estudio-integrado/canal-d4/$f" | sha256sum | cut -c1-64); b=$(sha256sum "../../$f" | cut -c1-64)
    [ "$a" = "$b" ] && ok "GitHub @$SHA = pacote: $f" || ruim "GitHub @$SHA difere do pacote: $f"
  done
  while read -r h f; do a=$(curl -fsSL "$R/$D4/$f" | sha256sum | cut -c1-64)
    [ "$a" = "$h" ] && ok "GitHub @9835cf8 = esperado: $f" || ruim "GitHub @9835cf8 difere: $f"; done < REMOTO-D4.sha256
fi
[ $falhas -eq 0 ] && echo "pacote conferido: tudo ok" || { echo "pacote: $falhas FALHA(S)"; exit 1; }
