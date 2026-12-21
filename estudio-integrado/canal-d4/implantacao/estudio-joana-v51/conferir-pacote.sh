#!/bin/bash
# D8 · CONFERÊNCIA do pacote de ATUALIZAÇÃO da função `estudio-joana` para o D4 v5.1. Não altera nada. Uso: bash conferir-pacote.sh [--rede]
# Com --rede: baixa do GitHub, no commit do wrapper, os módulos do D8 e, no fe1f0a3, os do D4, e confere byte a byte.
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); cd "$AQUI"; falhas=0
ok() { echo "ok    $1"; }; ruim() { echo "FALHA $1"; falhas=$((falhas+1)); }
sha256sum -c --quiet MANIFESTO.sha256 && ok "MANIFESTO.sha256 ($(wc -l < MANIFESTO.sha256) arquivos)" || ruim "MANIFESTO.sha256"
grep -q 'from "npm:@supabase/supabase-js@2.49.4"' index.ts && ok "CV-3: supabase-js fixo em 2.49.4" || ruim "CV-3"
! grep -qE 'esm\.sh|supabase-js@2"|@latest' index.ts ../estudio-joana/servico.mjs ../../anfitriao-rota.mjs && ok "nenhum import sem versão" || ruim "import sem versão"
D4=fe1f0a3987fb3cda5053705fca0948d6482d612f
[ "$(grep -c "solutions-estudio/$D4/joana-estudio-d4/rota/" index.ts)" = 2 ] && ok "rota e cadastro do D4 v5.1 fixados em $D4" || ruim "D4 v5.1 não fixado"
! cat index.ts ../estudio-joana/servico.mjs ../../anfitriao-rota.mjs | grep -vE '^\s*(//|\*|/\*)' | sed 's#//.*##' | grep -qiE 'motor|anthropic|api_key' && ok "nenhuma referência ao Motor ou à IA fora de comentários" || ruim "referência ao Motor ou à IA"
SHA=$(grep -oE 'solutions-estudio/[0-9a-f]{40}/estudio-integrado' wrapper-estudio-joana-v51-hml.ts | cut -d/ -f2 || true)
[ -n "$SHA" ] && ok "wrapper aponta para o commit $SHA" || ruim "wrapper sem commit de 40 caracteres"
if [ "${1:-}" = "--rede" ] && [ -n "$SHA" ]; then
  R=https://raw.githubusercontent.com/rf-sistemas/solutions-estudio
  for f in implantacao/estudio-joana-v51/index.ts implantacao/estudio-joana/servico.mjs anfitriao-rota.mjs; do
    a=$(curl -fsSL "$R/$SHA/estudio-integrado/canal-d4/$f" | sha256sum | cut -c1-64); b=$(sha256sum "../../$f" | cut -c1-64)
    [ "$a" = "$b" ] && ok "GitHub @$SHA = pacote: $f" || ruim "GitHub @$SHA difere: $f"
  done
  while read -r h f; do a=$(curl -fsSL "$R/$D4/$f" | sha256sum | cut -c1-64)
    [ "$a" = "$h" ] && ok "GitHub @fe1f0a3 = esperado: $f" || ruim "GitHub @fe1f0a3 difere: $f"; done < REMOTO-D4.sha256
fi
[ $falhas -eq 0 ] && echo "pacote conferido: tudo ok" || { echo "pacote: $falhas FALHA(S)"; exit 1; }
