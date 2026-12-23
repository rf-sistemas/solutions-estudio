#!/usr/bin/env bash
# D6 · ressalvas da etapa 7 (P-04 e R-01 do D5) · ensaio em laboratório, sem push, merge nem publicação.
#  1. SOL v15 (BASE, padrão origin/main) + este ramo + o patch  → "v15 corrigida"
#  2. main de LABORATÓRIO (repositório local descartável) com o merge das ressalvas; paineis/reverter.sh v14 --executar
#     → "v14 revertida" (com a compatibilidade) e, com COMPAT_V14=0, a v14 pura; confere as árvores contra a 96ee6e3
#  3. testes: ressalvas-e7.test.mjs (P-04, R-01, contraprova), bateria do D7 (testes/etapa7/rodar.sh) na v15 corrigida
#     e, com D5=<solutions-tests>/validacao/d5-etapa7-v14-c37355b, as sondas do D5 (P-0x, R-0x)
#  4. reversão do patch: git apply -R devolve a SOL igual à BASE
# Uso: [BASE=origin/main] [D5=...] [SDK_JS=...] bash aprovacao-visual/ressalvas-e7/ensaiar-sol-v15-ressalvas.sh [pasta-saidas]
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); REPO=$(git -C "$AQUI" rev-parse --show-toplevel); S=${1:-$AQUI/saidas}; mkdir -p "$S"
BASE=${BASE:-origin/main}; V14C=${V14C:-96ee6e3}; PATCH=$AQUI/sol-v15-ressalvas-e7.patch; LAB=$(mktemp -d /tmp/ressalvas-e7.XXXX)
export CHROME=${CHROME:-/usr/bin/google-chrome} PLAYWRIGHT=${PLAYWRIGHT:-$(ls /opt/node-tools/node_modules/playwright/index.mjs /opt/npm-tools/node_modules/playwright/index.mjs 2>/dev/null | head -1)}
ok() { echo "OK   $*"; }; falha() { echo "FALHA $*"; FALHAS=$((FALHAS+1)); }; FALHAS=0
cd "$REPO"
echo "== base $(git rev-parse --short "$BASE") · ramo $(git rev-parse --short HEAD) · patch $(sha256sum "$PATCH" | cut -c1-16)…"
[ -z "$(git diff --name-only "$BASE" HEAD -- . ':!aprovacao-visual/ressalvas-e7')" ] && ok "o ramo só acrescenta aprovacao-visual/ressalvas-e7/ (SOL intocada)" || falha "o ramo mexe fora de ressalvas-e7/"

# 1. v15 corrigida
git worktree add -q --detach "$LAB/v15c" HEAD
(cd "$LAB/v15c" && git apply --check "$PATCH" && git apply "$PATCH") && ok "patch aplica sobre $(git rev-parse --short "$BASE")" || falha "patch não aplica"
(cd "$LAB/v15c" && h=$(sha256sum paineis/previa.html) && node paineis/gerar-previa.mjs > /dev/null && [ "$h" = "$(sha256sum paineis/previa.html)" ]) && ok "paineis/previa.html = gerar-previa.mjs do index.html corrigido" || falha "previa.html difere do gerado"
(cd "$LAB/v15c" && git diff --stat | tail -1)

# 2. main de laboratório com o merge das ressalvas → reverter.sh v14
git init -q --bare "$LAB/origem.git"; git -C "$LAB/origem.git" config receive.shallowUpdate true
git push -q "$LAB/origem.git" "$(git rev-parse "$BASE"):refs/heads/main"; git push -q "$LAB/origem.git" "HEAD:refs/heads/claude/d6-ressalvas-e7"   # um por vez (clone raso)
git clone -q "$LAB/origem.git" "$LAB/trab" 2>/dev/null; cd "$LAB/trab"; git config user.email lab@teste.invalid; git config user.name "laboratório D6"; git config commit.gpgsign false
git switch -q -c lab-ressalvas origin/main; git checkout -q origin/claude/d6-ressalvas-e7 -- aprovacao-visual/ressalvas-e7; git apply "$PATCH"
git add -A; git commit -q -m "Ressalvas da etapa 7 (laboratório)"
git switch -q main; git merge -q --no-ff lab-ressalvas -m "Merge pull request #999 from rf-sistemas/claude/d6-ressalvas-e7" -m "Ressalvas da etapa 7 (P-04 e R-01 do D5) — LABORATÓRIO"
git push -q origin main; git fetch -q origin
for modo in 1 0; do
  git switch -q --detach origin/main
  COMPAT_V14=$modo bash paineis/reverter.sh v14 --executar > "$S/reverter-v14-compat$modo.txt" 2>&1 && ok "reverter.sh v14 (COMPAT_V14=$modo) executou" || { falha "reverter.sh v14 (COMPAT_V14=$modo)"; cat "$S/reverter-v14-compat$modo.txt"; }
  git diff --stat "$V14C" HEAD > "$S/arvore-v14-compat$modo.txt"
  fora=$(git diff --name-only "$V14C" HEAD | grep -v '^joana-estudio-d4/assinatura/' || true)   # assinatura: entrou no main depois da etapa 7 e não é revertida
  if [ "$modo" = 1 ]; then
    [ "$fora" = $'aprovacao-visual/prototipo/index.html\naprovacao-visual/ressalvas-e7/reversao-v14.js\nindex.html' ] && [ "$(git diff "$V14C" HEAD -- index.html aprovacao-visual/prototipo/index.html | grep -c '^+[^+]')" = 2 ] \
      && ok "v14 revertida = 96ee6e3 + 1 arquivo + 2 linhas (+ assinatura do D4)" || falha "árvore revertida inesperada: $fora"
    mkdir -p "$LAB/v14r"; git archive HEAD | tar -x -C "$LAB/v14r"; git diff "$V14C" HEAD -- index.html aprovacao-visual/prototipo/index.html > "$S/v14r-linhas.diff"
  else
    [ -z "$fora" ] && ok "COMPAT_V14=0: árvore = 96ee6e3 (+ assinatura do D4)" || falha "COMPAT_V14=0 deixou: $fora"
  fi
  git switch -q main 2>/dev/null || true; git branch -D $(git branch --list 'reverter-sol-v14-*' --format='%(refname:short)') > /dev/null 2>&1 || true
done
cd "$REPO"; mkdir -p "$LAB/v14"; git archive "$V14C" | tar -x -C "$LAB/v14"

# 3. testes
RAIZ="$LAB/v15c" V14R="$LAB/v14r" V14="$LAB/v14" node --test --test-concurrency=1 "$AQUI/ressalvas-e7.test.mjs" > "$S/ressalvas-e7.txt" 2>&1 \
  && ok "ressalvas-e7: $(grep -c '^ok ' "$S/ressalvas-e7.txt") testes" || falha "ressalvas-e7 (ver $S/ressalvas-e7.txt)"
# contraprova: os mesmos testes de P-04 na BASE (sem o patch) acusam o defeito
git worktree add -q --detach "$LAB/base" "$BASE"
RAIZ="$LAB/base" node --test --test-concurrency=1 --test-name-pattern="^P-04" "$AQUI/ressalvas-e7.test.mjs" > "$S/contraprova-p04-base.txt" 2>&1 || true
nb=$(grep -c '^not ok ' "$S/contraprova-p04-base.txt" || true); [ "$nb" -ge 3 ] && ok "contraprova: na base sem o patch, $nb de $(grep -cE '^(not )?ok ' "$S/contraprova-p04-base.txt") testes de P-04 falham (defeito reproduzido)" || falha "contraprova P-04 não reproduziu o defeito"
git worktree remove --force "$LAB/base"
# bateria do D7 (testes/etapa7/rodar.sh) na BASE e na v15 corrigida: o que falha nas duas é do ambiente (SDK_JS, D8 fora do clone, M-08)
git worktree add -q --detach "$LAB/base" "$BASE"
for alvo in base v15c; do (cd "$LAB/$alvo" && D6="$LAB/$alvo" bash testes/etapa7/rodar.sh "$S/bateria-$alvo" 2>&1 | sed "s#$S/bateria-$alvo/##" | sort > "$S/bateria-$alvo.txt") || true; done
git worktree remove --force "$LAB/base"
novas=$(diff <(grep -E ":# fail [1-9]|:saida: [1-9]" "$S/bateria-base.txt") <(grep -E ":# fail [1-9]|:saida: [1-9]" "$S/bateria-v15c.txt") | grep '^>' || true)
# M-08 (testes/modos): trava do D7 contra arquivos do D6 fora do combinado — a pasta nova ressalvas-e7/ entra na lista quando o D7 integrar
novas_sem_m08=$novas; grep -q "ressalvas-e7" "$S/bateria-v15c/sol-modos.txt" 2>/dev/null && novas_sem_m08=$(echo "$novas" | grep -v 'sol-modos.txt' || true)
grep -q "ressalvas-e7" "$S/bateria-v15c/sol-modos.txt" 2>/dev/null && echo "     (esperado) M-08 do D7 acusa a pasta nova aprovacao-visual/ressalvas-e7/: incluir na lista do M-08 ao integrar"
[ -z "$novas_sem_m08" ] && ok "bateria do D7: nenhuma falha nova em relação à base ($(grep -c '' "$S/bateria-v15c.txt") suítes; falhas de ambiente iguais: $(grep -cE ':# fail [1-9]|:saida: [1-9]' "$S/bateria-base.txt"))" || falha "bateria do D7, falhas novas: $novas_sem_m08"
if [ -n "${D5:-}" ]; then
  (cd "$D5" && RAIZ="$LAB/v15c" V14="$LAB/v14r" node --test --test-concurrency=1 etapa7-d5.test.mjs > "$S/d5-etapa7-v14r.txt" 2>&1) || true
  echo "sondas do D5 (v14 = revertida com compatibilidade):"; grep -E "^(not )?ok" "$S/d5-etapa7-v14r.txt" | sed 's/^/     /'
fi

# 4. reversão do patch
(cd "$LAB/v15c" && git apply -R "$PATCH" && git diff --quiet "$BASE" -- . ':!aprovacao-visual/ressalvas-e7') && ok "git apply -R devolve a SOL igual à base" || falha "reversão do patch"
git worktree remove --force "$LAB/v15c"; rm -rf "$LAB"
[ "$FALHAS" = 0 ] && echo "ENSAIO OK" || { echo "ENSAIO COM $FALHAS FALHA(S)"; exit 1; }
