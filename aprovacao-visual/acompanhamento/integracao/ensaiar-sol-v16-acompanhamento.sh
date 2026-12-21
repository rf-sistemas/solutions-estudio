#!/usr/bin/env bash
# Ensaio na SOL v16 (desde 21/12 é o main: b56fc83, com a A-1 do D7). Mesmo roteiro da v15, com sol-v16-acompanhamento.patch.
# Uso (na raiz do repositório, no ramo do D6):  bash aprovacao-visual/acompanhamento/integracao/ensaiar-sol-v16-acompanhamento.sh [BASE]
SOL=v16 exec bash "$(dirname "$0")/ensaiar-sol-v15-acompanhamento.sh" "$@"
