#!/usr/bin/env bash
# Reversão da SOL (D7, Demanda 20). Por padrão SÓ MOSTRA os passos; com --executar faz os commits num ramo novo
# (nunca faz push, merge nem publicação: publicar a reversão é decisão do Renato).
#   bash paineis/reverter.sh v14 [--executar]   → tira a etapa 7 do D6 (depois de publicada) e volta à v14 (main 96ee6e3)
#   bash paineis/reverter.sh v13 [--executar]   → tira a v14 (depois que ela for publicada) e volta à v13
#   bash paineis/reverter.sh v12 [--executar]   → volta à SOL v12 (o service worker da v12 continua igual)
#   bash paineis/reverter.sh v11 [--executar]   → volta à SOL v11 e DESLIGA o service worker nos aparelhos (R-1)
# Variáveis: MERGE_JOANA (merge da Joana, PR nº 13; achado por "Joana na conversa"; só o alvo v14 o reverte), MERGE_E7 (merge da etapa 7; achado pelo título "etapa 7"), MERGE_E7R (merge das ressalvas da etapa 7, P-04/R-01 do D5; achado por "ressalvas da etapa 7", sem diferenciar maiúsculas),
#   COMPAT_V14=0 (volta à v14 sem a compatibilidade de reversão do D6; padrão 1), MERGE_V14 e MERGE_V13 (merges no main; achados pelo título), MERGE_V12 (96b1317), CORRECAO_V12 (aba1ad3).
set -euo pipefail
ALVO="${1:-}"; EXEC="${2:-}"
MERGE_V12="${MERGE_V12:-96b1317}"; CORRECAO_V12="${CORRECAO_V12:-aba1ad3}"
achar() { git log --merges --format=%h -n1 --grep="$1" origin/main 2>/dev/null || true; }
MERGE_V13="${MERGE_V13:-$(achar 'SOL v13')}"; MERGE_V14="${MERGE_V14:-$(achar 'SOL v14')}"; MERGE_E7R="${MERGE_E7R:-$(git log --merges --first-parent --format=%h -n1 -i --grep='ressalvas da etapa 7' 96ee6e3..origin/main 2>/dev/null || true)}"
# só merges DEPOIS da v14 (o título da v14 diz "sem etapa 7"); o merge das ressalvas também diz "etapa 7" e fica de fora
MERGE_E7="${MERGE_E7:-$(for h in $(git log --merges --first-parent --format=%h --grep='etapa 7' 96ee6e3..origin/main 2>/dev/null); do git log -1 --format=%B "$h" | grep -qi 'ressalvas da etapa 7' || { echo "$h"; break; }; done)}"
MERGE_JOANA="${MERGE_JOANA:-$(git log --merges --first-parent --format=%h -n1 -i --grep='Joana na conversa' 96ee6e3..origin/main 2>/dev/null || true)}"   # SOL v16: merge da Joana (PR nº 13); só a volta à v14 o tira
case "$ALVO" in v14|v13|v12|v11) ;; *) echo "uso: $0 v14|v13|v12|v11 [--executar]"; exit 2;; esac
# parecer D5 (V14-4): sem o título esperado o script não pode concluir que "não há o que reverter" — se a versão no main for mais nova, pede o merge
VER_MAIN=$(git show origin/main:index.html 2>/dev/null | sed -n 's/.*rf-versao" content="\([0-9]*\)".*/\1/p' | head -1)
if [ "$ALVO" = v14 ]; then
  [ -n "$MERGE_E7" ] || { echo "defina MERGE_E7 (merge da etapa 7 no main; o título não tem \"etapa 7\")"; exit 2; }
  passos=("git fetch origin main" "git switch -c reverter-sol-v14-$(date +%Y%m%d%H%M) origin/main")
  # R-01 (D5 43d4556): o arquivo de compatibilidade vem do main ANTES dos reverts (o revert das ressalvas o tira da árvore)
  COMPAT_JS=aprovacao-visual/ressalvas-e7/reversao-v14.js; COMPAT_TMP=""
  if [ "${COMPAT_V14:-1}" = 1 ] && git cat-file -e "origin/main:$COMPAT_JS" 2>/dev/null; then COMPAT_TMP=$(mktemp); git show "origin/main:$COMPAT_JS" > "$COMPAT_TMP"; fi
  [ -n "$MERGE_E7R" ] && passos+=("git revert --no-edit -m 1 $MERGE_E7R")   # primeiro as ressalvas (mexem em linhas da etapa 7)
  [ -n "$MERGE_JOANA" ] && passos+=("git revert --no-edit -m 1 $MERGE_JOANA")   # SOL v16 (D7): a Joana (PR nº 13) foi montada sobre a etapa 7; sai antes dela (a v14 não tinha a Joana)
  passos+=("git revert --no-edit -m 1 $MERGE_E7")
  if [ -n "$COMPAT_TMP" ]; then
    # 1 arquivo + 2 linhas na v14: recupera as imagens grandes/áudios guardados pela etapa 7 e apaga as sobras dela (Sair da v14 não apaga)
    passos+=("mkdir -p aprovacao-visual/ressalvas-e7 && cp $COMPAT_TMP $COMPAT_JS"
      "sed -i '\\#<script src=\"aprovacao-visual/anexos/integridade-anexos.js\"></script>#a <script src=\"$COMPAT_JS\"></script>   <!-- R-01 do D5: só na reversão da etapa 7 (imagens grandes e sobras da etapa 7 no aparelho) -->' index.html"
      "sed -i '\\#^<script src=\"aprovacao-core.js\"></script>#i <script src=\"../ressalvas-e7/reversao-v14.js\"></script>   <!-- R-01 do D5: só na reversão da etapa 7 -->' aprovacao-visual/prototipo/index.html"
      "test \$(grep -c ressalvas-e7/reversao-v14.js index.html aprovacao-visual/prototipo/index.html | grep -c ':1\$') = 2"
      "git add $COMPAT_JS index.html aprovacao-visual/prototipo/index.html"
      "git commit -m 'Reversão para a SOL v14: compatibilidade de reversão da etapa 7 (R-01 do D5)'")
  else echo "(sem a compatibilidade de reversão: COMPAT_V14=0 ou $COMPAT_JS fora do main; imagens grandes da etapa 7 ficam quebradas na v14 e o Sair da v14 não apaga o armazém)"; fi
  for p in "${passos[@]}"; do echo "+ $p"; [ "$EXEC" = --executar ] && bash -c "$p"; done
  [ -n "$COMPAT_TMP" ] && rm -f "$COMPAT_TMP"
  echo; echo "Depois de publicar: conferir rf-versao = 14."
  if [ -n "$COMPAT_TMP" ]; then echo "Com a compatibilidade, as imagens/áudios da etapa 7 abrem na v14 e as sobras (sol-d6-armazem, sol_aprovacao_v1:*) saem na abertura seguinte ao Sair. Pedir que cada pessoa Saia antes continua recomendado."
  else echo "Antes, cada pessoa deve Sair (a versão com a etapa 7 apaga o armazém de imagens/áudios; a v14 não)."; fi
  [ "$EXEC" = --executar ] || echo "(nada foi feito: rode com --executar para criar o ramo e o commit)"; exit 0
fi
[ -n "$MERGE_E7" ] && echo "atenção: a etapa 7 está no main ($MERGE_E7); reverta primeiro com: $0 v14"
[ -n "$MERGE_V13" ] || { echo "defina MERGE_V13 (merge da SOL v13 no main)"; exit 2; }
passos=("git fetch origin main" "git switch -c reverter-sol-$ALVO-$(date +%Y%m%d%H%M) origin/main")
if [ -n "$MERGE_V14" ]; then passos+=("git revert --no-edit -m 1 $MERGE_V14");
elif [ "$ALVO" = v13 ] && [ "${VER_MAIN:-0}" -le 13 ]; then echo "a SOL v14 não está no main: não há o que reverter (a v13 é a publicada)"; exit 0
elif [ "$ALVO" = v13 ]; then echo "o main está na v${VER_MAIN} mas o merge da v14 não foi achado pelo título: defina MERGE_V14"; exit 2; fi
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
