#!/bin/bash
# Mutações da guarda (2 mutações equivalentes ficam de fora e estão explicadas no LEIA-ME: a trava consultiva e o 'o.id <> new.ordem'): cada uma desliga uma parte; a suíte da guarda (GS-01..08) tem que acusar todas. bash mutacoes.sh
AQUI=$(cd "$(dirname "$0")" && pwd); S=$AQUI/../sql; pegas=0; total=0
M=(
 "g1-sem-pendente|s/or (o.estado = 'pendente' and o.reacionar and coalesce(o.expira_em > now(), true))//"
 "g1-sem-prefixo|s/raise exception 'central: acionamento/raise exception 'acionamento/"
 "g2-sem-recebida-unica|s/raise exception 'central: a ordem já foi recebida/raise notice 'a ordem já foi recebida/"
 "g2-sem-sessao-unica|s/raise exception 'central: a ordem já tem sessão iniciada/raise notice 'x/"
 "g2-sem-estavel|s/raise exception 'central: fase de outra sessão/raise notice 'x/"
 "g2-reabertura-ignorada|s/and exists (select 1 from ordem_atividade i where i.ordem = new.ordem and i.fase = 'impedimento' and i.id < r.id)/and false/"
)
for m in "${M[@]}"; do n=${m%%|*}; e=${m#*|}; d=$(mktemp -d); cp "$S"/*.sql "$d"; sed -i "$e" "$d/guarda.sql"
  if cmp -s "$d/guarda.sql" "$S/guarda.sql"; then echo "$n: MUTAÇÃO NÃO APLICADA"; exit 2; fi
  total=$((total+1)); if G=$d SO_GUARDA=1 bash "$AQUI/rodar.sh" > "$d/out" 2>&1; then echo "$n: SOBREVIVEU"; else pegas=$((pegas+1)); echo "$n: pega ($(grep -o '^✖ GS-[0-9]*' "$d/out" | sort -u | tr '\n' ' '))"; fi
  pkill -u postgres postgres 2>/dev/null; rm -rf "$d"; done
echo "mutações pegas: $pegas/$total"; [ $pegas = $total ]
