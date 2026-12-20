#!/usr/bin/env bash
# ENSAIO da etapa 6 do D6 (integridade de imagens, áudios e anexos; G-3/G-10 do parecer D5 1dacd07) numa cópia descartável.
# Nada é enviado, nada é mesclado. Base: a SOL publicada (main = v12 aba1ad3) ou outra ref (ex.: origin/claude/d7-sol-v13-modos).
# 1) aplica integracao/sol-v12-anexos.patch na cópia: 1 linha no index.html + o delta nos arquivos do D6 (já com as mudanças do D7 na v12);
# 2) confere que nenhum arquivo do D7, D8 ou D4 muda;
# 3) roda os testes do D7 (painéis, integração visual da v12, conta) e os do D6 (anexos) na cópia, servida por http;
# 4) desfaz o patch (git apply -R) e confere que a cópia volta byte a byte ao original.
# Uso: bash aprovacao-visual/integracao/ensaiar-sol-v12-anexos.sh [ref]   (padrão origin/main; Node 22, python3, Chrome)
set -uo pipefail
AQUI="$(cd "$(dirname "$0")/../.." && pwd)"; cd "$AQUI"
BASE="${1:-origin/main}"
PATCH="$AQUI/aprovacao-visual/integracao/sol-v12-anexos.patch"
TMP="$(mktemp -d)"; COPIA="$TMP/sol"; SRV=""
limpar() { [ -n "$SRV" ] && kill "$SRV" 2>/dev/null; git worktree remove --force "$COPIA" >/dev/null 2>&1; rm -rf "$TMP"; }
trap limpar EXIT
falhas=0; ok() { echo "OK    $*"; }; erro() { echo "FALHA $*"; falhas=$((falhas+1)); }
export D6_GIT="$AQUI"   # os testes leem os adaptadores do D4 (be0b5be) e do D8 (d65ff96) deste git, sem alterar nada

echo "== base: $BASE @$(git rev-parse --short "$BASE") · D6: HEAD @$(git rev-parse --short HEAD) · patch sha256 $(sha256sum "$PATCH" | cut -c1-16)"
v=$(git show "$BASE:index.html" | grep -o 'name="rf-versao" content="[0-9]*"' | grep -o '[0-9]\+'); ok "base é a SOL v$v"
git worktree add --detach "$COPIA" "$BASE" >/dev/null 2>&1 || { erro "não criei a cópia"; exit 1; }
(cd "$COPIA" && git apply --check "$PATCH" && git apply "$PATCH") && ok "patch da etapa 6 aplicado na cópia" || { erro "patch não aplica em $BASE"; exit 1; }
n=$(cd "$COPIA" && git diff --numstat index.html | awk '{print $1"+/"$2"-"}'); [ "$n" = "1+/0-" ] && ok "index.html: só +1 linha ($n)" || erro "index.html mudou além de 1 linha ($n)"
mud=$(cd "$COPIA" && { git diff --name-only; git ls-files --others --exclude-standard; } | sort -u | tr '\n' ' ')
esperado="aprovacao-visual/anexos/integridade-anexos.js aprovacao-visual/captura/captura-tela.js aprovacao-visual/captura/index.html aprovacao-visual/prototipo/index.html index.html "
[ "$mud" = "$esperado" ] && ok "só mudam: $mud" || erro "mudou fora do previsto: $mud"
(cd "$COPIA" && git diff --stat | tail -1 | sed 's/^/      /')
# a comparação aprovada (etapa 5) e os arquivos dos outros agentes não mudam
for f in paineis/ estudio-integrado/ joana-estudio-d4/ aprovacao-visual/comparacao/ conta.js; do
  c=$(cd "$COPIA" && git diff --name-only -- "$f" | wc -l); [ "$c" = "0" ] && ok "intacto: $f" || erro "mudou: $f"
done

echo "== testes do D7 na cópia com o patch"
(cd "$COPIA" && node --test testes/paineis/paineis.test.mjs >"$TMP/p.txt" 2>&1) && ok "painéis do D7: $(grep -E '^# pass' "$TMP/p.txt" | awk '{print $3}') aprovados" || { erro "painéis do D7"; grep -E "^not ok" "$TMP/p.txt" | head; }
if [ -f "$COPIA/testes/integracao-visual/integracao.test.mjs" ]; then
  (cd "$COPIA" && node --test testes/integracao-visual/integracao.test.mjs >"$TMP/iv.txt" 2>&1) && ok "integração visual do D7 (D6 no Estúdio): $(grep -E '^# pass' "$TMP/iv.txt" | awk '{print $3}') aprovados" || { erro "integração visual do D7"; grep -E "^not ok" "$TMP/iv.txt" | head; }
fi
if [ -f "$COPIA/testes/modos/modos.test.mjs" ]; then
  if (cd "$COPIA" && node --test testes/modos/modos.test.mjs >"$TMP/mo.txt" 2>&1); then ok "modos da v13 do D7: $(grep -E '^# pass' "$TMP/mo.txt" | awk '{print $3}') aprovados"
  # o M-08 do D7 termina conferindo que nenhum arquivo do D6 difere do main: com um patch do D6 aplicado isso falha por definição.
  # Só aceita se essa for a ÚNICA falha e a mensagem for essa (as medidas de tela do M-08 vêm antes e passaram).
  elif [ "$(grep -cE '^not ok' "$TMP/mo.txt")" = "1" ] && grep -q '^not ok .* M-08 ' "$TMP/mo.txt" && grep -q 'nenhum arquivo do D6 mudou' "$TMP/mo.txt"; then
    ok "modos da v13 do D7: $(grep -E '^# pass' "$TMP/mo.txt" | awk '{print $3}') aprovados + M-08 com as medidas de tela aprovadas; só a trava “nenhum arquivo do D6 mudou × main” acusa o próprio patch (esperado até o D7 integrar)"
  else erro "modos da v13"; grep -E "^not ok" "$TMP/mo.txt" | head; fi
fi
(cd "$COPIA" && SDK_JS="${SDK_JS:-/opt/npm-tools/node_modules/@supabase/supabase-js/dist/umd/supabase.js}" node --test testes/conta/conta.test.mjs >"$TMP/c.txt" 2>&1) && ok "conta: $(grep -E '^# pass' "$TMP/c.txt" | awk '{print $3}') aprovados" || { erro "conta"; grep -E "^not ok" "$TMP/c.txt" | head; }

echo "== testes do D6 (etapa 6) contra os arquivos da cópia"
mkdir -p "$COPIA/aprovacao-visual/teste"; cp aprovacao-visual/teste/anexos.test.mjs aprovacao-visual/teste/anexos-e2e.mjs "$COPIA/aprovacao-visual/teste/"
(cd "$COPIA" && node --test aprovacao-visual/teste/anexos.test.mjs >"$TMP/n.txt" 2>&1) && ok "núcleo dos anexos (com os adaptadores reais do D4/D8): $(grep -E '^# pass' "$TMP/n.txt" | awk '{print $3}') aprovados" || { erro "núcleo dos anexos"; grep -E "^not ok" "$TMP/n.txt" | head; }
if (cd "$COPIA" && node aprovacao-visual/teste/anexos-e2e.mjs >"$TMP/e.txt" 2>&1); then ok "marcação e captura da cópia (com as mudanças do D7) no navegador: $(tail -1 "$TMP/e.txt")"; else erro "anexos no navegador"; grep FAIL "$TMP/e.txt"; fi
grep -E "^(PASS|FAIL)" "$TMP/e.txt" | sed 's/^/      /'
PORTA=$((8600 + RANDOM % 300))
(cd "$COPIA" && exec python3 -I -m http.server "$PORTA" --bind 127.0.0.1 >/dev/null 2>&1) & SRV=$!
sleep 1
if (cd "$COPIA" && SOL_URL="http://127.0.0.1:$PORTA/" node aprovacao-visual/teste/anexos-e2e.mjs --so-sol >"$TMP/s.txt" 2>&1); then ok "no Estúdio integrado: $(tail -1 "$TMP/s.txt")"; else erro "anexos no Estúdio integrado"; grep FAIL "$TMP/s.txt"; fi
grep -E "^(PASS|FAIL)" "$TMP/s.txt" | sed 's/^/      /'
rm -f "$COPIA/aprovacao-visual/teste/anexos.test.mjs" "$COPIA/aprovacao-visual/teste/anexos-e2e.mjs"; rmdir "$COPIA/aprovacao-visual/teste" 2>/dev/null

echo "== reversão"
(cd "$COPIA" && git apply -R "$PATCH") && ok "git apply -R aplicado" || erro "reversão não aplica"
rest=$(cd "$COPIA" && { git status --porcelain; } | wc -l); [ "$rest" = "0" ] && ok "a cópia voltou exatamente ao original (git status limpo)" || { erro "sobrou diferença depois da reversão"; (cd "$COPIA" && git status --short | head); }

echo; [ "$falhas" -eq 0 ] && echo "ENSAIO OK: a etapa 6 do D6 entra na SOL v$v com 1 linha no index.html e o delta nos arquivos do D6, sem tocar no D7/D8/D4 nem na comparação aprovada, e sai inteira com git apply -R." || echo "ENSAIO COM $falhas FALHA(S)"
[ "$falhas" -eq 0 ]
