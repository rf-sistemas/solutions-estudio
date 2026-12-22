#!/bin/bash
# D8 · sobe a Central do D4 (padrão @f977c0e, estados de publicação; D4C=825bd24 para a entrega anterior) em LABORATÓRIO (Postgres 16 descartável, só socket local) e roda um comando com ela.
# Usa o próprio preparo do D4 (decisao-segura-d4/testes/base.sh), num worktree destacado do commit dele: nada do D4 é alterado.
# Uso (da raiz do repositório): bash estudio-integrado/sol20-botao-01/bin/central-d4.sh <comando...>
set -euo pipefail
RAIZ=$(cd "$(dirname "$0")/../../.." && pwd); D4C=${D4C:-f977c0e}; WT=${D4_RAIZ:-/tmp/d8-d4-$D4C}
git -C "$RAIZ" cat-file -e "$D4C^{commit}" 2>/dev/null || git -C "$RAIZ" fetch -q origin claude/d4-decisao-segura claude/d4-estados-publicacao
[ -d "$WT" ] || git -C "$RAIZ" worktree add -q --detach "$WT" "$D4C"
[ "$(git -C "$WT" rev-parse --short=7 HEAD)" = "${D4C:0:7}" ] || { echo "worktree $WT fora do commit $D4C"; exit 1; }
cd "$WT"; export PORTA=${PORTA:-55691} TMPPG=${TMPPG:-$(mktemp -d /tmp/d8-d4pg-XXXX)}
source decisao-segura-d4/testes/base.sh >/dev/null
export D4_RAIZ=$WT D4_COMMIT=$D4C
cd "$RAIZ"; set +e; "$@"; rc=$?; exit $rc
