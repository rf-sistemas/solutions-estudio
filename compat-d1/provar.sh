#!/bin/bash
# D4 · item 2 da ordem de 22/12 — prova, numa árvore de trabalho TEMPORÁRIA, o que a consolidação do D1 precisa receber para a decisão segura funcionar.
# Nada é gravado no ramo do D1. Uso (raiz): bash compat-d1/provar.sh [consolidação do D1] [entrega que tem a pts-hml v2.14]
set -uo pipefail; cd "$(dirname "$0")/.."; D4R=$PWD; CONS=${1:-a05bed8}; V214=${2:-origin/entrega/k4k2a3-f2}; Q=decisao-segura-d4
L=$(mktemp -d); chmod 755 "$L"; W=$L/w; git worktree add -q --detach "$W" "$CONS"; trap 'cd "$D4R"; git worktree remove --force "$W"' EXIT; F=supabase/functions/pts-hml
ok() { [ "$2" = "$3" ] && echo "✔ $1" || { echo "✖ $1: esperado '$3', obtido '$2'"; R=1; }; }; R=0
versao() { grep -oE 'VERSAO = "[^"]+"' "$1" | cut -d'"' -f2; }
echo "consolidação $(git rev-parse --short "$CONS") · v2.14 $(git rev-parse --short "$V214") · D4 $(git rev-parse --short HEAD)"

# ---- PARTE A: a consolidação COMO ESTÁ ----
ok "CO-1 a consolidação traz a fonte da pts-hml v2.2" "$(versao "$W/$F/index.ts")" "pts-hml v2.2"
ok "CO-2 na v2.2 o patch da decisão é recusado por inteiro (não entra pela metade)" "$(cd "$W" && patch -p1 --dry-run -s < "$D4R/$Q/edge/pts-hml-rota.patch" >/dev/null 2>&1 && echo entrou || echo recusado)" recusado
cat > "$L/v3.sh" <<X
set -euo pipefail; cd "$W"; mkdir -p "$L/r/supabase/testes"; cp -r supabase "$L/r/"; cp -r "$D4R/autonomia-d4" "$L/r/"; cd "$L/r"
: > supabase/pts_hml_janela2_g1eb1t.sql; sed -i -E '/(prova_eventos_p0|05_fixtures)\.sql/s/\$/ || true/' autonomia-d4/testes/base.sh; export PORTA=55751; source autonomia-d4/testes/base.sh >/dev/null; set +e
cat_() { \$PSQL -d base -At -c "select n.nspname||p.proname||md5(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('pts_hml','public') and p.prokind='f' order by 1" | md5sum; }
a=\$(cat_); \$PSQL -d base -v ON_ERROR_STOP=1 -q -f "$D4R/$Q/sql/d4_decisao_segura.sql" > "$L/erro" 2>&1; r=\$?; [ "\$a" = "\$(cat_)" ] && echo "\$r igual \$(grep -c 'aplique antes' "$L/erro")"
X
ok "CO-3 num banco que só tem o SQL da consolidação (até v3) o SQL da decisão recusa e não deixa resto" "$(bash "$L/v3.sh" 2>"$L/v3.err" | tail -1)" "3 igual 1"
rotas() { grep -oE '/pts\\?/v1[A-Za-z0-9_/\\-]*' "$1" | tr -d '\\' | sed 's#/$##' | sort -u; }
git show "$V214:$F/index.ts" > "$L/i214.ts"; echo "rotas da v2.14 que somem se a v2.2 da consolidação for publicada no lugar:"; comm -13 <(rotas "$W/$F/index.ts") <(rotas "$L/i214.ts") | sed 's/^/   /'

# ---- PARTE B: a consolidação MAIS a base que falta ----
cd "$W"; git checkout -q "$V214" -- supabase/ORDEM.txt $F $(git ls-tree -r --name-only "$V214" supabase | grep -E '^supabase/((estudio_publico_v1|pts_hml_(v[45]|joana_v2))[^/]*\.sql|pts_hml_janela2_g1eb1t.sql)$')
# a ponte da Joana v2 (OD 015, 882ae3c) e a fonte do MCP v21 (lida por um teste da Joana) não estão na v2.14 nem no main: vêm deste ramo
git checkout -q "$(git -C "$D4R" rev-parse HEAD)" -- supabase/pts_hml_joana_v2.sql supabase/functions/mcp-estudio-v21
echo "trazidos da v2.14 (e, deste ramo, a ponte da Joana v2 e o MCP v21):"; git status --short | sed 's/^/   /'
ok "CO-4 só dois arquivos que o D1 já tem mudam: a função e o ORDEM.txt; o resto é novo" "$(git status --short | grep '^M' | awk '{print $2}' | tr '\n' ' ')" "supabase/ORDEM.txt $F/index.ts "
ok "CO-5 agora a fonte é a v2.14" "$(versao $F/index.ts)" "pts-hml v2.14"
cp -r "$D4R/autonomia-d4" "$D4R/$Q" .; ok "CO-6 o patch da decisão entra na v2.14 (só com deslocamento de linhas)" "$(patch -p1 --dry-run < $Q/edge/pts-hml-rota.patch 2>&1 | grep -ciE 'fail|reject|fuzz')" 0
bash $Q/testes/rodar.sh --sem-mutacoes > "$L/dec" 2>&1 & a=$!   # a decisão inteira sobre a árvore da consolidação
# a Joana do D4 que está na consolidação, com o SQL da decisão por cima do banco da v16
sed -i "s#^echo \"== base: ORDEM.txt#for f in autonomia-d4/sql/d4_central_seguro.sql autonomia-d4/sql/d4_projeto_repositorio.sql autonomia-d4/sql/d4_ordem_unica.sql $Q/sql/d4_decisao_segura.sql; do \$PSQL -d d4v16 -q -v ON_ERROR_STOP=1 -f \$f >/dev/null || exit 1; done; echo 'DECISAO POR CIMA'\n&#" joana-estudio-d4/testes/base.sh
PORTA=55753 bash joana-estudio-d4/testes/rodar.sh > "$L/joana" 2>&1 & b=$!
wait $a; ra=$?; wait $b; rb=$?
ok "CO-7 a suíte da decisão passa inteira sobre a consolidação + v2.14" "$ra $(grep -E '^testes:' "$L/dec")" "0 testes: 102 passaram, 0 falharam (os arquivos têm 102)"; grep -E '^(✖|✔ REV)' "$L/dec"
ok "CO-8 a Joana do D4 na consolidação passa nas 3 rodadas, a 2ª com a decisão segura no mesmo banco" "$rb $(grep -c 'DECISAO POR CIMA' "$L/joana") $(awk '/^ℹ fail/{f+=$3}END{print f}' "$L/joana")" "0 1 0"; grep -E '^ℹ (pass|fail)' "$L/joana" | tr '\n' ' '; echo; grep -E '^✖' "$L/joana" | head
[ -n "${GUARDA:-}" ] && cp "$L/dec" "$L/joana" "$L/v3.err" "$GUARDA/"; exit $R
