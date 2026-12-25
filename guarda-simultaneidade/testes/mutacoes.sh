#!/bin/bash
# Mutações nas duas guardas; a suíte GS (cenário molde) tem que acusar todas. bash mutacoes.sh   Cada mutação tem banco e porta próprios; LOTE=3 por vez.
# Fora da lista: a consulta do A-2 em e1_d3_fila.sql é protegida por hash (a instalação PARA se o texto mudar); a contraprova dela é o banco _2g
# (A-2 original de 76db4fc) em GS-22, GS-27 e GS-29. Tirar a trava da PN-05b sobrevive porque é equivalente — acionamento_guarda (JANELA/2) dispara antes, na mesma transação, e já pega a mesma chave.
AQUI=$(cd "$(dirname "$0")" && pwd); S=$AQUI/../sql; R=$(mktemp -d); trap 'rm -rf "$R"' EXIT
M=(
 "05b-sem-pendente|pn05b|s/o.estado = 'pendente' and coalesce/false and coalesce/"
 "05b-sem-prefixo|pn05b|s/raise exception 'central: acionamento/raise exception 'acionamento/"
 "05b-sem-intervalo-892f546|pn05b|s/(o.reacionar or l.ordem is not null)/o.reacionar/"
 "05b-prazo-de-atualizada_em|pn05b|s/(o.reacionar or l.ordem is not null)/(o.reacionar or (o.reacionamentos >= 1 and o.atualizada_em > now() - interval '10 minutes'))/"
 "05b-reserva-sem-fim|pn05b|s/on l.ordem = o.id and l.em > now() - interval '10 minutes'/on l.ordem = o.id/"
 "e1-retomadas-se-seguram|pn05b|s/ and (not p_em_retomada or o.id < p_ordem)//"
 "e1-prioridade-invertida|pn05b|s/o.id < p_ordem/o.id > p_ordem/"
 "e1-05b-sem-manter-marca|pn05b|s/then new.reacionar := true; end if;/then null; end if;/"
 "e1-duplicidade|pn05b|s/raise exception 'central: acionamento de % recusado: esta ordem já foi/raise notice '% x/"
 "e1-d3-sem-manter-marca|e1_d3_fila|s/then new.reacionar := true; end if;/then null; end if;/"
 "e1-d3-gatilho-de-todos|e1_d3_fila|s/ and new.para = 'desenvolvedor-3') execute/) execute/"
 "05b-impedida-reserva|pn05b|s/ and new.estado = 'pendente') execute/) execute/"
 "10-chave-e-a-execucao|pn10|s/and p_sessao !~\* '\/actions\/runs\/'//"
 "10-numero-e-sessao|pn10|s/ and btrim(p_sessao) !~ '^(gha-)?\[0-9\]+\$'//"
 "10-session-e-cse-diferentes|pn10|s/'^(session.cse)_'/'^nada_'/"
 "10-sem-sessao-do-detalhe|pn10|s/\[Ss\]ess\[ãa\]o/NUNCA/"
 "10-sem-trava|pn10|s/perform pg_advisory_xact_lock(hashtext('central-sessao:' || new.ordem));//"
 "10-recebida-repetida-livre|pn10|s/raise exception 'central: a ordem já foi recebida/raise notice 'x/"
 "10-fase-sem-sessao-livre|pn10|s/raise exception 'central: fase % sem a sessão real/raise notice 'x %/"
 "10-outra-sessao-livre|pn10|s/raise exception 'central: fase de outra sessão/raise notice 'x/"
 "10-reabertura-ignorada|pn10|s/and exists (select 1 from ordem_atividade i where i.ordem = new.ordem and i.fase = 'impedimento' and i.id < r.id)/and false/"
 "10-bloqueia-central|pn10|s/if new.por = 'central' or new.fase not in/if new.fase not in/"
)
uma() { local i=$1 n f e d="$R/$1"; IFS='|' read -r n f e <<< "${M[$i]}"; mkdir "$d"; chmod 755 "$R" "$d"; cp "$S"/*.sql "$d"; sed -i "$e" "$d/$f.sql"
  cmp -s "$d/$f.sql" "$S/$f.sql" && { echo "$n: MUTAÇÃO NÃO APLICADA" > "$d/r"; return; }
  PORTA=$((55900 + i)) G=$d SO_GUARDA=1 CENARIOS=molde bash "$AQUI/rodar.sh" > "$d/out" 2>&1; local rc=$?
  # rc 1 com casos vermelhos = pega; qualquer outra falha (banco que não subiu, SQL que não aplicou) não conta
  if [ $rc = 0 ]; then echo "$n: SOBREVIVEU"; elif [ $rc = 1 ] && grep -q '^✖ GS-' "$d/out" && grep -q '^✔ GS-' "$d/out"; then echo "$n: pega ($(grep -o '^✖ GS-[0-9]*' "$d/out" | sort -u | tr '\n' ' '))"; else echo "$n: BANCADA FALHOU (rc $rc)"; tail -5 "$d/out"; fi > "$d/r"; }
i=${DE:-0}; ate=${ATE:-${#M[@]}}; total=$((ate - i))
while [ $i -lt $ate ]; do for ((k = 0; k < ${LOTE:-3} && i < ate; k++, i++)); do uma $i & done; wait; done
for ((j = ${DE:-0}; j < ate; j++)); do cat "$R/$j/r"; done | tee "$R/tudo"; pegas=$(grep -c ': pega' "$R/tudo"); echo "mutações pegas: $pegas/$total"; [ "$pegas" = "$total" ]
