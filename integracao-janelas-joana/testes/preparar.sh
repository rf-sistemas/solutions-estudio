#!/bin/bash
# D1 · integração (TSK-20261217-G1EB1T): monta numa pasta temporária a bancada do D4 (janelas-delegadas-d4/, 4c13164 + F-1) SEM alterar a pasta dele, com:
#   NATIVA_V=r9-1 → Joana nativa v1.8.3-r9.1 (919bde4, não alterada) com o encaixe nativa/nativa-r9-1.patch
#   JJ_FUNCAO / JJ_FUNCAO_ANTES (opcional) → a pts-hml real da Central com e sem as propostas do D4, montadas no solutions-tests (privado)
# Saída: imprime a pasta montada ($JJD). Uso: JJD=$(bash preparar.sh)
set -euo pipefail
AQ=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); INT=$(cd "$AQ/.." && pwd); RG=$(git -C "$AQ" rev-parse --show-toplevel); D4=$RG/janelas-delegadas-d4
JJD=$(mktemp -d)/janelas-delegadas-d4; mkdir -p "$JJD"; cp -r "$D4"/. "$JJD/"; cp "$INT/nativa/nativa-r9-1.patch" "$JJD/nativa/"
cmp -s "$INT/nativa/janelas.mjs" "$D4/nativa/janelas.mjs" || { echo "PARAR: janelas.mjs da integração difere do D4" >&2; exit 2; }
# 1) a nativa r9.1 entre as versões aceitas pela bancada do D4
B=$JJD/testes/base.sh; grep -q 'r5) REV=ee03e69;;' "$B" || { echo "PARAR: base.sh do D4 mudou" >&2; exit 3; }
sed -i "s#RG=\$(git -C \"\$JD\" rev-parse --show-toplevel)#RG=$RG#" "$B"   # a cópia não é repositório: os commits vêm do clone de verdade
sed -i 's/r5) REV=ee03e69;;/r5) REV=ee03e69;; r9-1) REV=919bde4;;/; s/echo "NATIVA_V: r4 ou r5"/echo "NATIVA_V: r4, r5 ou r9-1"/' "$B"
# 1b) os testes do D4 que valem "a partir da r5" (pergunta antes de encaminhar, suspensão) valem também na r9.1
N=$JJD/testes/nativa.test.mjs; grep -q 'R5 = process.env.NATIVA_V === "r5"' "$N" || { echo "PARAR: nativa.test.mjs do D4 mudou" >&2; exit 3; }
sed -i 's/R5 = process.env.NATIVA_V === "r5"/R5 = ["r5", "r9-1"].includes(process.env.NATIVA_V)/' "$N"
# 1c) NA-13 e NA-14 do D4 têm versão própria desde a r7 (JR-13 e JR-14); aqui as do D4 ficam de fora
for k in 13 14; do grep -q "NA-$k r5:.*{ skip: !R5 }" "$N" || { echo "PARAR: NA-$k do D4 mudou" >&2; exit 3; }; sed -i "/NA-$k r5:/s/{ skip: !R5 }/{ skip: !R5 || process.env.NATIVA_V === \"r9-1\" }/" "$N"; done
cp "$AQ/janelas-r9-1.test.mjs" "$AQ/rota-real.test.mjs" "$AQ/rota-real.ts" "$JJD/testes/"
# 2) com JJ_FUNCAO, o painel do D4 é conferido na pts-hml REAL (a 8c5430d pública não tem a v2.14-d3)
if [ -n "${JJ_FUNCAO:-}" ]; then echo 'rm -rf "$X/v214" "$PAINEL" "$PAINEL_ANTES"; cp -r "$JJ_FUNCAO" "$X/v214"; cp -r "$JJ_FUNCAO" "$PAINEL"; cp -r "$JJ_FUNCAO_ANTES" "$PAINEL_ANTES"; for d in "$PAINEL" "$PAINEL_ANTES"; do mkdir -p "$d/supabase/testes/janela2"; git -C "$RG" show 8712f73:supabase/testes/janela2/janela2.test.mjs > "$d/supabase/testes/janela2/janela2.test.mjs"; done; chmod -R a+rX "$X"' >> "$B"; fi
echo 'cp "$PK/painel/prontidao.mjs" "$X/v214/supabase/functions/pts-hml/"; export V214="$X/v214"' >> "$B"
# 3) contraprova da F-1: a mesma função com a proposta do painel como estava no 4c13164
echo 'if [ -z "${JJ_FUNCAO:-}" ]; then mkdir -p "$X/v214-antes"; git -C "$RG" archive 8c5430d custodia/ordens-core.mjs atividade.html supabase/functions/pts-hml | tar -x -C "$X/v214-antes"; git -C "$RG" show 4c13164:janelas-delegadas-d4/painel/capacidade-painel.patch > "$X/f1-antes.patch"; (cd "$X/v214-antes" && patch -s -p1 < "$X/f1-antes.patch" && patch -s -p1 < "$PK/painel/prontidao-edge.patch" && cp "$PK/painel/prontidao.mjs" supabase/functions/pts-hml/); export V214_ANTES="$X/v214-antes"; fi; chmod -R a+rX "$X"' >> "$B"
echo "$JJD"
