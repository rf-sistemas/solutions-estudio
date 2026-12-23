#!/usr/bin/env bash
# Gera integracao/sol-v15-demandas.patch (etapa 8) contra a SOL v15 publicada (origin/main) ou outra ref. Não mexe no ramo atual.
# index.html: 1 linha nova logo depois da ponte "Compartilhar" do D7 (antes do script principal), com 1 linha de contexto,
# (a v15 já tem a etapa 7 e a candidata fc5bddd).
set -euo pipefail
AQUI="$(cd "$(dirname "$0")/../.." && pwd)"; cd "$AQUI"
BASE="${1:-origin/main}"; S="$AQUI/aprovacao-visual"; TMP="$(mktemp -d)"; W="$TMP/w"
trap 'git worktree remove --force "$W" >/dev/null 2>&1; rm -rf "$TMP"' EXIT
git worktree add --detach "$W" "$BASE" >/dev/null 2>&1
C="$W/aprovacao-visual"; mkdir -p "$C/demandas/simulacao" "$C/demandas/c2" "$C/demandas/d4"
for f in index.html demandas-core.js conexoes.js demandas-no-estudio.js simulacao/ia-joana-simuladas.js simulacao/servidor-d4-simulado.js c2/servidor-aprovacoes-simulado.js d4/canal-joana-d4.mjs d4/ORIGEM.md; do cp "$S/demandas/$f" "$C/demandas/$f"; done
mkdir -p "$C/precisao"; cp "$S/precisao/leitura-core.js" "$C/precisao/"; cp "$S/prototipo/aprovacao-core.js" "$C/prototipo/"   # a demanda só nasce com a leitura das marcações
python3 "$S/integracao/marcacao-entrega.py" "$C/prototipo/index.html"
python3 - "$W/index.html" <<'PY'
import sys
f=sys.argv[1]; s=open(f).read()
a='<script src="paineis/estudio-compartilhar.js"'
assert s.count(a)==1, "linha da ponte Compartilhar não encontrada"
i=s.index(a); j=s.index("\n",i)+1
s=s[:j]+'<script src="aprovacao-visual/demandas/demandas-no-estudio.js" data-demandas="aprovacao-visual/demandas/index.html" data-revisores="renato.couto"></script>   <!-- Demanda 20 etapa 8 (D6): "Demandas visuais" (Alt+J); conexão simulada até o D4 publicar as rotas (data-conexao="real") -->\n'+s[j:]
open(f,"w").write(s)
PY
cd "$W" && git add -N aprovacao-visual/demandas
{ git diff --binary -- aprovacao-visual; git diff -U1 -- index.html; } > "$S/integracao/sol-v15-demandas.patch"
echo "patch: $(git diff --stat | tail -1) · sha256 $(sha256sum "$S/integracao/sol-v15-demandas.patch" | cut -c1-16)"
cd "$AQUI"
