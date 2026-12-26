#!/bin/bash
# Defeitos plantados (mutacoes.py), 6 por vez, cada um no seu banco. BASE=r91|r92
export PORTA=${PORTA:-55943}; source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; export QUI BASE; python3 -I "$QUI/mutacoes.py" "$@"
