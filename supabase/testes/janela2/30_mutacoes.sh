#!/bin/bash
# Contraprova (TSK-20261217-G1EB1T): cada mutação desliga UMA regra da migração; os cenários têm de acusar (pelo menos 1 FALHA).
# Uso: PSQL=... BASE=<banco sem a migração> R=<raiz> ./30_mutacoes.sh
set -euo pipefail; : "${PSQL:?}" "${BASE:?}" "${R:?}"; T="$R/supabase/testes/janela2"; M="$R/supabase/pts_hml_janela2_g1eb1t.sql"; falhou=0
mut() {   # $1 nome  $2 trecho original  $3 trecho mutado
  local f; f=$(mktemp); python3 - "$M" "$2" "$3" "$f" <<'P'
import sys; src, a, b, out = sys.argv[1:]; t = open(src).read(); assert t.count(a) >= 1, "trecho não encontrado: " + a; open(out, "w").write(t.replace(a, b))
P
  $PSQL -q -c "drop database if exists mut" -c "create database mut template $BASE" 2>/dev/null
  $PSQL -d mut -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>&1
  local pegos; pegos=$($PSQL -d mut -q -f "$T/10_testes.sql" 2>&1 | grep FALHA | sed -E 's/^ *[0-9]+ \| FALHA \| ([^ ]+).*/\1/' | tr '\n' ' ')
  if [ -n "$pegos" ]; then echo "$1 → pega por: $pegos"; else echo "$1 → NÃO PEGA"; falhou=1; fi; rm -f "$f"
}
mut "MX1 bloqueio ignorado"                 "when (pl->>'bloqueado')::boolean then 'bloqueado'" "when false then 'bloqueado'"
mut "MX2 sem conferência de escopo"         "if j.escopo is not null and not (j.escopo ? coalesce(tarefa, '')) then" "if false then"
mut "MX3 teto contado só na última hora"    "where agente = p_agente and em > now() - interval '24 hours';" "where agente = p_agente and em > now() - interval '1 hour';"
mut "MX4 abrir volta a reativar ordens"     "update pts_hml.canais set ativo = true where agente = a;" "update pts_hml.canais set ativo = true where agente = a; update pts_hml.ordens set reacionar = true where para = a and estado = 'pendente';"
mut "MX5 teto24 assinado não conferido"     "if v = 'JANELA/2' and coalesce((p->'teto24'->>a)::int, -1) <> (pl->>'teto_24h')::int then" "if false then"
mut "MX6 janela de até 48 h"                "if v = 'JANELA/2' and horas > 24 + 5.0/60 then" "if v = 'JANELA/2' and horas > 48 then"
mut "MX7 orçamento ignorado"                "sorc := case when custo = 0 then s24 else greatest(floor((orc - gasto) / custo)::int, 0) end;" "sorc := s24;"
mut "MX8 gatilho só confere a janela"       "if not coalesce((s->>'pode')::boolean, false) then" "if s->>'motivo' = 'sem_janela' then"
mut "MX9 política inválida aceita (teto 100)" "(pl->>'teto_24h')::numeric not between 1 and 24" "(pl->>'teto_24h')::numeric not between 1 and 1000"
mut "MX10 abrir muda o limite_dia de novo"  "update pts_hml.canais set ativo = true where agente = a;" "update pts_hml.canais set ativo = true, limite_dia = (j.agentes->>a)::int where agente = a;"
[ $falhou = 0 ] && echo "MUTACOES OK (todas pegas)" || { echo "MUTACOES: alguma não foi pega"; exit 1; }
