#!/bin/bash
# Uso (raiz do repositório): bash coordenacao-d4/testes/mutacoes.sh   Só laboratório.
export PORTA=${PORTA:-55742}; source "$(dirname "$0")/base.sh"; node coordenacao-d4/testes/mutacoes.mjs
