#!/bin/bash
# Laboratório do pacote: o da continuação por eventos (PG16 descartável, só socket local) + Deno. DENO=caminho; senão, deno do PATH.
export DENO=${DENO:-$(command -v deno || true)}; [ -x "$DENO" ] || { echo "falta o Deno: DENO=/caminho/deno (npm i deno@2.1.4 serve)"; exit 2; }
export PORTA=${PORTA:-56041}; ED=protocolo/coordenador-edge
source "$(dirname "${BASH_SOURCE[0]}")/../../continuacao-eventos/testes/base.sh"
