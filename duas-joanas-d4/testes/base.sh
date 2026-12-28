#!/bin/bash
# LABORATÓRIO (PG16 descartável). A bancada de continuidade-d4 (Central, PTS, canal, memória, continuidade e isolamento reais) + o vínculo. Deixa: vj_off (instalado, desligado) e vj (ligado).
# FUNCAO = a v21 com a continuidade, encaixada com o vínculo; V30=1 usa a função publicada no HML em 28/12 (evidencias/funcao-v30)
DJ=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd); source "$DJ/../continuidade-d4/testes/base.sh"; export DJ; mkdir "$X/vinc"; cp "$DJ"/sql/*.sql "$DJ/testes/parar-hml.sql" "$X/vinc/"; [ -n "${SQLV:-}" ] && cp "$SQLV" "$X/vinc/vinculo.sql"; chmod -R a+rX "$X/vinc"
$PSQL -d cj -q -v ON_ERROR_STOP=1 < "$DJ/testes/missao-hml.sql" || exit 1
$PSQL -q -c "create database vj_off template cj"; $PSQL -1 -d vj_off -q -v ON_ERROR_STOP=1 -f "$X/vinc/vinculo.sql" > /dev/null || { echo "FALHA: vinculo.sql"; exit 1; }
$PSQL -q -c "create database vj template vj_off"; $PSQL -d vj -q -f "$X/vinc/ligar.sql"
F=$BX/f-cont; [ -n "${V30:-}" ] && F=$DJ/evidencias/funcao-v30; node "$DJ/funcao/encaixar.mjs" "$F" "$BX/f-vinc" > /dev/null || exit 1; [ -n "${MODV:-}" ] && cp "$MODV" "$BX/f-vinc/vinculo.mjs"
export FUNCAO=file://$BX/f-vinc/ MOLDE_CJ=vj
