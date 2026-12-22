#!/bin/bash
# D8 · prepara um GitHub Codespace (Ubuntu) para o laboratório da assinatura: Postgres 16 (só binários; o banco é descartável e local)
# e o Chromium do Playwright (usado pelo fluxo do D8 para a prévia). Não toca em HML, GitHub real nem em nada pago.
# Uso (da raiz do repositório, dentro do Codespace): bash estudio-integrado/sol20-botao-01/bin/preparar-codespace.sh
set -euo pipefail
if [ ! -x /usr/lib/postgresql/16/bin/initdb ]; then
  sudo apt-get update -qq && sudo apt-get install -y -qq postgresql-common >/dev/null
  sudo /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y >/dev/null
  sudo apt-get install -y -qq postgresql-16 postgresql-client-16 >/dev/null
fi
PW=$HOME/.d8-pw
[ -f "$PW/node_modules/playwright/index.mjs" ] || npm i -s --prefix "$PW" playwright@1.63.0
(cd "$PW" && npx -y playwright install --with-deps chromium >/dev/null)
git fetch -q origin claude/d4-estados-publicacao claude/d7-assinatura-passkey claude/d1-maestro-piloto 2>/dev/null || git fetch -q origin '+refs/heads/*:refs/remotes/origin/*'
echo "pronto. Agora: bash estudio-integrado/sol20-botao-01/bin/laboratorio-galaxy.sh"
