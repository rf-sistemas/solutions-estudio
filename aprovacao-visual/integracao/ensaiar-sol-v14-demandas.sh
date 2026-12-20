#!/usr/bin/env bash
# ENSAIO da ponte da ETAPA 8 (demandas visuais) numa cópia descartável da SOL v14. Nada é enviado, nada é mesclado, nenhum banco.
# Base: a SOL v14 publicada (origin/main) ou outra ref.
# 1) aplica integracao/sol-v14-demandas.patch: 1 linha no index.html (ponte demandas-no-estudio.js com data-revisores),
#    a pasta nova aprovacao-visual/demandas/ e a mensagem "entrega" na marcação (prototipo/index.html: a correção volta à mesma revisão);
# 2) confere que nada do D7, D8 ou D4 muda, nem a captura, o ditado, a comparação, os anexos e as outras pontes do D6;
# 3) roda a regressão do D7 e as suítes do D6 que estão na própria cópia, mais as da etapa 8 (núcleo, protótipo e DENTRO do Estúdio,
#    com o fluxo completo em duas rodadas);
# 4) confere que a ponte também entra por cima da candidata fc5bddd (patch sol-v14-correcoes.patch aplicado antes);
# 5) desfaz (git apply -R) e confere que a cópia volta byte a byte ao original.
# Uso: bash aprovacao-visual/integracao/ensaiar-sol-v14-demandas.sh [ref]   (Node 22, python3, Chrome, Playwright; SDK_JS p/ a conta)
set -uo pipefail
AQUI="$(cd "$(dirname "$0")/../.." && pwd)"; cd "$AQUI"
BASE="${1:-origin/main}"
PATCH="$AQUI/aprovacao-visual/integracao/sol-v14-demandas.patch"
CORR="$AQUI/aprovacao-visual/integracao/sol-v14-correcoes.patch"
TMP="$(mktemp -d)"; COPIA="$TMP/sol"; COPIA2="$TMP/sol2"
limpar() { git worktree remove --force "$COPIA" >/dev/null 2>&1; git worktree remove --force "$COPIA2" >/dev/null 2>&1; rm -rf "$TMP"; }
trap limpar EXIT
falhas=0; ok() { echo "OK    $*"; }; erro() { echo "FALHA $*"; falhas=$((falhas+1)); }
passa() { grep -E '^# pass' "$1" | awk '{print $3}'; }
export D6_GIT="$AQUI" SDK_JS="${SDK_JS:-/opt/npm-tools/node_modules/@supabase/supabase-js/dist/umd/supabase.js}"
A=aprovacao-visual/teste
NOVOS="demandas.test.mjs demandas-e2e.mjs demandas-sol.test.mjs"
copiarTestes() { mkdir -p "$1/$A/amostras"; for t in $NOVOS; do cp "$A/$t" "$1/$A/"; done; cp "$A/amostras/"* "$1/$A/amostras/"; }

echo "== base: $BASE @$(git rev-parse --short "$BASE") · D6: HEAD @$(git rev-parse --short HEAD) · patch sha256 $(sha256sum "$PATCH" | cut -c1-16)"
v=$(git show "$BASE:index.html" | grep -o 'name="rf-versao" content="[0-9]*"' | grep -o '[0-9]\+'); ok "base é a SOL v$v"
git worktree add --detach "$COPIA" "$BASE" >/dev/null 2>&1 || { erro "não criei a cópia"; exit 1; }
(cd "$COPIA" && git apply --check "$PATCH" && git apply "$PATCH") && ok "patch da etapa 8 aplicado na cópia" || { erro "patch não aplica em $BASE"; exit 1; }
n=$(cd "$COPIA" && git diff --numstat index.html | awk '{print $1"+/"$2"-"}'); [ "$n" = "1+/0-" ] && ok "index.html: só 1 linha nova ($n)" || erro "index.html mudou além de 1 linha ($n)"
(cd "$COPIA" && git diff -U0 index.html | grep '^+<script' | sed 's/^/      /')
mud=$(cd "$COPIA" && { git diff --name-only; git ls-files --others --exclude-standard; } | sort -u | tr '\n' ' ')
esperado="aprovacao-visual/demandas/c2/servidor-aprovacoes-simulado.js aprovacao-visual/demandas/conexoes.js aprovacao-visual/demandas/d4/ORIGEM.md aprovacao-visual/demandas/d4/canal-joana-d4.mjs aprovacao-visual/demandas/demandas-core.js aprovacao-visual/demandas/demandas-no-estudio.js aprovacao-visual/demandas/index.html aprovacao-visual/demandas/simulacao/ia-joana-simuladas.js aprovacao-visual/demandas/simulacao/servidor-d4-simulado.js aprovacao-visual/prototipo/index.html index.html "
[ "$mud" = "$esperado" ] && ok "só mudam: $mud" || erro "mudou fora do previsto: $mud"
for f in paineis/ estudio-integrado/ joana-estudio-d4/ conta.js sw.js ia/ supabase/ aprovacao-visual/captura/ aprovacao-visual/ditado/ aprovacao-visual/comparacao/ aprovacao-visual/anexos/ aprovacao-visual/integracao/ aprovacao-visual/prototipo/aprovacao-core.js; do
  c=$(cd "$COPIA" && git diff --name-only -- "$f" | wc -l); [ "$c" = "0" ] && ok "intacto: $f" || erro "mudou: $f"
done
h=$(sha256sum "$COPIA/aprovacao-visual/demandas/d4/canal-joana-d4.mjs" | cut -c1-64)
[ "$h" = "aa48e85059bd97491293324fdd938322eeda97e3cf002677ae31b38a0ee3675f" ] && ok "canal do D4: cópia literal de 9835cf8 (sha256 confere)" || erro "canal do D4 diferente da cópia literal"

antes="$TMP/antes.txt"; (cd "$COPIA" && git status --porcelain --untracked-files=all | sort) > "$antes"
echo "== regressão do D7 (suítes da v$v) na cópia com o patch"
(cd "$COPIA" && node paineis/gerar-previa.mjs >/dev/null 2>&1)
for t in v14/v14 parecer-d5/parecer paineis/paineis integracao-visual/integracao conta/conta; do
  [ -f "$COPIA/testes/$t.test.mjs" ] || continue
  if (cd "$COPIA" && node --test --test-concurrency=1 "testes/$t.test.mjs" >"$TMP/d7.txt" 2>&1); then ok "D7 $t: $(passa "$TMP/d7.txt") aprovados"
  else erro "D7 $t"; grep -E "^not ok" "$TMP/d7.txt" | head; fi
done
if [ -f "$COPIA/testes/modos/modos.test.mjs" ]; then
  if (cd "$COPIA" && node --test --test-concurrency=1 testes/modos/modos.test.mjs >"$TMP/mo.txt" 2>&1); then ok "D7 modos: $(passa "$TMP/mo.txt") aprovados"
  # a trava M-08 do D7 ("nenhum arquivo do D6 difere do main além do combinado") acusa o próprio patch por definição:
  # só é aceita se for a ÚNICA falha e acusar só arquivos deste patch
  elif [ "$(grep -cE '^not ok' "$TMP/mo.txt")" = "1" ] && grep -q '^not ok .* M-08 ' "$TMP/mo.txt" && grep -q 'fora do combinado' "$TMP/mo.txt" \
       && ! grep -A40 'fora do combinado' "$TMP/mo.txt" | grep -o "'aprovacao-visual/[^']*'" | tr -d "'" | grep -vxFf <(echo "$esperado" | tr ' ' '\n' | grep .); then
    ok "D7 modos: $(passa "$TMP/mo.txt") aprovados + M-08: a trava “arquivos do D6 fora do combinado” acusa só arquivos deste patch — esperado até o D7 integrar"
  else erro "D7 modos"; grep -E "^not ok" "$TMP/mo.txt" | head; fi
fi

echo "== regressão do D6 que está na cópia (etapas 1 a 6) + etapa 8"
for t in aprovacao.test.cjs captura.test.cjs integracao.test.cjs ditado.test.cjs comparacao.test.cjs anexos.test.mjs; do
  [ -f "$COPIA/$A/$t" ] || continue
  (cd "$COPIA" && node --test "$A/$t" >"$TMP/n.txt" 2>&1) && ok "D6 $t: $(passa "$TMP/n.txt") aprovados" || { erro "D6 $t"; grep -E "^not ok" "$TMP/n.txt" | head; }
done
for t in tela-e2e captura-e2e ditado-e2e comparacao-e2e anexos-e2e; do
  [ -f "$COPIA/$A/$t.mjs" ] || continue
  (cd "$COPIA" && node "$A/$t.mjs" >"$TMP/e.txt" 2>&1) && ok "D6 $t (navegador): $(tail -1 "$TMP/e.txt")" || { erro "D6 $t"; grep FAIL "$TMP/e.txt" | head; }
done
copiarTestes "$COPIA"
(cd "$COPIA" && node --test "$A/demandas.test.mjs" >"$TMP/n.txt" 2>&1) && ok "D6 etapa 8 núcleo/C-2/canal (arquivos da v$v): $(passa "$TMP/n.txt") aprovados" || { erro "D6 demandas.test"; grep -E "^not ok" "$TMP/n.txt" | head; }
(cd "$COPIA" && node "$A/demandas-e2e.mjs" >"$TMP/e.txt" 2>&1) && ok "D6 etapa 8 protótipo (navegador): $(tail -1 "$TMP/e.txt")" || { erro "D6 demandas-e2e"; grep FAIL "$TMP/e.txt" | head; }
(cd "$COPIA" && IMAGENS="${IMAGENS:-}" node --test --test-concurrency=1 "$A/demandas-sol.test.mjs" >"$TMP/s.txt" 2>&1) && ok "D6 etapa 8 DENTRO do Estúdio v$v: $(passa "$TMP/s.txt") aprovados" || { erro "D6 demandas no Estúdio"; grep -E "^not ok" "$TMP/s.txt"; }
grep -E "^(ok|not ok) " "$TMP/s.txt" | sed 's/^/      /'
(cd "$COPIA" && git status --porcelain --untracked-files=all | sort | comm -13 "$antes" - | while IFS= read -r l; do
  f="${l:3}"; if [ "${l:0:2}" = "??" ]; then rm -rf -- "$f"; else git checkout -q -- "$f"; fi; done)

echo "== compatibilidade: a ponte por cima da candidata fc5bddd (correções 4761702)"
git worktree add --detach "$COPIA2" "$BASE" >/dev/null 2>&1
if (cd "$COPIA2" && git apply "$CORR" 2>/dev/null && git apply --check "$PATCH" && git apply "$PATCH"); then
  ok "sol-v14-correcoes.patch + sol-v14-demandas.patch aplicam juntos (nesta ordem)"
  copiarTestes "$COPIA2"
  (cd "$COPIA2" && node --test --test-concurrency=1 "$A/demandas-sol.test.mjs" >"$TMP/s2.txt" 2>&1) && ok "D6 etapa 8 DENTRO do Estúdio com a candidata: $(passa "$TMP/s2.txt") aprovados" || { erro "etapa 8 com a candidata"; grep -E "^not ok" "$TMP/s2.txt"; }
else erro "a ponte não entra por cima da candidata fc5bddd"; fi

echo "== reversão"
(cd "$COPIA" && git apply -R "$PATCH") && ok "git apply -R aplicado" || erro "reversão não aplica"
rest=$(cd "$COPIA" && git status --porcelain --untracked-files=all | wc -l); [ "$rest" = "0" ] && ok "a cópia voltou exatamente ao original (git status limpo)" || { erro "sobrou diferença depois da reversão"; (cd "$COPIA" && git status --short | head); }

echo; [ "$falhas" -eq 0 ] && echo "ENSAIO OK: a ponte da etapa 8 entra na SOL v$v com 1 linha no index.html, a pasta demandas/ e a mensagem “entrega” na marcação, sem tocar no D7/D8/D4; passa a regressão, roda o fluxo em duas rodadas dentro do Estúdio, convive com a candidata fc5bddd e sai inteira com git apply -R." || echo "ENSAIO COM $falhas FALHA(S)"
[ "$falhas" -eq 0 ]
