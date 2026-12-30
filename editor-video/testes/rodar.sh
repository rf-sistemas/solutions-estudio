#!/bin/bash
# Roda tudo: arquivo único em dia, núcleo e tela. Precisa de node 22+ e Playwright com Chromium (PLAYWRIGHT=<caminho> se não estiver no lugar padrão).
cd "$(dirname "$0")/.." || exit 1
export PLAYWRIGHT="${PLAYWRIGHT:-$(npm root -g)/playwright}"
node gerar-arquivo-unico.mjs --conferir && node --test --test-reporter=spec testes/nucleo.test.mjs testes/tela.test.mjs
