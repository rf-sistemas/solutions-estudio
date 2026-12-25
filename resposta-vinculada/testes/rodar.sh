#!/bin/bash
# bash resposta-vinculada/testes/rodar.sh   Node 22, PostgreSQL 16 e deno; rede para o git e os módulos fixados. Tudo descartável, nada real.
#   … rodar.sh mutacoes = 5 defeitos plantados.
# Bancos: d4 = canal do Estúdio do D4 (v5.5 + C-3c, o SQL do main) · canal4 = o canal v4 (9835cf8), para mostrar o pré-requisito.
set -uo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); cd "$AQUI/../.."
git cat-file -e 9835cf8 2>/dev/null || git fetch -q origin '+refs/heads/claude/*:refs/remotes/origin/claude/*'
export PORTA=${PORTA:-55660}
# a bancada do D4 depende de supabase/pts_hml_joana_v2.sql, que não está no main: a árvore de apoio é a do ramo dele (1b25853), com o joana-estudio-d4/ deste ramo por cima
C3C=1b2585368b0217cd3cbc366c95746b352a69a3ad; git cat-file -e $C3C 2>/dev/null || git fetch -q origin $C3C
X=$(mktemp -d); chmod 755 "$X"; git archive $C3C supabase | tar -x -C "$X"; git archive HEAD joana-estudio-d4 | tar -x -C "$X"; git -C "$X" init -q
source "$X/joana-estudio-d4/testes/base.sh"; set +e; trap 'parar_pg; rm -rf "$TMP" "$X"' EXIT
$PSQL -q -c "create database canal4 template base"
git show 9835cf8:joana-estudio-d4/sql/d4_joana_estudio.sql | $PSQL -d canal4 -q -1 -v ON_ERROR_STOP=1 -f - >/dev/null 2>"$TMP/err" || { echo "erro no canal v4"; grep -v NOTICE "$TMP/err" | head -5; exit 1; }
node joana-estudio-d4/testes/apoio/acessos-ficticios.mjs | $PSQL -d canal4 -q -v ON_ERROR_STOP=1 -f - >/dev/null || exit 1
export D4_PSQL="$PSQL"
T="node --test --experimental-strip-types --no-warnings --test-reporter=spec"
if [ "${1:-}" = mutacoes ]; then   # defeitos plantados: cada um tem de derrubar um teste de COMPORTAMENTO (o RV-01, que compara o texto, não conta)
  I=protocolo/joana-integral/v18/mcp-estudio-v28/index.ts; n=0; r=0
  um() { n=$((n+1)); sed -E "s#\"(\.\./){4}#\"file://$PWD/#" $I > "$TMP/i.ts"; sed -E "$2" "$TMP/i.ts" > "$TMP/m$n.ts"; cmp -s "$TMP/i.ts" "$TMP/m$n.ts" && { echo "M$n não mudou nada"; r=1; return; }
    INDICE="$TMP/m$n.ts" $T --test-name-pattern='RV-0[2-7]' "$AQUI/resposta.test.mjs" > "$TMP/x" 2>&1; f=$(sed '/failing tests/,$d' "$TMP/x" | grep -oE '^✖ RV-0[2-7]' | cut -c5- | tr '\n' ' '); [ -n "$f" ] && echo "M$n pego por $f· $1" || { echo "M$n ESCAPOU · $1"; r=1; }; }
  um "sem o login da sessão" '/^    loginMcp: uid,/d'
  um "módulo antigo (916b55f)" 's#9c1c9fed12ad5cd3da9e955df64e080589a458a0/joana#916b55facd3a19de0a9e8828d993780d8db20876/joana#'
  um "login fixo em vez do da sessão" "s#^    loginMcp: uid,#    loginMcp: '00000000-0000-4000-a000-00000000d0a1',#"
  um "sem a guarda de papel na Edge" 's#SO_JOANA\.has\(nome\)#false#'
  # no banco: a regra antiga, em que a resposta vinculada encerrava também as anteriores (o que o C-3c corrigiu)
  $PSQL -d d4 -At -q -c "select pg_get_functiondef(oid) from pg_proc where proname = '_recebimento_evento'" | sed "s/then evento = (new/then evento <= (new/" > "$TMP/f.sql"; grep -q 'evento <= (new' "$TMP/f.sql" || { echo "M5 não mudou nada"; r=1; }
  $PSQL -d d4 -q -v ON_ERROR_STOP=1 -f "$TMP/f.sql"; um "banco sem o C-3c (encerra as anteriores)" 's#^const VERSAO = #/* M5 */ const VERSAO = #'
  exit $r
fi
$T "$AQUI/resposta.test.mjs" > "$TMP/s" 2>&1; ok=$?
sed '/failing tests/,$d' "$TMP/s" | grep -E '^(✔|✖) |^RV' | sed -E 's/ \([0-9.]+ms\)//'
echo "passam $(sed '/failing tests/,$d' "$TMP/s" | grep -c '^✔'); falham $(sed '/failing tests/,$d' "$TMP/s" | grep -c '^✖')"
[ $ok = 0 ] || sed -n '/failing tests/,$p' "$TMP/s" | cut -c1-500 | head -60
exit $ok
