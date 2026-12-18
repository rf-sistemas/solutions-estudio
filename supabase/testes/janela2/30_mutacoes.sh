#!/bin/bash
# Contraprova (TSK-20261217-G1EB1T): cada mutação desliga UMA regra da migração; os cenários têm de acusar (pelo menos 1 FALHA).
# Uso: PSQL=... BASE=<banco sem a migração> R=<raiz> ./30_mutacoes.sh
set -euo pipefail; : "${PSQL:?}" "${BASE:?}" "${R:?}"; T="$R/supabase/testes/janela2"; M="$R/supabase/pts_hml_janela2_g1eb1t.sql"; falhou=0
mut() {   # $1 nome  $2 trecho original  $3 trecho mutado
  local f; f=$(mktemp); python3 - "$M" "$2" "$3" "$f" <<'P'
import sys; src, a, b, out = sys.argv[1:]; t = open(src).read(); assert t.count(a) >= 1, "trecho não encontrado: " + a; open(out, "w").write(t.replace(a, b))
P
  $PSQL -q -c "drop database if exists mut" -c "create database mut template $BASE" 2>/dev/null
  if ! $PSQL -d mut -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>&1; then echo "$1 → mutação não aplica (erro de SQL)"; falhou=1; rm -f "$f"; return; fi
  local saida pegos; saida=$($PSQL -d mut -q -f "$T/10_testes.sql" 2>&1 || true)
  pegos=$(echo "$saida" | grep FALHA | sed -E 's/^ *[0-9]+ \| FALHA \| ([^ ]+).*/\1/' | tr '\n' ' ' || true)
  echo "$saida" | grep -q 'TOTAL ' || pegos="$pegos(suíte abortou: $(echo "$saida" | grep -m1 ERROR | cut -c1-90))"
  if [ -n "$pegos" ]; then echo "$1 → pega por: $pegos"; else echo "$1 → NÃO PEGA"; falhou=1; fi; rm -f "$f"
}
mut "MX1 bloqueio ignorado"                 "when (pl->>'bloqueado')::boolean then 'bloqueado'" "when false then 'bloqueado'"
mut "MX2 sem conferência de escopo"         "if j.escopo is not null and not (j.escopo ? coalesce(tarefa, '')) then" "if false then"
mut "MX3 teto contado só na última hora"    "select count(*) into u24 from pts_hml.acionamentos_central x where x.agente = p_agente and x.em > now() - interval '24 hours'" "select count(*) into u24 from pts_hml.acionamentos_central x where x.agente = p_agente and x.em > now() - interval '1 hour'"
mut "MX4 abrir volta a reativar ordens"     "if j.versao = 'JANELA/1' then
        update pts_hml.ordens set reacionar = true" "if true then
        update pts_hml.ordens set reacionar = true"
mut "MX5 teto24 assinado não conferido"     "if v = 'JANELA/2' and coalesce((p->'teto24'->>a)::int, -1) <> (pl->>'teto_24h')::int then" "if false then"
mut "MX6 janela de até 48 h"                "if v = 'JANELA/2' and horas > 24 + 5.0/60 then" "if v = 'JANELA/2' and horas > 48 then"
mut "MX7 orçamento ignorado"                "sorc := case when custo = 0 then s24 else greatest(floor((orc - gasto) / custo)::int, 0) end;" "sorc := s24;"
mut "MX8 gatilho só confere a janela"       "if not coalesce((s->>'pode')::boolean, false) then" "if s->>'motivo' = 'sem_janela' then"
mut "MX9 política inválida aceita (teto 100)" "(pl->>'teto_24h')::numeric not between 1 and 24" "(pl->>'teto_24h')::numeric not between 1 and 1000"
mut "MX10 JANELA/2 muda o limite_dia de novo" "limite_dia = case when j.versao = 'JANELA/1' then (j.agentes->>a)::int else limite_dia end" "limite_dia = (j.agentes->>a)::int"
# delta do parecer D3
mut "MX11 G-2 DELETE liberado"               "if tg_op = 'DELETE' then raise exception 'central: acionamento não se apaga" "if false then raise exception 'central: acionamento não se apaga"
mut "MX12 G-2 devolver saldo a qualquer hora" "and not (old.resultado = 'pendente' or old.concluido_em = now()) then" "and false then"
mut "MX13 G-5 recusa comprovada consome"      "return not coalesce(pts_hml._recusa_comprovada(a.status_http), false);" "return true;"
mut "MX13b G-5 estorno consome"              "if (to_jsonb(a)->>'estorno') is not null then return false; end if;" "if false then return false; end if;"
mut "MX14 G-6 sem conferir limite_dia"        "if q > r.limite_dia then" "if false then"
mut "MX15 G-7 reapresentação sem 409"         "if exists (select 1 from pts_hml.janelas where ordem_id = p->'ord'->>'ordem_id') then" "if false then"
mut "MX16 G-9 política sem alerta"            "|| clock_timestamp(), 'politica_alterada'," "|| clock_timestamp(), 'outro_tipo',"
mut "MX17 G-2 mover a hora liberado"          "if new.ordem is distinct from old.ordem or new.agente is distinct from old.agente or new.em is distinct from old.em then" "if false then"
mut "MX18 3c fixture sem exigir a sessão"     "select coalesce(current_setting('pts_hml.fixture_local', true), '') = 'on'" "select true or coalesce(current_setting('pts_hml.fixture_local', true), '') = 'on'"
mut "MX19 3c fixture sem exigir superusuário"  "and coalesce((select rolsuper from pg_roles where rolname = session_user), false) \$\$;" "\$\$;"
mut "MX20 3c teto 24 h livre fora do teste"   "if pts_hml._fixture_local() then s24 :=" "if true then s24 :="
[ $falhou = 0 ] && echo "MUTACOES OK (todas pegas)" || { echo "MUTACOES: alguma não foi pega"; exit 1; }
