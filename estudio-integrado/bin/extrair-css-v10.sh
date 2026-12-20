#!/usr/bin/env bash
# Extrai, sem mudar um byte, o bloco <style> da SOL v10 (ec0bc55) para estudio-integrado/sol-v10.css.
# A identidade visual da versão integrada é ESTA folha; integrado.css só acrescenta o que é novo, com as mesmas variáveis.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
git show ec0bc55:index.html | awk '/<style>/{f=1;next}/<\/style>/{exit}f' > estudio-integrado/sol-v10.css
sha256sum estudio-integrado/sol-v10.css
