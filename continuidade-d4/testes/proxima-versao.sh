#!/bin/bash
# A PRÓXIMA versão da nativa do D1: bash proxima-versao.sh <pasta da função> [arquivo.sql da versão, aplicado antes das travas]. Roda as conversas, a privacidade e o reinício com ela. Tudo OK = pode ser publicada com a continuidade
export NATIVA=${1:?pasta da função}; [ "$NATIVA" = anterior ] || NATIVA=$(cd "$NATIVA" && pwd); [ -n "${2:-}" ] && export SQLN=$(realpath "$2"); Q=$(cd "$(dirname "$0")" && pwd); P=${PORTA:-56201}
PORTA=$P bash "$Q/rodar.sh" && PORTA=$((P+1)) bash "$Q/reinicio.sh" | grep -v '^#\|^TAP\|^1\.\.' && echo "PRÓXIMA VERSÃO: OK"
