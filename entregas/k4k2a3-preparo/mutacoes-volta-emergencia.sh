#!/bin/bash
# Contraprova da C1: cada mutação desliga UMA regra de volta-emergencia-escopo-sol.sql; testar-volta-emergencia.sh tem de acusar.
# Uso (raiz do repositório): bash entregas/k4k2a3-preparo/mutacoes-volta-emergencia.sh
set -uo pipefail
R=$(cd "$(dirname "$0")/../.." && pwd); K="$R/entregas/k4k2a3-preparo"; F="$K/volta-emergencia-escopo-sol.sql"; cp "$F" "$F.orig"; trap 'mv "$F.orig" "$F"' EXIT; ruim=0
mut() { python3 - "$F.orig" "$F" "$2" "$3" <<'P'
import sys; s,o,a,b=sys.argv[1:]; t=open(s).read(); assert t.count(a)==1, a; open(o,"w").write(t.replace(a,b))
P
  local out; out=$(PORTA=55524 bash "$K/testar-volta-emergencia.sh" 2>&1); local f; f=$(echo "$out" | grep -o '^FALHA [^ ]*' | cut -d' ' -f2 | tr '\n' ' ')
  if [ -n "$f" ]; then echo "$1 → pega por: $f"; else echo "$1 → NÃO PEGA"; ruim=1; fi; }
mut "MV1 sem conferir agentes"        "if r.agentes <> array[r.id] then raise" "if false then raise"
mut "MV2 sem conferir projetos"       "if r.projetos not in (array['teste'], array['teste', 'sol']) then" "if false then"
mut "MV3 devolve TODOS os emissores"  "where id in ('dev1-claude', 'revisor-auto') and projetos <> array['teste'];" "where projetos <> array['teste'];"
mut "MV4 alerta duplicado"            "select 'piloto_sol_orfa:' || t.id, 'piloto_sol_orfa'," "select 'piloto_sol_orfa:' || t.id || ':' || clock_timestamp(), 'piloto_sol_orfa',"
mut "MV5 não lista órfãs"             "raise notice 'volta de emergência: % tarefa(s) sol ficam órfãs" "raise debug 'volta de emergência: % tarefa(s) sol ficam órfãs"
mut "MV6 também cancela as tarefas"   "  update pts_hml.emissores set projetos" "  update pts_hml.tarefas set estado = 'cancelada' where projeto = 'sol';
  update pts_hml.emissores set projetos"
[ $ruim = 0 ] && echo "MUTACOES C1 OK (6/6 pegas)" || { echo "MUTACOES C1: alguma não foi pega"; exit 1; }
