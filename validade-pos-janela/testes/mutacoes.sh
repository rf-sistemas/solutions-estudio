#!/bin/bash
# Mutações: cada uma desfaz uma parte da v30 ou do SQL; a suíte VP (DEPOIS) tem que acusar todas. Ao fim a v30 é gerada de novo, intacta.
AQUI=$(cd "$(dirname "$0")" && pwd); RZ=$(cd "$AQUI/../.." && pwd); I=$RZ/protocolo/joana-integral/v18/mcp-estudio-v30/index.ts; pegas=0; total=0
M=(
 "edge-sem-prazo|I|s/new Date(Date.parse(ab.fim) + PRAZO_APOS_JANELA_MS)/new Date(ab.fim)/"
 "edge-sem-limite-da-delegacao|I|s/if (maxDeleg > 0 \&\& expira/if (false \&\& expira/"
 "sql-sem-recusa|S|s/raise exception 'central: ordem vencida/raise notice 'ordem vencida/"
 "sql-bloqueia-a-central|S|s/if new.por = 'central' or new.fase not in/if new.fase not in/"
 "sql-so-conclusao|S|s/new.fase not in ('recebida', 'sessao_iniciada', 'execucao', 'conclusao', 'impedimento')/new.fase <> 'conclusao'/"
)
for m in "${M[@]}"; do IFS='|' read -r n alvo e <<< "$m"; d=$(mktemp -d); cp "$AQUI"/../sql/*.sql "$d"; node "$AQUI/../implantacao/gerar-v30.mjs" > /dev/null
  if [ "$alvo" = I ]; then cp "$I" "$d/i"; sed -i "$e" "$I"; cmp -s "$I" "$d/i" && { echo "$n: NÃO APLICADA"; exit 2; }; else sed -i "$e" "$d/validade.sql"; cmp -s "$d/validade.sql" "$AQUI/../sql/validade.sql" && { echo "$n: NÃO APLICADA"; exit 2; }; fi
  total=$((total+1)); if S=$d SO_VP=1 SEM_GERAR=1 DENO_NO_UPDATE_CHECK=1 bash "$AQUI/rodar.sh" > "$d/out" 2>&1; then echo "$n: SOBREVIVEU"; else pegas=$((pegas+1)); echo "$n: pega ($(sed -n '/DEPOIS/,$p' "$d/out" | grep -o '^✖ VP-[0-9]*' | sort -u | tr '\n' ' '))"; fi
  pkill -u postgres postgres 2>/dev/null; rm -rf "$d"; done
node "$AQUI/../implantacao/gerar-v30.mjs" > /dev/null; echo "mutações pegas: $pegas/$total"; [ $pegas = $total ]
