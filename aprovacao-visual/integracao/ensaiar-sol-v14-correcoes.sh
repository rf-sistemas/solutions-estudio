#!/usr/bin/env bash
# ENSAIO da NOVA CANDIDATA do D6 (etapa 7 aprovada + correções do parecer D5 4761702: E7-1..E7-9, C-1, C-3, C-4, I-1, I-2, I-5, I-6)
# numa cópia descartável da SOL.
# Nada é enviado, nada é mesclado. Base: o trabalho atual do D7 (origin/claude/d7-sol-v14 = SOL v14 @3525978) ou outra ref.
# 1) aplica integracao/sol-v14-correcoes.patch na cópia: 2 linhas no index.html (ponte do D6: data-produtividade="1" data-revisores;
#    ponte da comparação: data-revisores) + o delta nos arquivos do D6 (marcação, produtividade, comparação, anexos);
# 2) confere que nenhum arquivo do D7, D8 ou D4 muda, nem a captura e o ditado;
# 3) roda TODA a regressão: as suítes da v14 do D7 e as do D6 (etapas 1 a 7), na cópia com o patch;
# 4) desfaz o patch (git apply -R) e confere que a cópia volta byte a byte ao original.
# Uso: bash aprovacao-visual/integracao/ensaiar-sol-v14-produtividade.sh [ref]   (Node 22, python3, Chrome, Playwright; SDK_JS p/ a conta)
set -uo pipefail
AQUI="$(cd "$(dirname "$0")/../.." && pwd)"; cd "$AQUI"
BASE="${1:-origin/claude/d7-sol-v14}"
PATCH="$AQUI/aprovacao-visual/integracao/sol-v14-correcoes.patch"
TMP="$(mktemp -d)"; COPIA="$TMP/sol"
limpar() { git worktree remove --force "$COPIA" >/dev/null 2>&1; rm -rf "$TMP"; }
trap limpar EXIT
falhas=0; ok() { echo "OK    $*"; }; erro() { echo "FALHA $*"; falhas=$((falhas+1)); }
passa() { grep -E '^# pass' "$1" | awk '{print $3}'; }
export D6_GIT="$AQUI" SDK_JS="${SDK_JS:-/opt/npm-tools/node_modules/@supabase/supabase-js/dist/umd/supabase.js}"

echo "== base: $BASE @$(git rev-parse --short "$BASE") · D6: HEAD @$(git rev-parse --short HEAD) · patch sha256 $(sha256sum "$PATCH" | cut -c1-16)"
v=$(git show "$BASE:index.html" | grep -o 'name="rf-versao" content="[0-9]*"' | grep -o '[0-9]\+'); ok "base é a SOL v$v"
git worktree add --detach "$COPIA" "$BASE" >/dev/null 2>&1 || { erro "não criei a cópia"; exit 1; }
(cd "$COPIA" && git apply --check "$PATCH" && git apply "$PATCH") && ok "patch da candidata aplicado na cópia" || { erro "patch não aplica em $BASE"; exit 1; }
n=$(cd "$COPIA" && git diff --numstat index.html | awk '{print $1"+/"$2"-"}'); [ "$n" = "2+/2-" ] && ok "index.html: só 2 linhas trocadas ($n: atributos data-* nas pontes do D6 e da comparação)" || erro "index.html mudou além de 2 linhas ($n)"
(cd "$COPIA" && git diff -U0 index.html | grep '^+<script' | sed 's/^/      /')
mud=$(cd "$COPIA" && { git diff --name-only; git ls-files --others --exclude-standard; } | sort -u | tr '\n' ' ')
esperado="aprovacao-visual/anexos/integridade-anexos.js aprovacao-visual/comparacao/comparacao-core.js aprovacao-visual/comparacao/comparacao-no-estudio.js aprovacao-visual/comparacao/index.html aprovacao-visual/integracao/d6-no-estudio.js aprovacao-visual/produtividade/produtividade-core.js aprovacao-visual/produtividade/produtividade-marcacao.js aprovacao-visual/prototipo/aprovacao-core.js aprovacao-visual/prototipo/armazem-d6.js aprovacao-visual/prototipo/index.html index.html "
[ "$mud" = "$esperado" ] && ok "só mudam: $mud" || erro "mudou fora do previsto: $mud"
(cd "$COPIA" && git add -N aprovacao-visual && git diff --stat | tail -1 | sed 's/^/      /' && git reset -q)
for f in paineis/ estudio-integrado/ joana-estudio-d4/ conta.js sw.js ia/ aprovacao-visual/captura/ aprovacao-visual/ditado/; do
  c=$(cd "$COPIA" && git diff --name-only -- "$f" | wc -l); [ "$c" = "0" ] && ok "intacto: $f" || erro "mudou: $f"
done

antes="$TMP/antes.txt"; (cd "$COPIA" && git status --porcelain --untracked-files=all | sort) > "$antes"   # o que é do patch; o resto que aparecer é dos testes
echo "== regressão do D7 (suítes da v$v) na cópia com o patch"
(cd "$COPIA" && node paineis/gerar-previa.mjs >/dev/null 2>&1)
for t in v14/v14 parecer-d5/parecer paineis/paineis integracao-visual/integracao conta/conta; do
  [ -f "$COPIA/testes/$t.test.mjs" ] || continue
  if (cd "$COPIA" && node --test --test-concurrency=1 "testes/$t.test.mjs" >"$TMP/d7.txt" 2>&1); then ok "D7 $t: $(passa "$TMP/d7.txt") aprovados"
  else erro "D7 $t"; grep -E "^not ok" "$TMP/d7.txt" | head; fi
done
if [ -f "$COPIA/testes/modos/modos.test.mjs" ]; then
  if (cd "$COPIA" && node --test --test-concurrency=1 testes/modos/modos.test.mjs >"$TMP/mo.txt" 2>&1); then ok "D7 modos: $(passa "$TMP/mo.txt") aprovados"
  # O M-08 do D7 termina com uma trava: "nenhum arquivo do D6 difere do main além do combinado". Com um patch do D6 aplicado ela acusa
  # o próprio patch por definição. Só é aceita se for a ÚNICA falha, com essa mensagem e acusando só os arquivos do patch.
  elif [ "$(grep -cE '^not ok' "$TMP/mo.txt")" = "1" ] && grep -q '^not ok .* M-08 ' "$TMP/mo.txt" && grep -q 'fora do combinado' "$TMP/mo.txt" \
       && ! grep -A40 'fora do combinado' "$TMP/mo.txt" | grep -o "'aprovacao-visual/[^']*'" | tr -d "'" | grep -vxFf <(echo "$esperado" | tr ' ' '\n' | grep .); then
    acus=$(grep -A40 'fora do combinado' "$TMP/mo.txt" | grep -o "'aprovacao-visual/[^']*'" | tr -d "'" | sort -u | sed 's#aprovacao-visual/##' | tr '\n' ' ')
    ok "D7 modos: $(passa "$TMP/mo.txt") aprovados + M-08 com as medidas de tela aprovadas; a trava “arquivos do D6 fora do combinado” acusa só arquivos do próprio patch ($acus) — esperado até o D7 integrar"
  else erro "D7 modos"; grep -E "^not ok" "$TMP/mo.txt" | head; fi
fi

echo "== regressão do D6 (etapas 1 a 7) contra os arquivos da cópia"
cp -r aprovacao-visual/teste/. "$COPIA/aprovacao-visual/teste/"
A=aprovacao-visual/teste
for t in aprovacao.test.cjs captura.test.cjs integracao.test.cjs ditado.test.cjs comparacao.test.cjs anexos.test.mjs produtividade.test.cjs correcoes-4761702.test.cjs; do
  (cd "$COPIA" && node --test "$A/$t" >"$TMP/n.txt" 2>&1) && ok "D6 $t: $(passa "$TMP/n.txt") aprovados" || { erro "D6 $t"; grep -E "^not ok" "$TMP/n.txt" | head; }
done
for t in tela-e2e captura-e2e ditado-e2e comparacao-e2e anexos-e2e produtividade-e2e correcoes-4761702-e2e; do
  (cd "$COPIA" && node "$A/$t.mjs" >"$TMP/e.txt" 2>&1) && ok "D6 $t (navegador): $(tail -1 "$TMP/e.txt")" || { erro "D6 $t"; grep FAIL "$TMP/e.txt" | head; }
done
(cd "$COPIA" && node --test --test-concurrency=1 "$A/produtividade-sol.test.mjs" >"$TMP/s.txt" 2>&1) && ok "D6 produtividade DENTRO do Estúdio v$v: $(passa "$TMP/s.txt") aprovados" || { erro "D6 produtividade no Estúdio"; grep -E "^not ok" "$TMP/s.txt"; }
grep -E "^(ok|not ok) " "$TMP/s.txt" | sed 's/^/      /'
(cd "$COPIA" && bash "$A/mutacoes.sh" >"$TMP/m.txt" 2>&1) && ok "D6 mutações: $(tail -1 "$TMP/m.txt")" || { erro "D6 mutações"; grep -v '^PEGA' "$TMP/m.txt" | head; }
# devolve à cópia só o que os testes mexeram (cópias dos testes, saídas, prévia gerada); o patch fica
(cd "$COPIA" && git status --porcelain --untracked-files=all | sort | comm -13 "$antes" - | while IFS= read -r l; do
  f="${l:3}"; if [ "${l:0:2}" = "??" ]; then rm -f -- "$f"; else git checkout -q -- "$f"; fi; done)

echo "== reversão"
(cd "$COPIA" && git apply -R "$PATCH") && ok "git apply -R aplicado" || erro "reversão não aplica"
rest=$(cd "$COPIA" && git status --porcelain | wc -l); [ "$rest" = "0" ] && ok "a cópia voltou exatamente ao original (git status limpo)" || { erro "sobrou diferença depois da reversão"; (cd "$COPIA" && git status --short | head); }

echo; [ "$falhas" -eq 0 ] && echo "ENSAIO OK: a candidata do D6 (etapa 7 + correções 4761702) entra na SOL v$v com 2 linhas no index.html e o delta nos arquivos do D6, sem tocar no D7/D8/D4 nem na captura e no ditado, passa toda a regressão e as contraprovas e sai inteira com git apply -R." || echo "ENSAIO COM $falhas FALHA(S)"
[ "$falhas" -eq 0 ]
