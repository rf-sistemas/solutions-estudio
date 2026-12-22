#!/usr/bin/env bash
# D7 · PR 19 · cobertura da suíte do D5 (conversa 1.0.2, solutions-tests ba608ec) com a conversa limpa.
# A conversa limpa é só CSS (data-conversa-limpa="1" nas linhas do D7 e do D6): o componente do D5 é o mesmo e os estados continuam no DOM.
# 1) suíte do D5 inteira sobre o index deste ramo SEM a camada visual  → cobre o comportamento do componente (tem de passar tudo);
# 2) a mesma suíte COM a conversa limpa → as únicas falhas permitidas são as que exigem o quadro/tempo VISÍVEL (ocultos por decisão do Renato);
# 3) testes/joana-rapida/conversa-limpa.test.mjs cobre o que a pessoa vê com a conversa limpa (L-01..L-06).
# Uso: D5_FERRAMENTA=<claude/d5-conversa-joana/d5> D5_PR19=<ba608ec/usabilidade/d5-conversa-pr19> bash testes/joana-rapida/d5-cobertura.sh
set -uo pipefail
RAIZ=$(cd "$(dirname "$0")/../.." && pwd); T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
: "${D5_FERRAMENTA:?pasta d5 do ramo claude/d5-conversa-joana}" "${D5_PR19:?pasta usabilidade/d5-conversa-pr19 de ba608ec}"
cp -r "$D5_FERRAMENTA" "$T/d5"; cp "$D5_PR19/componente/estudio-conversa."{js,css} "$T/d5/componente/"   # protótipo com a 1.0.2, como o D5 rodou
cp -r "$RAIZ" "$T/sem"; sed -i 's/ data-conversa-limpa="1"//g' "$T/sem/index.html"
node "$T/d5/ferramentas/gerar-prototipo.mjs" "$T/sem" "$T/p-sem" > /dev/null 2>&1
node "$T/d5/ferramentas/gerar-prototipo.mjs" "$RAIZ" "$T/p-com" > /dev/null 2>&1
(cd "$D5_PR19" && PROTO="$T/p-sem" node --test testes/conversa.test.mjs > "$T/sem.txt" 2>&1)
(cd "$D5_PR19" && PROTO="$T/p-com" node --test testes/conversa.test.mjs > "$T/com.txt" 2>&1)
# casos do D5 que conferem o quadro ou o tempo NA TELA (a conversa limpa os oculta; o estado segue no DOM e no painel do D6)
VISUAIS='C-03|C-04|C-06|C-07|C-10|C-11'
s=$(grep -c '^not ok' "$T/sem.txt"); c=$(grep '^not ok' "$T/com.txt" | grep -vcE "not ok [0-9]+ - ($VISUAIS) ")
echo "D5 sem a camada visual: $(grep -c '^ok' "$T/sem.txt") passaram, $s falharam"
echo "D5 com a conversa limpa: $(grep -c '^ok' "$T/com.txt") passaram, $(grep -c '^not ok' "$T/com.txt") falharam (só quadro/tempo visível: $(grep '^not ok' "$T/com.txt" | grep -oE "($VISUAIS) " | tr -d ' ' | paste -sd,)); fora disso: $c"
[ "$s" = 0 ] && [ "$c" = 0 ]
