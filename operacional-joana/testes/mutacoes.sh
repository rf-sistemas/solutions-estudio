#!/bin/bash
# Contraprova: cada regra retirada de propósito tem de derrubar o teste dela. M00 = controle. Uso: bash operacional-joana/testes/mutacoes.sh
set -uo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); RAIZ=$(cd "$AQUI/../.." && pwd); S=$(mktemp -d); trap 'rm -rf "$S"' EXIT; export AQUI RAIZ S
um() { IFS='#' read -r n arq ex te <<< "$1"; d=$S/$n; mkdir -p "$d"; cp -r "$RAIZ/." "$d/" 2>/dev/null
  [ -z "$ex" ] || { sed -i -E "$ex" "$d/$arq"; ! cmp -s "$d/$arq" "$RAIZ/$arq" || { echo "✖ $n: o defeito não entrou"; return; }; }
  out=$S/$n.txt; PORTA=$((56000 + 10#${n#M})) bash "$d/operacional-joana/testes/rodar.sh" > "$out" 2>&1; grep -qE '^(✔|✖) (OP|MC)' "$out" || { echo "✖ $n: nenhum teste rodou"; return; }
  falhou=$(grep -E '^✖ (OP|MC)-[0-9]+' "$out" | sed -E 's/^✖ ((OP|MC)-[0-9]+).*/\1/' | sort -u | tr '\n' ' ')
  if [ "$n" = M00 ]; then [ -z "$falhou" ] && echo "✔ M00 controle passa" || echo "✖ M00 controle falhou: $falhou"
  else echo "$falhou" | grep -qE "$te" && echo "✔ $n pego por $falhou" || echo "✖ $n ESCAPOU (esperado $te; falharam: $falhou)"; fi; }
Q=operacional-joana/sql/joana_operacional.sql; M=operacional-joana/mcp
lista=("M00#$Q##-"
 "M01#$Q#s/^revoke all on function public\.joana_operacional\(jsonb\) from public, anon, authenticated;//#OP-05"
 "M03#$Q#s/^        when g\.curso is not null then .*$//#OP-01|OP-03"
 "M04#$Q#s/ and not g\.conclusao_ok$//#OP-01"
 "M05#$Q#s/desde := greatest\(desde, now\(\) - interval '48 hours'\);//#OP-07"
 "M06#$Q#s/^        when not coalesce\(\(g\.sal->>'pode'\)::boolean, false\) then .*$//#OP-01|OP-03"
 "M07#$Q#s/language plpgsql stable security definer/language plpgsql volatile security definer/#OP-05"
 "M08#$M/limite.ts#s/nomes\.every\(\(n\) => n === LEITURA_CONSOLIDADA\)/nomes.some((n) => n === LEITURA_CONSOLIDADA)/#MC-01"
 "M09#$M/limite.ts#s/q\.neq\(\"ferramenta\", LEITURA_CONSOLIDADA\)/q/#MC-02")
export -f um; printf '%s\0' "${lista[@]}" | xargs -0 -P "${PARALELO:-3}" -I{} bash -c 'um "$1"' _ {} | sort -k2 | tee "$S/m"
echo "pegos $(grep -cE '^✔ M(0[1-9]|1)' "$S/m") de $((${#lista[@]} - 1))"; ! grep -q '^✖' "$S/m"
