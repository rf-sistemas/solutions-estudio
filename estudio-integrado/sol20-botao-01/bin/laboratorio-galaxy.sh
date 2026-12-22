#!/bin/bash
# D8 · sobe o laboratório da assinatura (tela do D7 @f1644d3 + Central do D4 @f977c0e) numa porta fixa, para abrir no Galaxy Tab S9.
# Reaproveita a integração da entrega 44cbce6 sem mudança. Só laboratório: Postgres descartável, git local, passkey e dados fictícios.
# Uso (da raiz do repositório): bash estudio-integrado/sol20-botao-01/bin/laboratorio-galaxy.sh     (GALAXY_PORTA=8080, GALAXY_HOST=0.0.0.0)
# Precisa de: Node 22.18+, git, Postgres 16 (PGBIN=/usr/lib/postgresql/16/bin por padrão) e o Chromium do Playwright. Ver assinatura-d7/LABORATORIO-GALAXY.md.
set -euo pipefail
# a Central do D4 é TypeScript carregado direto pelo Node: precisa do Node 22.18+ (remoção de tipos ligada por padrão)
if ! node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=18)?0:1)' 2>/dev/null; then
  for n in "${NVM_DIR:-$HOME/.nvm}/nvm.sh" /usr/local/share/nvm/nvm.sh; do [ -s "$n" ] && { set +eu; . "$n"; nvm install 22 >/dev/null; nvm use 22 >/dev/null; set -eu; break; }; done
  node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=18)?0:1)' || { echo "precisa do Node 22.18 ou mais novo (agora: $(node -v))"; exit 1; }
fi
A=$(cd "$(dirname "$0")/.." && pwd)
[ -z "${PLAYWRIGHT:-}" ] && [ -f "$HOME/.d8-pw/node_modules/playwright/index.mjs" ] && export PLAYWRIGHT=$HOME/.d8-pw/node_modules/playwright/index.mjs   # instalado por preparar-codespace.sh
node "$A/../canal-d4/integracao-maestro/alheios-maestro.mjs" >/dev/null   # Maestro do D1 + Registro do D7, dos commits fixados
node "$A/adaptador-previa/alheios-d7.mjs" >/dev/null                      # tela de assinatura do D7 @f1644d3
exec bash "$A/bin/central-d4.sh" node --no-warnings "$A/assinatura-d7/laboratorio-galaxy.mjs"
