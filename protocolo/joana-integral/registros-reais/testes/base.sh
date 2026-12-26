#!/bin/bash
# LABORATÓRIO (PG16 descartável, só socket local; nada alcança o real). Bancada do retorno nativo (f47eb85, com a Central, o PTS, o canal do D3 e a nativa reais), lida do git por SHA.
#   BASE=r91|r92 = banco e função da nativa · FUNC=r93 = função r9.3 (fe8644e) sobre esse banco · ANTES=1 = a mesma bancada com a função SEM os registros reais (para ver os testes falharem)
# Deixa: rn (ciclo automático, sem a porta), rr (com o painel real v1.6 e a porta), $FUNCAO e $FUNCAO_RN (função encaixada), $PSQL, $X, $BASEV, $RNT (testes do retorno)
RRT=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); export RR=$(cd "$RRT/.." && pwd); RAIZ=$(git -C "$RRT" rev-parse --show-toplevel); RET=f47eb85dc691c174434641e59630c63e202024a2; R93=fe8644e5
SHA93=$(git -C "$RAIZ" rev-parse -q --verify "$R93^{commit}" || { git -C "$RAIZ" fetch -q origin claude/d6-joana-nativa-r9-3 && git -C "$RAIZ" rev-parse "$R93^{commit}"; })
for s in $RET; do git -C "$RAIZ" cat-file -e $s 2>/dev/null || git -C "$RAIZ" fetch -q origin $s; done
RX=$(mktemp -d); chmod 755 "$RX"; git -C "$RAIZ" archive $RET protocolo/joana-integral/retorno-nativo | tar -x -C "$RX"; export RNT=$RX/protocolo/joana-integral/retorno-nativo/testes; unset RN_DIR
sed -i "s|REPO_GIT=\$(git -C \"\$QUI\" rev-parse --show-toplevel)|REPO_GIT=$RAIZ|" "$RNT/base.sh"
source "$RNT/base.sh"; trap 'parar_pg; rm -rf "$T" "$X" "$RC" "$BX" "$RX"' EXIT
git -C "$RAIZ" show $SHA93:protocolo/joana-integral/v16/joana_integral_v1_6_painel.sql > "$X/painel.sql"; cp "$RR"/sql/*.sql "$X/"; chmod a+r "$X"/*.sql
$PSQL -q -c "create database rr template rn"; ap2 rr "$X/painel.sql"; ap2 rr "$X/registros_reais.sql"; [ "${VETOS:-1}" = 1 ] && ap2 rr "$X/retorno_vetos.sql"   # V-1 e V-2 (banco); VETOS=0: o retorno nativo como em f47eb85
F0=$BASEV/funcao; if [ "${FUNC:-}" = r93 ]; then git -C "$RAIZ" archive $SHA93 protocolo/joana-integral/v183/funcao | tar -x -C "$RX"; F0=$RX/protocolo/joana-integral/v183/funcao; fi
node "$RNT/../funcao/encaixar.mjs" "$F0" "$BX/f-ret" > /dev/null || exit 1; node "$RR/funcao/encaixar.mjs" "$BX/f-ret" "$BX/f-rr" > /dev/null || exit 1
[ -n "${ANTES:-}" ] && D=f-ret || D=f-rr; export FUNCAO=file://$BX/$D/ FUNCAO_RN=$BX/$D/ MOLDE_RN=rr
