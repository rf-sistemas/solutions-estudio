#!/bin/bash
# D7 · a tela de assinatura permanente (97f9eaa) contra a pts-hml que o D1 montou com as rotas janelas-joana (06eb917, solutions-tests, privado) e o banco do D4 (4c13164).
# Nada é copiado para este repositório: a função e a tela são lidas do git na hora. Uso (raiz): DENO=... D7_TESTS=... bash adaptadores-d4-d8/testes/sobre.sh tela.sh [filtro]
# FUNCAO=completa-jj (padrão, a que o D3 recomenda) ou rota-jj. FOTOS=<pasta> guarda as telas do tablet.
source "$(dirname "$0")/base.sh"; set +e; export D7_CONTINUO=1
SF=${D7_FUNCAO:-06eb917b7f0fef9abefe84b533dd7e9db3b26551} PF=homologacao/od016/janelas-joana-v2.14-d3-20261225 V=${FUNCAO:-completa-jj}; ST=${D7_TELA:-97f9eaa6ff45d9728655a66399a664902ff40384}
mkdir -p "$TMP/jj" "$TMP/site"; git -C "$D7_TESTS" archive $SF $PF | tar -x -C "$TMP/jj"; (cd "$TMP/jj/$PF/funcao" && sha256sum -c --quiet ../SHA256SUMS) || { echo "a função montada pelo D1 não confere com o SHA256SUMS dela"; exit 1; }
git archive $ST assinatura-delegacao marca janelas-delegadas-d4/cliente | tar -x -C "$TMP/site"
# o cliente publicado com a tela é o do D4 em uso. Ele pode mudar em rotaDelegacao (o 4c13164 mudou), mas o que é assinado tem de ser igual ao que a tela 97f9eaa conhece
node adaptadores-d4-d8/testes/texto-assinado.mjs "$TMP/site/janelas-delegadas-d4/cliente/delegacao.mjs" "$D7_JD/janelas-delegadas-d4/cliente/delegacao.mjs" || { echo "o texto assinado da tela não é o do D4 em uso"; exit 1; }
cp "$D7_JD/janelas-delegadas-d4/cliente/delegacao.mjs" "$TMP/site/janelas-delegadas-d4/cliente/delegacao.mjs"
# versão distinta: a função com a F-1 não pode responder a mesma versão da que o D3 auditou (06eb917, -jj1). D7_VERSAO=<sufixo> confere a montagem nova
if [ -n "${D7_VERSAO:-}" ]; then grep -qE "VERSAO = \"[^\"]*-$D7_VERSAO\"" "$TMP/jj/$PF/funcao/$V/supabase/functions/pts-hml/index.ts" || { echo "a função não se identifica com o sufixo -$D7_VERSAO"; exit 1; }; fi
export D7_EDGE=$TMP/jj/$PF/funcao/$V D7_EDGE_SEM=$TMP/jj/$PF/funcao/${V%-jj} D7_SITE=$TMP/site
echo "tela ${ST:0:7}, função $V de ${SF:0:7}, janelas ${SJ:0:7}"
# as peças de D4 a D8 deste pacote também entram na função montada pelo D1, sem erro de tipo novo
cp -r "$D7_EDGE" "$TMP/soma"; E=supabase/functions/pts-hml; erros() { (cd "$1/$E" && NO_COLOR=1 "$DENO" check index.ts 2>&1 | grep -cE 'TS[0-9]+ \[ERROR\]'); }
if python3 $D7/propostas/aplicar.py "$TMP/soma" edge janela >/dev/null 2>"$TMP/soma.txt" && diff -rq "$D7_EDGE/$E/d3" "$TMP/soma/$E/d3" >/dev/null; then echo "✔ TL-00 o pacote D4 a D8 entra na função montada pelo D1 e o canal direto do D3 fica idêntico; erros de tipo antes e depois: $(erros "$D7_EDGE") e $(erros "$TMP/soma")"; else echo "✖ TL-00 $(cat "$TMP/soma.txt")"; fi
node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec ${1:+--test-name-pattern="$1"} $D7/testes/tela.test.mjs | sed 's/ ([0-9.]*ms)//' | grep -vE '^(ℹ|$)' | head -${LINHAS:-150}; exit ${PIPESTATUS[0]}
