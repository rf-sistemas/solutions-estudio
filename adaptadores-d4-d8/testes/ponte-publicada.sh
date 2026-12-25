#!/bin/bash
# D7 · a ponte publicada (main) antes e depois da peça "ponte": os testes que já moram no main (início rápido do D4, sessão real do D1 e Maestro) rodam
# sem alteração nas duas. Uso (raiz): bash adaptadores-d4-d8/testes/ponte-publicada.sh     Sem banco, sem rede externa.
set -eu; cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"; F=0; M=${D7_MAIN:-origin/main}; W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; echo "main: $(git rev-parse $M)"
for v in main pacote; do mkdir "$W/$v"; git archive $M | tar -x -C "$W/$v"; done; python3 adaptadores-d4-d8/propostas/aplicar.py "$W/pacote" ponte >/dev/null; cp adaptadores-d4-d8/cliente/central.mjs "$W/pacote/ponte/v2/"
for v in main pacote; do (cd "$W/$v" && node --test --test-reporter=tap ponte/v2/inicio.test.mjs ponte/v2/sessao.test.mjs protocolo/maestro/teste/r01-a2.test.mjs) > "$W/$v.tap" 2>&1 || F=1
  grep -E '^ *(not )?ok [0-9]+ - [A-Z]' "$W/$v.tap" | sed -E 's/^ *//; s/ok [0-9]+ - /ok /' | sort > "$W/$v.lista"; echo "$v: $(grep -c '^ok' "$W/$v.lista") aprovados, $(grep -c '^not ok' "$W/$v.lista" || true) reprovados"; grep '^not ok' "$W/$v.lista" || true; done
cmp -s "$W/main.lista" "$W/pacote.lista" || { echo "as listas diferem"; F=1; }
r=$(diff "$W/main/ponte/v2/executar.mjs" "$W/pacote/ponte/v2/executar.mjs" | grep -c '^<' || true); [ "$r" = 0 ] || F=1
echo "executar.mjs: $r linhas retiradas, $(diff "$W/main/ponte/v2/executar.mjs" "$W/pacote/ponte/v2/executar.mjs" | grep -c '^>') acrescentadas · mudam: $(diff -rq "$W/main/ponte" "$W/pacote/ponte" | sed "s#$W/##g" | sort | tr '\n' ';')"
[ $F = 0 ] && echo "ponte publicada: igual nas duas" || echo "ponte publicada: COM FALHA"; exit $F
