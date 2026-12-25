#!/bin/bash
# Uso (raiz do repositório): bash acionamento-d4/testes/rodar.sh [filtro]   Nunca aponta para o banco real.
source "$(dirname "$0")/base.sh"
node --test --test-reporter=spec --test-concurrency=1 ${1:+--test-name-pattern="$1"} acionamento-d4/testes/acionamento.test.mjs
