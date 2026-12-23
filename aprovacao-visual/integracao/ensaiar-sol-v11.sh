#!/usr/bin/env bash
# ENSAIO da integração do D6 na SOL v11 — numa cópia descartável do main. Nada é enviado, nada é mesclado.
# 1) confere que o ramo do D6 entra no main sem conflito e sem tocar em arquivo de outro desenvolvedor;
# 2) aplica integracao/sol-v11-d6.patch (1 linha no index.html) na cópia;
# 3) roda os testes do D7 (painéis e conta) e do D6 na cópia, servida por http (origem real, não file://).
# 4) etapa 4 (aprovada): aplica também integracao/sol-v11-captura.patch (+1 linha) e roda a captura na cópia. Guia: INTEGRACAO.md.
# 5) delta do ditado (apontamento do D4 49e7e84): aplica integracao/sol-v11-ditado.patch (+4/−13) e roda tudo de novo, mais o ditado.
# 6) etapa 5 aprovada (comparação visual): aplica integracao/sol-v11-comparacao.patch (+1) e roda tudo de novo, mais a comparação.
# Uso: bash aprovacao-visual/integracao/ensaiar-sol-v11.sh [ref-do-main]   (padrão origin/main; precisa de Node 22, python3 e Chrome)
# A suíte da conta (do D7/D1) usa playwright e o SDK supabase-js 2.120.0 em /opt/npm-tools (ou SDK_JS=<caminho>), como no ambiente deles.
set -uo pipefail
AQUI="$(cd "$(dirname "$0")/../.." && pwd)"; cd "$AQUI"
MAIN="${1:-origin/main}"
TMP="$(mktemp -d)"; COPIA="$TMP/sol"; SRV=""; SRV2=""
limpar() { [ -n "$SRV" ] && kill "$SRV" 2>/dev/null; [ -n "$SRV2" ] && kill "$SRV2" 2>/dev/null; git worktree remove --force "$COPIA" >/dev/null 2>&1; rm -rf "$TMP"; }
trap limpar EXIT
falhas=0; ok() { echo "OK    $*"; }; erro() { echo "FALHA $*"; falhas=$((falhas+1)); }

echo "== base: $MAIN @$(git rev-parse --short "$MAIN") · D6: HEAD @$(git rev-parse --short HEAD)"
v=$(git show "$MAIN:index.html" | grep -o 'name="rf-versao" content="[0-9]*"' | grep -o '[0-9]\+')
[ "$v" = "11" ] && ok "main é a SOL v11 (rf-versao=$v)" || erro "main não é a SOL v11 (rf-versao=$v)"

fora=$(git diff --name-only "$(git merge-base "$MAIN" HEAD)" HEAD | grep -v '^aprovacao-visual/' | wc -l)
[ "$fora" = "0" ] && ok "o D6 só mexe em aprovacao-visual/ (0 arquivos fora)" || erro "$fora arquivo(s) fora de aprovacao-visual/"
if git merge-tree --write-tree "$MAIN" HEAD >/dev/null 2>&1; then ok "fusão D6 × main sem conflito (git merge-tree)"; else erro "conflito na fusão D6 × main"; fi

git worktree add --detach "$COPIA" "$MAIN" >/dev/null 2>&1 || { erro "não criei a cópia do main"; exit 1; }
cp -r aprovacao-visual "$COPIA/"
(cd "$COPIA" && git apply --check aprovacao-visual/integracao/sol-v11-d6.patch && git apply aprovacao-visual/integracao/sol-v11-d6.patch) && ok "patch de 1 linha aplicado no index.html da cópia" || erro "patch não aplica no main"
n=$(cd "$COPIA" && git diff --numstat index.html | awk '{print $1"+/"$2"-"}'); [ "$n" = "1+/0-" ] && ok "index.html: só +1 linha ($n)" || erro "index.html mudou além de 1 linha ($n)"

echo "== testes do D7 e da conta na cópia integrada"
(cd "$COPIA" && node --test testes/paineis/paineis.test.mjs >"$TMP/p.txt" 2>&1) && ok "painéis do D7: $(grep -E '^# pass' "$TMP/p.txt" | awk '{print $3}') aprovados" || { erro "painéis do D7"; grep -E "^not ok" "$TMP/p.txt" | head; }
(cd "$COPIA" && SDK_JS="${SDK_JS:-/opt/npm-tools/node_modules/@supabase/supabase-js/dist/umd/supabase.js}" node --test testes/conta/conta.test.mjs >"$TMP/c.txt" 2>&1) && ok "conta: $(grep -E '^# pass' "$TMP/c.txt" | awk '{print $3}') aprovados" || { erro "conta"; grep -E "^not ok" "$TMP/c.txt" | head; }

echo "== D6 na cópia (servida por http)"
PORTA=$((8600 + RANDOM % 300))
(cd "$COPIA" && exec python3 -I -m http.server "$PORTA" --bind 127.0.0.1 >/dev/null 2>&1) & SRV=$!
(cd "$COPIA" && exec python3 -I -m http.server "$((PORTA + 1))" --bind 127.0.0.1 >/dev/null 2>&1) & SRV2=$!   # outra origem (outra porta), para o teste de origem fixa
sleep 1
(cd "$COPIA" && node --test aprovacao-visual/teste/aprovacao.test.cjs >"$TMP/d.txt" 2>&1) && ok "núcleo do D6: $(grep -E '^# pass' "$TMP/d.txt" | awk '{print $3}') aprovados" || erro "núcleo do D6"
if (cd "$COPIA" && SOL_V11_URL="http://127.0.0.1:$PORTA/" SOL_V11_OUTRA="http://127.0.0.1:$((PORTA + 1))/" node aprovacao-visual/teste/tela-e2e.mjs --so-v11 >"$TMP/e.txt" 2>&1); then ok "tela na SOL v11 integrada: $(tail -1 "$TMP/e.txt")"; else erro "tela na SOL v11"; grep FAIL "$TMP/e.txt"; fi
grep -E "^(PASS|FAIL)" "$TMP/e.txt" | sed 's/^/      /'

echo "== etapa 4 (aprovada): + linha da aba \"Navegar e capturar\""
(cd "$COPIA" && git apply --check aprovacao-visual/integracao/sol-v11-captura.patch && git apply aprovacao-visual/integracao/sol-v11-captura.patch) && ok "patch da etapa 4 aplica depois do da etapa 3" || erro "patch da etapa 4 não aplica"
n=$(cd "$COPIA" && git diff --numstat index.html | awk '{print $1"+/"$2"-"}'); [ "$n" = "2+/0-" ] && ok "index.html: só +2 linhas no total ($n)" || erro "index.html mudou além de 2 linhas ($n)"
(cd "$COPIA" && node --test testes/paineis/paineis.test.mjs >"$TMP/p2.txt" 2>&1) && ok "painéis do D7 com as 2 linhas: $(grep -E '^# pass' "$TMP/p2.txt" | awk '{print $3}') aprovados" || erro "painéis do D7 com as 2 linhas"
(cd "$COPIA" && node --test aprovacao-visual/teste/captura.test.cjs >"$TMP/k.txt" 2>&1) && ok "núcleo da captura: $(grep -E '^# pass' "$TMP/k.txt" | awk '{print $3}') aprovados" || erro "núcleo da captura"
if (cd "$COPIA" && SOL_V11_URL="http://127.0.0.1:$PORTA/" SOL_V11_OUTRA="http://127.0.0.1:$((PORTA + 1))/" node aprovacao-visual/teste/tela-e2e.mjs --so-v11 >"$TMP/e2.txt" 2>&1); then ok "D6 (etapa 3) continua igual com as 2 linhas: $(tail -1 "$TMP/e2.txt")"; else erro "D6 com as 2 linhas"; grep FAIL "$TMP/e2.txt"; fi
if (cd "$COPIA" && SOL_V11_URL="http://127.0.0.1:$PORTA/" node aprovacao-visual/teste/captura-e2e.mjs --so-v11 >"$TMP/k2.txt" 2>&1); then ok "captura na SOL v11: $(tail -1 "$TMP/k2.txt")"; else erro "captura na SOL v11"; grep FAIL "$TMP/k2.txt"; fi
grep -E "^(PASS|FAIL)" "$TMP/k2.txt" | sed 's/^/      /'

echo "== delta do ditado (apontamento do D4 49e7e84): desligado por padrão, local primeiro, consentimento antes do externo"
(cd "$COPIA" && git apply --check aprovacao-visual/integracao/sol-v11-ditado.patch && git apply aprovacao-visual/integracao/sol-v11-ditado.patch) && ok "patch do ditado aplica depois dos 2 anteriores" || erro "patch do ditado não aplica"
n=$(cd "$COPIA" && git diff --numstat index.html | awk '{print $1"+/"$2"-"}'); [ "$n" = "6+/13-" ] && ok "index.html no total: $n (2 linhas das etapas 3 e 4 + ditado: 1 linha de script e ligarVoz() de 13 para 4 linhas)" || erro "index.html mudou além do previsto ($n)"
(cd "$COPIA" && node --test testes/paineis/paineis.test.mjs >"$TMP/p3.txt" 2>&1) && ok "painéis do D7 com o ditado: $(grep -E '^# pass' "$TMP/p3.txt" | awk '{print $3}') aprovados" || erro "painéis do D7 com o ditado"
(cd "$COPIA" && SDK_JS="${SDK_JS:-/opt/npm-tools/node_modules/@supabase/supabase-js/dist/umd/supabase.js}" node --test testes/conta/conta.test.mjs >"$TMP/c3.txt" 2>&1) && ok "conta com o ditado: $(grep -E '^# pass' "$TMP/c3.txt" | awk '{print $3}') aprovados" || { erro "conta com o ditado"; grep -E "^not ok" "$TMP/c3.txt" | head; }
(cd "$COPIA" && node --test aprovacao-visual/teste/ditado.test.cjs >"$TMP/t.txt" 2>&1) && ok "núcleo do ditado: $(grep -E '^# pass' "$TMP/t.txt" | awk '{print $3}') aprovados" || erro "núcleo do ditado"
if (cd "$COPIA" && SOL_V11_URL="http://127.0.0.1:$PORTA/" SOL_V11_OUTRA="http://127.0.0.1:$((PORTA + 1))/" node aprovacao-visual/teste/tela-e2e.mjs --so-v11 >"$TMP/e3.txt" 2>&1); then ok "marcação (etapa 3) igual com o ditado: $(tail -1 "$TMP/e3.txt")"; else erro "marcação com o ditado"; grep FAIL "$TMP/e3.txt"; fi
if (cd "$COPIA" && SOL_V11_URL="http://127.0.0.1:$PORTA/" node aprovacao-visual/teste/captura-e2e.mjs --so-v11 >"$TMP/k3.txt" 2>&1); then ok "captura (etapa 4) igual com o ditado: $(tail -1 "$TMP/k3.txt")"; else erro "captura com o ditado"; grep FAIL "$TMP/k3.txt"; fi
if (cd "$COPIA" && SOL_V11_URL="http://127.0.0.1:$PORTA/" node aprovacao-visual/teste/ditado-e2e.mjs --so-v11 >"$TMP/t2.txt" 2>&1); then ok "ditado no microfone da conversa da SOL v11: $(tail -1 "$TMP/t2.txt")"; else erro "ditado na SOL v11"; grep FAIL "$TMP/t2.txt"; fi
grep -E "^(PASS|FAIL)" "$TMP/t2.txt" | sed 's/^/      /'

echo "== etapa 5 (aprovada): + linha de \"Comparar versões\" (tela cheia, Alt+C)"
(cd "$COPIA" && git apply --check aprovacao-visual/integracao/sol-v11-comparacao.patch && git apply aprovacao-visual/integracao/sol-v11-comparacao.patch) && ok "patch da comparação aplica depois dos 3 anteriores" || erro "patch da comparação não aplica"
n=$(cd "$COPIA" && git diff --numstat index.html | awk '{print $1"+/"$2"-"}'); [ "$n" = "7+/13-" ] && ok "index.html no total: $n (+1 linha da comparação)" || erro "index.html mudou além do previsto ($n)"
(cd "$COPIA" && node --test testes/paineis/paineis.test.mjs >"$TMP/p4.txt" 2>&1) && ok "painéis do D7 com a comparação: $(grep -E '^# pass' "$TMP/p4.txt" | awk '{print $3}') aprovados" || erro "painéis do D7 com a comparação"
(cd "$COPIA" && SDK_JS="${SDK_JS:-/opt/npm-tools/node_modules/@supabase/supabase-js/dist/umd/supabase.js}" node --test testes/conta/conta.test.mjs >"$TMP/c4.txt" 2>&1) && ok "conta com a comparação: $(grep -E '^# pass' "$TMP/c4.txt" | awk '{print $3}') aprovados" || { erro "conta com a comparação"; grep -E "^not ok" "$TMP/c4.txt" | head; }
(cd "$COPIA" && node --test aprovacao-visual/teste/comparacao.test.cjs >"$TMP/m.txt" 2>&1) && ok "núcleo da comparação: $(grep -E '^# pass' "$TMP/m.txt" | awk '{print $3}') aprovados" || erro "núcleo da comparação"
if (cd "$COPIA" && SOL_V11_URL="http://127.0.0.1:$PORTA/" SOL_V11_OUTRA="http://127.0.0.1:$((PORTA + 1))/" node aprovacao-visual/teste/tela-e2e.mjs --so-v11 >"$TMP/e4.txt" 2>&1); then ok "marcação igual com a comparação: $(tail -1 "$TMP/e4.txt")"; else erro "marcação com a comparação"; grep FAIL "$TMP/e4.txt"; fi
if (cd "$COPIA" && SOL_V11_URL="http://127.0.0.1:$PORTA/" node aprovacao-visual/teste/captura-e2e.mjs --so-v11 >"$TMP/k4.txt" 2>&1); then ok "captura igual com a comparação: $(tail -1 "$TMP/k4.txt")"; else erro "captura com a comparação"; grep FAIL "$TMP/k4.txt"; fi
if (cd "$COPIA" && SOL_V11_URL="http://127.0.0.1:$PORTA/" node aprovacao-visual/teste/ditado-e2e.mjs --so-v11 >"$TMP/t4.txt" 2>&1); then ok "ditado igual com a comparação: $(tail -1 "$TMP/t4.txt")"; else erro "ditado com a comparação"; grep FAIL "$TMP/t4.txt"; fi
if (cd "$COPIA" && SOL_V11_URL="http://127.0.0.1:$PORTA/" node aprovacao-visual/teste/comparacao-e2e.mjs --so-v11 >"$TMP/m2.txt" 2>&1); then ok "comparação na SOL v11: $(tail -1 "$TMP/m2.txt")"; else erro "comparação na SOL v11"; grep FAIL "$TMP/m2.txt"; fi
grep -E "^(PASS|FAIL)" "$TMP/m2.txt" | sed 's/^/      /'

echo; [ "$falhas" -eq 0 ] && echo "ENSAIO OK: o D6 integra na SOL v11 com 1 linha (etapa 3), a captura com mais 1 (etapa 4), o ditado com privacidade (delta do D4) e a comparação com mais 1 (etapa 5), sem conflito e sem quebrar os testes do D7." || echo "ENSAIO COM $falhas FALHA(S)"
[ "$falhas" -eq 0 ]
