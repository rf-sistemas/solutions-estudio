#!/usr/bin/env bash
# Reversão da SOL v13 (D7, Demanda 20). Por padrão SÓ MOSTRA os passos; com --executar faz os commits num ramo novo
# (nunca faz push, merge nem publicação: publicar a reversão é decisão do Renato).
#   bash paineis/reverter.sh v12 [--executar]   → volta à SOL v12 (o service worker da v12 continua igual)
#   bash paineis/reverter.sh v11 [--executar]   → volta à SOL v11 e DESLIGA o service worker nos aparelhos (R-1)
# Variáveis: MERGE_V13 (merge da v13 no main), MERGE_V12 (96b1317) e CORRECAO_V12 (aba1ad3).
set -euo pipefail
ALVO="${1:-}"; EXEC="${2:-}"
MERGE_V12="${MERGE_V12:-96b1317}"; CORRECAO_V12="${CORRECAO_V12:-aba1ad3}"; MERGE_V13="${MERGE_V13:-}"
[ "$ALVO" = v12 ] || [ "$ALVO" = v11 ] || { echo "uso: $0 v12|v11 [--executar]"; exit 2; }
[ -n "$MERGE_V13" ] || MERGE_V13="$(git log --merges --format=%h -n1 --grep='SOL v13' origin/main 2>/dev/null || true)"
[ -n "$MERGE_V13" ] || { echo "defina MERGE_V13 (merge da SOL v13 no main)"; exit 2; }
passos=("git fetch origin main" "git switch -c reverter-sol-$ALVO-$(date +%Y%m%d%H%M) origin/main" "git revert --no-edit -m 1 $MERGE_V13")
if [ "$ALVO" = v11 ]; then
  passos+=("git revert --no-edit -m 1 $CORRECAO_V12" "git revert --no-edit -m 1 $MERGE_V12")
  # o revert tira o sw.js; no lugar dele entra o desligador, senão os aparelhos ficam com o SW e os prints (R-02 do D5)
  passos+=("git show $MERGE_V13:paineis/sw-desligar.js > sw.js" "git add sw.js" "git commit -m 'Reversão para a SOL v11: sw.js desligador (apaga o cache de prints e desregistra)'")
fi
for p in "${passos[@]}"; do echo "+ $p"; [ "$EXEC" = --executar ] && bash -c "$p"; done
echo
echo "Depois de publicar (só com autorização do Renato):"
echo "  - conferir no endereço oficial: rf-versao = ${ALVO#v}, e /sw.js = desligador (só na volta para a v11)"
echo "  - dados que a v13 deixou nos aparelhos (sol_modo_v1:*, sol_rascunho_v1:*) ficam sem uso; Sair na v12 não os apaga."
[ "$EXEC" = --executar ] || echo "(nada foi feito: rode com --executar para criar o ramo e os commits)"
