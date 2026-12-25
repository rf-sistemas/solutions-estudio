#!/bin/bash
# Mutações nas duas guardas; a suíte GS (cenário molde, para caber no tempo) tem que acusar todas. bash mutacoes.sh
AQUI=$(cd "$(dirname "$0")" && pwd); S=$AQUI/../sql; pegas=0; total=0
M=(
 "05b-sem-pendente|pn05b|s/ or (o.estado = 'pendente' and o.reacionar and coalesce(o.expira_em > now(), true))//"
 "05b-sem-prefixo|pn05b|s/raise exception 'central: acionamento/raise exception 'acionamento/"
 "10-chave-e-a-execucao|pn10|s/and p_sessao !~\* '\^https?:\/\/\[^\[:space:\]\]\*\/actions\/runs\/'//"
 "10-sem-sessao-do-detalhe|pn10|s/\[Ss\]ess\[ãa\]o/NUNCA/"
 "10-sem-trava|pn10|s/perform pg_advisory_xact_lock(hashtext('central-sessao:' || new.ordem));//"
 "10-recebida-repetida-livre|pn10|s/raise exception 'central: a ordem já foi recebida/raise notice 'x/"
 "10-fase-sem-sessao-livre|pn10|s/raise exception 'central: fase % sem a sessão real/raise notice 'x %/"
 "10-outra-sessao-livre|pn10|s/raise exception 'central: fase de outra sessão/raise notice 'x/"
 "10-reabertura-ignorada|pn10|s/and exists (select 1 from ordem_atividade i where i.ordem = new.ordem and i.fase = 'impedimento' and i.id < r.id)/and false/"
 "10-bloqueia-central|pn10|s/if new.por = 'central' or new.fase not in/if new.fase not in/"
)
for m in "${M[@]}"; do IFS='|' read -r n f e <<< "$m"; d=$(mktemp -d); cp "$S"/*.sql "$d"; sed -i "$e" "$d/$f.sql"
  cmp -s "$d/$f.sql" "$S/$f.sql" && { echo "$n: MUTAÇÃO NÃO APLICADA"; exit 2; }
  total=$((total+1)); if G=$d SO_GUARDA=1 CENARIOS=molde bash "$AQUI/rodar.sh" > "$d/out" 2>&1; then echo "$n: SOBREVIVEU"; else pegas=$((pegas+1)); echo "$n: pega ($(grep -o '^✖ GS-[0-9]*' "$d/out" | sort -u | tr '\n' ' '))"; fi
  pkill -u postgres postgres 2>/dev/null; rm -rf "$d"; done
echo "mutações pegas: $pegas/$total"; [ $pegas = $total ]
