#!/bin/bash
# Prova da A8 em PostgreSQL DESCARTÁVEL (só socket local, apagado no fim). Não acessa o HML.
# Uso: bash rodar.sh            → a A8 deste commit nas situações de casos.sql e as contraprovas
#      A8=outro.sql bash rodar.sh → só as situações, com outra versão da consulta
AQUI=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); B=${PGBIN:-/usr/lib/postgresql/16/bin}; D=$(mktemp -d); chmod 755 "$D"
como() { if [ "$(id -u)" = 0 ]; then chown -R postgres "$D"; su postgres -s /bin/bash -c "$1"; else bash -c "$1"; fi; }
trap 'como "$B/pg_ctl -D $D/pg -m immediate stop" >/dev/null 2>&1; rm -rf "$D"' EXIT
como "$B/initdb -D $D/pg -A trust -U postgres -E UTF8 --locale=C.UTF-8" >/dev/null && como "$B/pg_ctl -D $D/pg -w -o \"-k $D -c listen_addresses=''\" -l $D/log start" >/dev/null || { cat "$D/log"; exit 2; }
P="$B/psql -h $D -U postgres -At -q -v ON_ERROR_STOP=1"; $P -f "$AQUI/casos.sql" >/dev/null || exit 2
bloco() { awk '/^-- A8\. /{f=1} /^-- A9\. /{f=0} f' "$1" | grep -v '^ *--' | sed 's/;[[:space:]]*$//'; }   # a A8 é lida do arquivo entregue, sem cópia
julgar() { { echo "select e.ordem_id || '|' || (t.veredito is not distinct from e.veredito) || '|' || e.veredito || '|' || coalesce(t.veredito, '-') || '|' || e.porque from esperado e left join ("; cat "$1"; echo ") t using (ordem_id) order by e.ordem_id"; } > "$D/q.sql"; $P -f "$D/q.sql"; }
if [ -n "$A8" ]; then grep -v '^ *--' "$A8" | sed 's/;[[:space:]]*$//' > "$D/a8.sql"; else bloco "$AQUI/../conferencias.sql" > "$D/a8.sql"; fi
R=$(julgar "$D/a8.sql") || exit 2; echo "$R" | awk -F'|' '{print ($2=="true"?"ok    ":"ERRO  ") $1 "  " $4 "  (" $5 ")" ($2=="true"?"":"  esperado: " $3)}'
T=$(echo "$R" | wc -l); F=$(echo "$R" | grep -vc '|true|'); echo "SITUAÇÕES: $((T-F))/$T"; [ -n "$A8" ] && exit $((F>0))
echo; echo "CONTRAPROVAS (defeito posto de volta na A8; precisa aparecer erro na situação indicada)"; N=0; K=0
defeito() { K=$((K+1)); python3 - "$D/a8.sql" "$D/m.sql" "$2" "$3" <<'PY' || { echo "ERRO  $1: trecho não encontrado"; return; }
import sys
a, b, de, para = sys.argv[1:]; s = open(a).read()
if s.count(de) < 1: sys.exit(1)
open(b, "w").write(s.replace(de, para))
PY
  local e; e=$(julgar "$D/m.sql" | grep -v '|true|' | cut -d'|' -f1 | tr '\n' ' '); if [[ " $e" == *" $4 "* ]]; then N=$((N+1)); echo "ok    $1: errou em $e"; else echo "ERRO  $1: não foi percebido (errou em: ${e:-nada})"; fi; }
defeito "retomada libera sessão (C-1)" "sessoes > 1 then" "sessoes > 1 + retomadas then" N3
defeito "execução do GitHub conta como sessão (C-2)" "and a.sessao !~* '/actions/runs/' and" "and" H1
defeito "número da execução conta como sessão" "and btrim(a.sessao) !~ '^(gha-)?[0-9]+\$' then" "then" H5
defeito "fase sem sessão passa como ok" "when fases_sem_sessao > 0 then" "when false then" H4
defeito "impedimento sozinho abre ciclo novo" "count(*) filter (where reabre) over (partition by ordem order by id)" "count(*) filter (where fase = 'impedimento') over (partition by ordem order by id rows between unbounded preceding and 1 preceding)" N6
defeito "reabertura não abre ciclo novo" "count(distinct sid) filter (where do_agente) as sessoes" "(select count(distinct z.sid) from g z where z.ordem = g.ordem and z.do_agente) as sessoes" N4
defeito "só o início conta como sessão" "count(distinct sid) filter (where do_agente)" "count(distinct sid) filter (where fase = 'sessao_iniciada')" N7
defeito "session_ e cse_ viram duas sessões" "'^(session|cse)_'" "'^nada_'" N9
defeito "pedido que falhou conta como aceito" "c.status_http between 200 and 299" "c.status_http > 0" A3
defeito "retomada não libera acionamento" "1 + retomadas + reaberturas" "1 + reaberturas" N2
defeito "sessão sem acionamento passa como ok" "when aceitos = 0 and fases > 0 then 'conferir: sessão sem acionamento registrado'" "" A6
echo "CONTRAPROVAS: $N/$K"; [ "$F" = 0 ] && [ "$N" = "$K" ]
