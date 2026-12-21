#!/usr/bin/env bash
# LABORATÓRIO da etapa 8 com o D4 REAL (padrão 4040970, v5) sobre a SOL v15. Nada é enviado para fora, nada é mesclado, nenhum banco real.
# 1) cópia descartável da SOL (padrão origin/main) + integracao/sol-v15-demandas.patch;
# 2) a TROCA da simulação pelo D4: na linha da ponte, data-conexao="real" (é a única mudança; rota e cliente nos endereços padrão:
#    FUNC + "/estudio-joana" e joana-estudio-d4/nucleo/cliente-estudio.mjs, como o encaixe do D8);
# 3) o código do D4 sai de `git archive <commit>` (sem cópia no ramo do D6, nada alterado) e o banco do D4 sobe num Postgres 16
#    descartável pelo testes/base.sh do próprio D4;
# 4) roda teste/demandas-lab-d4.test.mjs (Chromium): rota HTTP + C-2 + guarda do Maestro + canal v5 do D4 de verdade.
# Uso: bash aprovacao-visual/integracao/laboratorio-d4.sh [ref-da-SOL] [commit-do-D4]   (Node 22, Postgres 16, Chrome, Playwright)
set -euo pipefail
AQUI="$(cd "$(dirname "$0")/../.." && pwd)"; cd "$AQUI"
BASE="${1:-origin/main}"; D4C="${2:-4040970}"
PATCH="$AQUI/aprovacao-visual/integracao/sol-v15-demandas.patch"
LAB="$(mktemp -d)"; COPIA="$LAB/sol"; mkdir -p "$LAB/d4"; chmod 755 "$LAB"
limpar() { git worktree remove --force "$COPIA" >/dev/null 2>&1; rm -rf "$LAB"; }
trap limpar EXIT   # (o base.sh do D4 usa TMP e PORTA; aqui a pasta é LAB)
git cat-file -e "$D4C^{commit}" 2>/dev/null || git fetch -q origin claude/d4-joana-estudio-maestro
echo "== SOL $BASE @$(git rev-parse --short "$BASE") · D4 @$(git rev-parse --short "$D4C") · patch sha256 $(sha256sum "$PATCH" | cut -c1-16)"
git worktree add --detach "$COPIA" "$BASE" >/dev/null 2>&1
grep -q demandas-no-estudio.js "$COPIA/index.html" || (cd "$COPIA" && git apply "$PATCH")
python3 - "$COPIA/index.html" <<'PY'
import sys
f=sys.argv[1]; s=open(f).read(); a='<script src="aprovacao-visual/demandas/demandas-no-estudio.js" '
assert s.count(a)==1; s=s.replace(a, a+'data-conexao="real" '); open(f,"w").write(s)
PY
echo "troca para o D4 real: $(grep -o '<script src="aprovacao-visual/demandas/demandas-no-estudio.js"[^>]*>' "$COPIA/index.html")"
git archive "$D4C" | tar -x -C "$LAB/d4"   # a árvore inteira do commit do D4 (a rota importa custodia/ e o base.sh usa supabase/)
for t in demandas-lab-d4.test.mjs; do cp aprovacao-visual/teste/$t "$COPIA/aprovacao-visual/teste/"; done
# D7 · só no laboratório com o D4 v5.1 (CV-2): o fixture do D6 passa o login MCP fictício da Joana (papel 'joana', o mesmo do D4 fe1f0a3)
[ -n "${LOGIN_MCP:-}" ] && sed -i "s#b.rpcAsync, { criarTarefa:#b.rpcAsync, { loginMcp: \"$LOGIN_MCP\", criarTarefa:#" "$COPIA/aprovacao-visual/teste/demandas-lab-d4.test.mjs" && grep -c "loginMcp" "$COPIA/aprovacao-visual/teste/demandas-lab-d4.test.mjs"
mkdir -p "$COPIA/aprovacao-visual/teste/amostras"; cp aprovacao-visual/teste/amostras/* "$COPIA/aprovacao-visual/teste/amostras/"
export PORTA="${PORTA:-55650}" TMPPG="$LAB/pg"
echo "== banco do D4 (Postgres 16 descartável, testes/base.sh do D4 @$D4C)"
source "$LAB/d4/joana-estudio-d4/testes/base.sh"
trap 'parar_pg; limpar' EXIT
echo "== laboratório (SOL v$(grep -o 'name="rf-versao" content="[0-9]*"' "$COPIA/index.html" | grep -o '[0-9]\+') + D4 real)"
cd "$COPIA"
D4_DIR="$LAB/d4/joana-estudio-d4" D4_DB=d4 D4_PSQL="$PSQL" node --test --test-concurrency=1 --test-reporter=spec aprovacao-visual/teste/demandas-lab-d4.test.mjs
