#!/bin/bash
# Concorrência REAL com duas sessões do banco (PG16 local), cada uma segurando a transação 2 s:
#  A1-2  duas varreduras da fila sobre a MESMA pendência vencida → exatamente 1 'disparando' e 1 acionamento (skip locked + cadeado do canal)
#  A3-1  duas escritas MAESTRO com o MESMO seq (chaves diferentes) → uma 201, outra 409; o seq avança 1
#  A3-4  a MESMA chave de idempotência nas duas sessões → uma 201, outra 200 repetido; 1 linha
#  A-01  dois resultados do MESMO disparo ao mesmo tempo (504 ambíguo × 503 recusa) → só um vale, o outro 409; estorno só se o 503 venceu
# Uso: PSQL="psql -h … -p … -U postgres -d <banco com base + v5.12 + v5.13>" ./40_concorrencia.sh
set -euo pipefail
: "${PSQL:?defina PSQL}"
T=$(cd "$(dirname "$0")" && pwd); W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
q() { $PSQL -X -q -At -v ON_ERROR_STOP=1 -c "$1"; }
prep() { (cd "$T" && { echo '\ir 01_ajudantes.sql'; cat; } | $PSQL -X -q -At -v ON_ERROR_STOP=1 -o /dev/null -f - 2>&1 | grep -v '^psql.*NOTICE' || true); }
falhou=0

# ---------- A1-2
prep <<'SQL'
select pg_temp.abrir(6);
select pg_temp.aciona_conclui('ORD-20261216-C0AAAAAA');
select pg_temp.barrar('ORD-20261216-C0BBBBBB');
select pg_temp.passar(11);
SQL
s1() { $PSQL -X -q -At -v ON_ERROR_STOP=1 <<'SQL'
begin;
select jsonb_array_length(public.pts_central('fila_varrer', '{}')->'disparar');
select pg_sleep(2);
commit;
SQL
}
s1 > "$W/a" & s1 > "$W/b" & wait
a=$(head -1 "$W/a"); b=$(head -1 "$W/b")
d=$(q "select count(*) from pts_hml.fila_intervalo where ordem = 'ORD-20261216-C0BBBBBB' and estado = 'disparando'")
n=$(q "select count(*) from pts_hml.acionamentos_central a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id = 'ORD-20261216-C0BBBBBB'")
echo "A1-2: sessão A disparou=$a · sessão B disparou=$b · linhas disparando=$d · acionamentos de B=$n"
if [ $((a + b)) = 1 ] && [ "$d" = 1 ] && [ "$n" = 1 ]; then echo "ok - A1-2 concorrência: 2 sessões, disparo único"; else echo "FALHOU - A1-2"; falhou=1; fi

# ---------- A3-1 / A3-4
prep <<'SQL'
select pg_temp.emitir('ORD-20261216-C0CCCCCC');
SQL
L=$(q "select pts_hml.maestro_estado('ORD-20261216-C0CCCCCC', 'TSK-20261213-DEV102')")
s2() { $PSQL -X -q -At -v ON_ERROR_STOP=1 -v l="$L" -v k="$1" -v t="$2" <<'SQL'
begin;
select (pts_hml.registrar_maestro('dev1-claude', 'TSK-20261213-DEV102', ((:'l')::jsonb->>'proximo_seq')::int, 'dev1-claude', 'ORD-20261216-C0CCCCCC', 'pendente',
  (:'l')::jsonb->>'estado_sha256', :'k', jsonb_build_object('tipo','nota','texto',:'t')))->>'status';
select pg_sleep(2);
commit;
SQL
}
s0=$(q "select seq from pts_hml.tarefas where id = 'TSK-20261213-DEV102'")
s2 conc-chave-aaaa "[D1] corrida A" > "$W/c" & s2 conc-chave-bbbb "[D1] corrida B" > "$W/d" & wait
c=$(head -1 "$W/c"); e=$(head -1 "$W/d"); s1v=$(q "select seq from pts_hml.tarefas where id = 'TSK-20261213-DEV102'")
m=$(q "select count(*) from pts_hml.eventos_maestro where chave_idempotencia in ('conc-chave-aaaa','conc-chave-bbbb')")
echo "A3-1: sessão A=$c · sessão B=$e · seq $s0→$s1v · registros=$m"
if [ "$(echo -e "$c\n$e" | sort | tr '\n' ' ')" = "201 409 " ] && [ "$s1v" = $((s0 + 1)) ] && [ "$m" = 1 ]; then echo "ok - A3-1 concorrência: mesmo seq → 201/409, seq +1"; else echo "FALHOU - A3-1"; falhou=1; fi

L=$(q "select pts_hml.maestro_estado('ORD-20261216-C0CCCCCC', 'TSK-20261213-DEV102')")
s2 conc-chave-mesma "[D1] mesma chave" > "$W/f" & s2 conc-chave-mesma "[D1] mesma chave" > "$W/g" & wait
f=$(head -1 "$W/f"); g=$(head -1 "$W/g")
m=$(q "select count(*) from pts_hml.eventos_maestro where chave_idempotencia = 'conc-chave-mesma'")
p=$(q "select count(*) from pts_hml.eventos where tarefa = 'TSK-20261213-DEV102' and dados->>'texto' = '[D1] mesma chave'")
echo "A3-4: sessão A=$f · sessão B=$g · registros=$m · eventos PTS=$p"
if [ "$(echo -e "$f\n$g" | sort | tr '\n' ' ')" = "200 201 " ] && [ "$m" = 1 ] && [ "$p" = 1 ]; then echo "ok - A3-4 concorrência: mesma chave → 201/200 repetido, 1 linha"; else echo "FALHOU - A3-4"; falhou=1; fi
c=$(q "select pts_hml.maestro_conferir('TSK-20261213-DEV102')->>'integra'")
[ "$c" = true ] && echo "ok - cadeia MAESTRO íntegra depois das corridas" || { echo "FALHOU - cadeia"; falhou=1; }

# ---------- A-01: corrida de resultados do disparo de C0BBBBBB (que ficou 'disparando' no A1-2)
AC=$(q "select acionamento from pts_hml.fila_intervalo where ordem = 'ORD-20261216-C0BBBBBB'")
s3() { $PSQL -X -q -At -v ON_ERROR_STOP=1 -v ac="$AC" -v st="$1" <<'SQL'
begin;
select coalesce(r->>'fila', r->>'status') from (select public.pts_central('fila_resultado', jsonb_build_object('codigo','ORD-20261216-C0BBBBBB','acionamento', (:'ac')::bigint,
  'status_http', (:'st')::int, 'resposta', 'corrida')) r) x;
select pg_sleep(2);
commit;
SQL
}
s3 504 > "$W/h" & s3 503 > "$W/i" & wait
h=$(head -1 "$W/h"); i=$(head -1 "$W/i")
fe=$(q "select estado from pts_hml.fila_intervalo where ordem = 'ORD-20261216-C0BBBBBB'")
es=$(q "select coalesce(estorno, '-') || '|' || coalesce(status_http::text, '-') from pts_hml.acionamentos_central where id = $AC")
echo "A-01: 504 → $h · 503 → $i · fila=$fe · acionamento (estorno|status)=$es"
if { [ "$h" = sem_retorno ] && [ "$i" = 409 ] && [ "$fe" = sem_retorno ] && [ "$es" = "-|504" ]; } || \
   { [ "$i" = falha_envio ] && [ "$h" = 409 ] && [ "$fe" = falha_envio ] && [[ "$es" == "recusa HTTP 503"*"|503" ]]; }; then
  echo "ok - A-01 concorrência: dois resultados do mesmo disparo → só um vale (o outro 409), estorno coerente"; else echo "FALHOU - A-01 concorrência"; falhou=1; fi
exit $falhou
