#!/bin/bash
# K4K2A3 · reprodução COMPLETA desta entrega num ambiente limpo (item 5: reprodutibilidade das dependências).
# Nada toca o banco real, o GitHub ou a rede de produção: Postgres 16 descartável (socket local), Deno e Chrome sem rede de saída
# (registro, Supabase e funções simulados). Dependências com versão FIXA, instaladas numa pasta própria (FERR) pelo npm:
#   deno 2.9.9 · @supabase/supabase-js 2.120.0 (SDK da tela de conta, conferido por SRI no próprio teste) · playwright do Python + Chrome
# Uso (raiz do repositório):  bash entregas/k4k2a3-f2/rodar-tudo.sh            → saída em entregas/k4k2a3-f2/saida-rodar-tudo.txt
set -uo pipefail
R=$(cd "$(dirname "$0")/../.." && pwd); D="$R/entregas/k4k2a3-f2"; cd "$R"
FERR=${FERR:-$HOME/.cache/k4k2a3-ferramentas}; mkdir -p "$FERR"
falta() { echo "FALTA: $1"; exit 2; }
# ---------- dependências (versões fixas; falha alto se faltar) ----------
node -e 'process.exit(+process.versions.node.split(".")[0] >= 22 ? 0 : 1)' || falta "Node 22+ (node --version: $(node --version 2>/dev/null))"
PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}; [ -x "$PGBIN/initdb" ] || falta "PostgreSQL 16 em $PGBIN (apt install postgresql-16)"
command -v psql >/dev/null || falta "psql"
[ -x "$FERR/node_modules/.bin/deno" ] && [ -f "$FERR/node_modules/@supabase/supabase-js/dist/umd/supabase.js" ] || \
  (cd "$FERR" && npm i --silent --no-audit --no-fund deno@2.9.9 @supabase/supabase-js@2.120.0) || falta "npm (deno 2.9.9, supabase-js 2.120.0)"
DENO="$FERR/node_modules/.bin/deno"; "$DENO" --version | head -1 | grep -q "deno 2.9.9" || falta "deno 2.9.9"
export SDK_JS="$FERR/node_modules/@supabase/supabase-js/dist/umd/supabase.js"
CHROME=${CHROME:-$(command -v google-chrome || command -v chromium || true)}; [ -n "$CHROME" ] || falta "Chrome/Chromium"
python3 -c "import playwright" 2>/dev/null || falta "python3 -m pip install playwright"
export PLAYWRIGHT_MJS=${PLAYWRIGHT_MJS:-/opt/npm-tools/node_modules/playwright/index.mjs}; [ -f "$PLAYWRIGHT_MJS" ] || \
  { (cd "$FERR" && npm i --silent --no-audit --no-fund playwright@1) && export PLAYWRIGHT_MJS="$FERR/node_modules/playwright/index.mjs"; } || falta "playwright (npm)"
echo "# dependências: node $(node --version) · $("$PGBIN/postgres" --version) · $("$DENO" --version | head -1) · supabase-js 2.120.0 · $("$CHROME" --version 2>/dev/null)"
# ---------- servidor local das telas (só 127.0.0.1) ----------
python3 -m http.server 8765 --bind 127.0.0.1 >/dev/null 2>&1 & HTTP=$!; trap 'kill $HTTP 2>/dev/null' EXIT; sleep 1
OKS=0; TOT=0
etapa() { local nome=$1; shift; TOT=$((TOT+1)); local out; out=$("$@" 2>&1); local rc=$?
  local res; res=$(echo "$out" | grep -E "^# (pass|fail)|^ok \||TOTAL|== |TUDO OK|FAILED" | tr '\n' ' ' | sed 's/  */ /g' | cut -c1-200)
  if [ $rc = 0 ]; then OKS=$((OKS+1)); echo "ok    $nome — $res"; else echo "FALHA $nome — $res"; echo "$out" | tail -15 | sed 's/^/      /'; fi; }
etapa "1 núcleo piloto-sol (P-2/P-4/P-5/P-7/P-10)"         node --test "$D/piloto-sol.test.mjs"
etapa "2 mutações do núcleo (P-9, inclui D18)"              bash "$D/mutacoes.sh" supabase/functions/pts-hml/piloto-sol.mjs "$D/mutacoes.json" node --test "$D/piloto-sol.test.mjs"
etapa "3 rota F2 pedido-sol/situação (Deno)"                "$DENO" test -A "$D/pedido_sol.test.ts"
etapa "4b C4 aprovação SOL com passkey (Deno)"             "$DENO" test -A "$D/aprovacao_sol.test.ts"
etapa "4c mutações da C4"                                   bash "$D/mutacoes.sh" supabase/functions/pts-hml/pedido_sol.ts "$D/mutacoes-c4.json" "$DENO" test -A "$D/aprovacao_sol.test.ts"
etapa "4 mutações da rota F2"                               bash "$D/mutacoes.sh" supabase/functions/pts-hml/pedido_sol.ts "$D/mutacoes-f2.json" "$DENO" test -A "$D/pedido_sol.test.ts"
etapa "5 Motor recusa SOL (Deno)"                           "$DENO" test -A "$D/motor_sol.test.ts"
etapa "6 mutações da trava do Motor (módulo)"               bash "$D/mutacoes.sh" supabase/functions/estudio-motor/bloqueio_sol.ts "$D/mutacoes-motor.json" "$DENO" test -A "$D/motor_sol.test.ts"
etapa "7 mutações da trava do Motor (index.ts)"             bash "$D/mutacoes.sh" supabase/functions/estudio-motor/index.ts "$D/mutacoes-motor-index.json" "$DENO" test -A "$D/motor_sol.test.ts"
etapa "8 P-3 v3 (I7-1) + I7 + C4-1 em sol (PG16, 28 casos)" bash "$D/testar-p3.sh"
etapa "9 mutações do P-3 v3"                                bash "$D/mutacoes.sh" "$D/p3-nota-sol.sql" "$D/mutacoes-p3.json" bash "$D/testar-p3.sh"
etapa "9b mutações do I7"                                   bash "$D/mutacoes.sh" "$D/proposta-escopo-d3-sol.sql" "$D/mutacoes-i7.json" bash "$D/testar-p3.sh"
etapa "10 escopo sol original ef7ae54 (PG16, 23 casos)"     bash entregas/ord-20261218-802lwdaq/testar-escopo-sol.sh
etapa "11 C1 volta de emergência (PG16)"                    bash entregas/k4k2a3-preparo/testar-volta-emergencia.sh
etapa "12 mutações da C1"                                   bash entregas/k4k2a3-preparo/mutacoes-volta-emergencia.sh
etapa "13 tela SOL v10 + C4 (Chrome headless)"                  python3 "$D/tela_test.py"
etapa "14 tela de conta NZ1PNT (regressão, Chrome)"         node --test testes/conta/conta.test.mjs
etapa "15 janela2 G1EB1T (cadeia v1→v5.10 deste ramo, PG16)" bash supabase/testes/janela2/rodar.sh
echo "== RODAR-TUDO K4K2A3: $OKS/$TOT etapas"; [ "$OKS" = "$TOT" ]
