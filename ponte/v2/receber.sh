#!/bin/bash
# PIL-04 · primeira ação da sessão da rotina: prontidão + recepção em uma ida e volta, sem pausas entre os passos.
# uso (na raiz do checkout do main): bash ponte/v2/receber.sh <identidade> [código do aviso]
# saídas: 0 ordem recebida e conferida · 1 não apto/falha antes de pedir · 2 sem resposta (NÃO repita: use o fluxo antigo só para consultar) · 3 nada a executar
set -u
AG=${1:?identidade}; COD=${2:-}; W=${PONTE_DIR:-../ponte}; ESPERA=${PONTE_ESPERA_S:-180}
node ponte/v2/agente.mjs conferir . "$AG" || { echo "NÃO APTO"; exit 1; }
git fetch -q origin ponte-agentes || exit 1
[ -e "$W/.git" ] || git worktree add -q -B ponte-agentes "$W" origin/ponte-agentes || exit 1
f=$(node ponte/v2/agente.mjs receber "$W" "$AG" $COD) || exit 1
id=$(basename "$f" .json); git -C "$W" add "ponte/pedidos/$id.json"
git -C "$W" commit -qm "ponte: pedido $id ($AG)${PONTE_RODAPE:+

$PONTE_RODAPE}" || exit 1
ok=; for t in 1 2 3 4; do git -C "$W" push -q origin HEAD:ponte-agentes && { ok=1; break; }; sleep $t; git -C "$W" pull -q --rebase origin ponte-agentes; done
[ -n "$ok" ] || { echo "push recusado: nada foi pedido"; exit 1; }
echo "pedido $id enviado $(date -u +%FT%TZ)"
fim=$((SECONDS + ESPERA))
while [ $SECONDS -lt $fim ]; do
  sleep "${PONTE_PASSO_S:-2}"; git -C "$W" fetch -q origin ponte-agentes || continue
  git -C "$W" cat-file -e "FETCH_HEAD:ponte/respostas/$id.json" 2>/dev/null || continue
  git -C "$W" merge -q --ff-only FETCH_HEAD || git -C "$W" pull -q --rebase origin ponte-agentes
  echo "resposta $(date -u +%FT%TZ)"; exec node ponte/v2/agente.mjs abrir-recepcao "$W/ponte/respostas/$id.json" "$AG"
done
echo "SEM RESPOSTA em ${ESPERA}s para $id: a ordem pode ter sido marcada como recebida"; exit 2
