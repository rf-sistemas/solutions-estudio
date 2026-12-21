#!/usr/bin/env bash
# Ensaio na SOL v16 (candidata do D7: origin/claude/d7-sol-v16). Mesmo roteiro da v15, com sol-v16-acompanhamento.patch.
# Uso (na raiz do repositório, no ramo do D6):  bash aprovacao-visual/acompanhamento/integracao/ensaiar-sol-v16-acompanhamento.sh [BASE]
SOL=v16 exec bash "$(dirname "$0")/ensaiar-sol-v15-acompanhamento.sh" "$@"
