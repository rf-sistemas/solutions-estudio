#!/usr/bin/env bash
# Reversão da SOL (D7, Demanda 20). Por padrão SÓ MOSTRA os passos; com --executar faz os commits num ramo novo
# (nunca faz push, merge nem publicação: publicar a reversão é decisão do Renato).
#   bash paineis/reverter.sh v13 [--executar]   → tira a v14 (depois que ela for publicada) e volta à v13
#   bash paineis/reverter.sh v12 [--executar]   → volta à SOL v12 (o service worker da v12 continua igual)
#   bash paineis/reverter.sh v11 [--executar]   → volta à SOL v11 e DESLIGA o service worker nos aparelhos (R-1)
# Variáveis: MERGE_V14 e MERGE_V13 (merges no main; achados pelo título), MERGE_V12 (96b1317), CORRECAO_V12 (aba1ad3).
set -euo pipefail
ALVO="${1:-}"; EXEC="${2:-}"
MERGE_V12="${MERGE_V12:-96b1317}"; CORRECAO_V12="${CORRECAO_V12:-aba1ad3}"
achar() { git log --merges --format=%h -n1 --grep="$1" origin/main 2>/dev/null || true; }
MERGE_V13="${MERGE_V13:-$(achar 'SOL v13')}"; MERGE_V14="${MERGE_V14:-$(achar 'SOL v14')}"
case "$ALVO" in v13|v12|v11) ;; *) echo "uso: $0 v13|v12|v11 [--executar]"; exit 2;; esac
[ -n "$MERGE_V13" ] || { echo "defina MERGE_V13 (merge da SOL v13 no main)"; exit 2; }
passos=("git fetch origin main" "git switch -c reverter-sol-$ALVO-$(date +%Y%m%d%H%M) origin/main")
if [ -n "$MERGE_V14" ]; then passos+=("git revert --no-edit -m 1 $MERGE_V14");
elif [ "$ALVO" = v13 ]; then echo "a SOL v14 não está no main: não há o que reverter (a v13 é a publicada)"; exit 0; fi
[ "$ALVO" = v13 ] || passos+=("git revert --no-edit -m 1 $MERGE_V13")
if [ "$ALVO" = v11 ]; then
  passos+=("git revert --no-edit -m 1 $CORRECAO_V12" "git revert --no-edit -m 1 $MERGE_V12")
  # o revert tira o sw.js; no lugar dele entra o desligador, senão os aparelhos ficam com o SW e os prints (R-02 do D5)
  passos+=("git show $MERGE_V13:paineis/sw-desligar.js > sw.js" "git add sw.js" "git commit -m 'Reversão para a SOL v11: sw.js desligador (apaga o cache de prints e desregistra)'")
fi
for p in "${passos[@]}"; do echo "+ $p"; [ "$EXEC" = --executar ] && bash -c "$p"; done
echo
echo "Depois de publicar (só com autorização do Renato):"
echo "  - conferir no endereço oficial: rf-versao = ${ALVO#v}, e /sw.js = desligador (só na volta para a v11)"
echo "  - antes de reverter, cada pessoa deve Sair do Estúdio no próprio aparelho (a versão nova sabe apagar o que gravou; a antiga não)."
[ "$EXEC" = --executar ] || echo "(nada foi feito: rode com --executar para criar o ramo e os commits)"
