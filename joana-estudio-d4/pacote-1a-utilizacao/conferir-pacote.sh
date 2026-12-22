#!/bin/bash
# D4 · Demanda 20 · v5.5 + C-3c (ajuste prioritário da Joana; resposta vinculada só da mensagem; base v5.4) — confere o pacote da 1ª utilização sem rede e sem alterar nada. Uso (da raiz do repositório):
#   bash joana-estudio-d4/pacote-1a-utilizacao/conferir-pacote.sh
set -euo pipefail
R=$(cd "$(dirname "$0")/../.." && pwd); cd "$R"
sha256sum -c --quiet joana-estudio-d4/pacote-1a-utilizacao/MANIFESTO.sha256 && echo "ok: $(grep -c '' joana-estudio-d4/pacote-1a-utilizacao/MANIFESTO.sha256) arquivos do MANIFESTO conferem"
bash joana-estudio-d4/implantacao/estudio-motor/conferir.sh
# o núcleo de conferência da passkey e a chave fixada são os da custódia da main (sem cópia)
if git cat-file -e 96b1317 2>/dev/null; then
  [ "$(git rev-parse 96b1317:custodia/ordens-core.mjs)" = "$(git hash-object custodia/ordens-core.mjs)" ] && echo "ok: custodia/ordens-core.mjs = main 96b1317" || { echo "FALHA: ordens-core.mjs difere da main"; exit 1; }
  for k in credencial spki rp origem; do
    v=$(git show 96b1317:custodia/renato-passkey.json | python3 -c "import json,sys; print(json.load(sys.stdin)['$k'])")
    grep -q "$k: \"$v\"" joana-estudio-d4/motor/guarda-motor.ts || { echo "FALHA: chave fixada ($k) difere de custodia/renato-passkey.json"; exit 1; }
  done; echo "ok: CHAVE_RENATO da guarda = custodia/renato-passkey.json @96b1317"
  # v4 (B-1): a tela de assinatura fixa os MESMOS arquivos da custódia da main (núcleo e passkey) pelo SHA-256
  T=joana-estudio-d4/assinatura/assinar-estudio.mjs
  grep -q "nucleo_sha256: \"$(git show 96b1317:custodia/ordens-core.mjs | sha256sum | cut -c1-64)\"" $T || { echo "FALHA: pino do núcleo na tela de assinatura"; exit 1; }
  grep -q "passkey_sha256: \"$(git show 96b1317:custodia/renato-passkey.json | sha256sum | cut -c1-64)\"" $T || { echo "FALHA: pino da passkey na tela de assinatura"; exit 1; }
  echo "ok: tela de assinatura fixa custodia/ordens-core.mjs e custodia/renato-passkey.json @96b1317"
fi
echo "SQL do canal: $(sha256sum joana-estudio-d4/sql/d4_joana_estudio.sql | cut -c1-64)"
echo "volta:        $(sha256sum joana-estudio-d4/sql/d4_joana_estudio_volta.sql | cut -c1-64)"
