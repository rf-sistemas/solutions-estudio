#!/bin/bash
# Monta pacote/ (a Edge Function inteira) a partir do git, nos commits de ORIGENS.txt. Nada é baixado de fora do repositório.
# Uso (de qualquer pasta): montar.sh            refaz pacote/ e MANIFESTO.txt
#                          montar.sh --conferir remonta à parte e compara: diferença em qualquer byte = erro
#                          montar.sh --em PASTA monta só ali (testes)
set -euo pipefail
R=$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --show-toplevel); C=$R/protocolo/coordenador-edge; cd "$R"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; P=$T/pacote; mkdir -p "$P"
grep -q 'D7_COMMIT=6e2cadf D1_COMMIT=040253f D1_MCP_COMMIT=7c96183' acionamento-d4/preparar.sh || { echo "os commits fixados pelo D4 mudaram: revise ORIGENS.txt"; exit 1; }
tem() { git cat-file -e "$1^{commit}" 2>/dev/null || git fetch -q origin "+refs/heads/$2:refs/remotes/origin/$2"; git cat-file -e "$1^{commit}"; }
tem 6e2cadf claude/d7-entrega5; tem 040253f claude/d1-maestro-piloto; tem 7c96183 claude/d1-mcp-v18
while read -r c f; do mkdir -p "$P/$(dirname "$f")"; git show "$c:$f" > "$P/$f"; done < <(grep -vE '^(#|$)' "$C/ORIGENS.txt")
# o núcleo de ordens do D1 com a barreira B-1 aberta para D4–D8: o MESMO patch, do mesmo jeito que o preparar.sh do D4. Só o arquivo que o pacote usa
mkdir -p "$P/custodia"; git show 7c96183:custodia/ordens-core.mjs > "$P/custodia/ordens-core.mjs"
awk '/^diff --git /{ok = ($0 ~ / b\/custodia\/ordens-core\.mjs$/)} ok' acionamento-d4/proposta-d1/barreiras-d4-d8.patch > "$T/p.patch"; [ -s "$T/p.patch" ]; patch -s -p1 -d "$P" < "$T/p.patch"
# Registro e escopo do D7: os JSON viram um módulo, para não depender de ler arquivo na Edge
mkdir "$T/ag"; git archive 6e2cadf registro-agentes/agentes registro-agentes/escopo.json | tar -x -C "$T/ag"
node -e 'const fs=require("fs"),d=process.argv[1]+"/registro-agentes/",l=(f)=>JSON.parse(fs.readFileSync(d+f,"utf8"));console.log("// Gerado por montar.sh: Registro de agentes e escopo do D7, commit 6e2cadf, sem mudança.\nexport const registroReal = "+JSON.stringify(fs.readdirSync(d+"agentes").filter((f)=>f.endsWith(".json")).sort().map((f)=>l("agentes/"+f)),null,1)+";\nexport const escopo = "+JSON.stringify(l("escopo.json"),null,1)+";")' "$T/ag" > "$P/dados.mjs"
cp "$C/fonte/index.ts" "$C/fonte/portas.ts" "$P/"; cp "$C/fonte/pecas.mjs" "$P/acionamento-d4/nucleo/pecas.mjs"
(cd "$P" && find . -type f | sed 's#^\./##' | LC_ALL=C sort | xargs sha256sum) > "$T/MANIFESTO.txt"
case "${1:-}" in
  --conferir) diff -r "$P" "$C/pacote" && diff "$T/MANIFESTO.txt" "$C/MANIFESTO.txt" && echo "pacote igual às origens: $(wc -l < "$T/MANIFESTO.txt") arquivos";;
  --em) mkdir -p "$2"; cp -r "$P/." "$2/";;
  "") rm -rf "$C/pacote"; cp -r "$P" "$C/pacote"; cp "$T/MANIFESTO.txt" "$C/MANIFESTO.txt"; echo "montado: $(wc -l < "$C/MANIFESTO.txt") arquivos";;
  *) echo "opção desconhecida: $1"; exit 2;;
esac
