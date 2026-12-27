#!/bin/bash
# C-8 revisor: testes num Postgres 16 DESCARTÁVEL (só socket local, sem rede, dados fictícios). Nunca aponta para banco real.
# Mesma base do fechamento/testes/rodar.sh: contrato 0011b75 + eventos v0.2 + despertar v0.3 + corpos do HML + nativa + C-8 focal de 8f54d986.
# Uso, na raiz do repositório: bash protocolo/c8-conciliacao/revisor/testes/rodar.sh [--sem-mutacoes]
set -euo pipefail
CONTRATO=0011b750426117e8fdf6094fd6c98f7a53f64ac9; V02=3ff0307; V03=e085645aade95c904f573e3e745fecafbda7ba8b
T=$(cd "$(dirname "$0")" && pwd); D=$(dirname "$T"); C8=$(dirname "$D"); F="$C8/fechamento"; R=$(git -C "$T" rev-parse --show-toplevel); PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}; S="$D/sql/c8_revisor.sql"; VOLTA="$D/sql/c8_revisor_volta.sql"
for c in $CONTRATO $V03; do git -C "$R" cat-file -e "$c^{commit}" 2>/dev/null || git -C "$R" fetch -q origin "$c"; done
git -C "$R" cat-file -e "$V02^{commit}" 2>/dev/null || git -C "$R" fetch -q origin claude/d1-eventos-estudio
TMP=$(mktemp -d); chmod 755 "$TMP"; mkdir "$TMP/c" "$TMP/pg"; git -C "$R" archive "$CONTRATO" supabase | tar -x -C "$TMP/c"
if [ "$(id -u)" = 0 ]; then chown postgres "$TMP/pg"; pg() { su postgres -c "$1"; }; U=postgres; else pg() { bash -c "$1"; }; U=$(id -un); fi
trap 'pg "$PGBIN/pg_ctl -D $TMP/pg/d stop -m immediate" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
pg "$PGBIN/initdb -D $TMP/pg/d -A trust -U $U >/dev/null && $PGBIN/pg_ctl -D $TMP/pg/d -o '-k $TMP/pg -c listen_addresses= -c fsync=off' -l $TMP/pg/log -w start >/dev/null"
export PGOPTIONS='-c client_min_messages=warning'; P="psql -X -q -v ON_ERROR_STOP=1 -h $TMP/pg -U $U"; C="$TMP/c/supabase"; g() { git -C "$R" show "$1:$2"; }
$P -d postgres -c 'create database lab0'; $P -d lab0 -f "$C/testes/janela2/apoio/00_stubs_supabase.sql" >/dev/null
for f in $(grep -E '^pts_hml' "$C/ORDEM.txt") pts_hml_janela2_g1eb1t.sql; do sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "$C/$f" | $P -d lab0 >/dev/null 2>"$TMP/err" || { echo "erro no contrato: $f"; head -3 "$TMP/err"; exit 1; }; done
$P -d lab0 -f "$C/testes/janela2/apoio/05_fixtures.sql" >/dev/null
for x in prova_eventos_p0 prova_eventos_v02; do g $V02 supabase/prova/$x.sql | $P -d lab0 >/dev/null; done; g $V03 protocolo/despertar-joana/sql/despertar_joana_v03.sql | $P -d lab0 >/dev/null
{ cat "$C8/testes/10_laboratorio.sql"; bash "$F/testes/nativa.sh"; cat "$F/testes/10_casos.sql" "$T/10_casos.sql"; } >"$TMP/casos.sql"; $P -d lab0 -f "$TMP/casos.sql" >/dev/null
falhas=0; ok() { if [ "$1" = "$2" ]; then echo "OK    $3"; else echo "FALHA $3  [$1] [$2]"; falhas=1; fi; }
novo() { $P -d postgres -c "create database $1 template $2"; }
estado() { "$PGBIN/pg_dump" -h "$TMP/pg" -U "$U" "$1" | grep -vE '^\\(un)?restrict|^SELECT pg_catalog.setval' | sha256sum | cut -c1-64; }
tenta() { if $P -d "$1" "${@:3}" -f "$2" >/dev/null 2>"$TMP/e"; then echo aplicou; else grep -oE 'já instalado|autorização focal gravada|não é o conferido|não é este delta|acionar o revisor de [A-Z0-9, -]+|em uso por' "$TMP/e" | head -1; fi; }
q() { $P -d "$1" -Atc "$2"; }
C8SQL="$C8/sql/c8_conciliacao.sql"; FOCAL="$F/sql/c8_fechamento.sql"
novo f0 lab0; $P -d f0 -f "$C8SQL" -f "$FOCAL"                                                         # motor do contrato, com comentários
novo h0 lab0; python3 -I "$C8/testes/variante_hml.py" "$C" sql | $P -d h0; $P -d h0 -f "$C8SQL" -f "$FOCAL"   # motor como está no HML
novo t h0; $P -d t -f "$S"
echo "== base do HML simulada, com a nativa e o C-8 focal de 8f54d986, em PostgreSQL $(q lab0 'show server_version')"
echo "== o defeito, antes e depois"
novo d0 h0; novo d1 t
ok "$($P -d d0 -f "$T/40_defeito.sql" | paste -sd' ')" "desligado=201 ligado=422 nativo=2/2/2/1 reviso=0/0/0/0" "B01  antes: com o revisor ligado, 422; ligado depois, o vigia reabre 2 vezes, o motor aciona revisor e auditor 2 vezes cada e sai aviso de agente parado"
ok "$($P -d d1 -f "$T/40_defeito.sql" | paste -sd' ')" "desligado=201 ligado=201 nativo=0/0/0/0 reviso=0/0/0/0" "B02  depois: as duas gravam, sem acionamento, reabertura ou aviso"
echo "== instalação inerte e volta"
ok "$({ (cd "$C8" && sha256sum -c SHA256SUMS 2>/dev/null); (cd "$F" && sha256sum -c SHA256SUMS 2>/dev/null); } | grep -vc ': OK' || true)/$(python3 -I "$D/sql/montar.py" --conferir && echo igual)" "0/igual" "I01  as fontes do C-8 estão intactas, e os três SQL são a montagem exata"
fun() { q "$1" "select p.oid::regprocedure || ' ' || md5(to_jsonb(p)::text) from pg_proc p where pronamespace not in (select oid from pg_namespace where nspname like 'pg_%' or nspname = 'information_schema') order by 1"; }
ok "$(diff <(fun h0) <(fun t) | grep '^>' | cut -d' ' -f2 | sort | paste -sd' ')/$(diff <(q h0 'table pts_hml.config') <(q t 'table pts_hml.config') | wc -l)" "pts_hml.c8_conciliar(text,boolean,boolean) pts_hml.c8_dispensa(text) pts_hml.motor_ciclo() pts_hml.vigia_sem_resposta()/0" "I02  mudam só c8_conciliar, motor_ciclo e vigia_sem_resposta, e nasce c8_dispensa; nenhuma configuração"
for b in f0 h0; do novo i$b $b; $P -d i$b -f "$S"; $P -d i$b -f "$VOLTA"; ok "$(estado i$b)" "$(estado $b)" "I03  ida e volta sobre $b: banco idêntico (pg_dump igual)"; done
ok "$(tenta t "$S")" "já instalado" "I04  instalar duas vezes: recusa"
novo i5 h0; q i5 "select lab.focar('NATIVO','a')" >/dev/null; ok "$(tenta i5 "$S")" "autorização focal gravada" "I05  com autorização gravada: recusa, para nascer desligada"
n=5; while IFS='|' read -r nome sql; do n=$((n+1)); novo i$n h0; q i$n "$sql" >/dev/null; com=$(estado i$n); ok "$(tenta i$n "$S")/$(estado i$n)" "não é o conferido/$com" "I0$n  $nome: recusa, sem mudar nada"; done <<'B'
vigia com um espaço a mais|do $x$ begin execute replace(pg_get_functiondef('pts_hml.vigia_sem_resposta()'::regprocedure), 'n_dec int := 0;', 'n_dec int := 0; '); end $x$
motor sem SECURITY DEFINER|alter function pts_hml.motor_ciclo() security invoker
motor de outro dono|create role outro_dono; alter function pts_hml.motor_ciclo() owner to outro_dono
B
$P -d postgres -c 'drop database i8' -c 'drop role outro_dono'
novo i9 lab0; $P -d i9 -f "$C8SQL"; ok "$(tenta i9 "$S")" "não é o conferido" "I09  sem o C-8 focal: recusa"
com=$(estado t); ok "$(tenta t "$F/sql/c8_fechamento_volta.sql")/$(tenta t "$C8/sql/c8_conciliacao_volta.sql")/$(estado t)" "não é este delta/em uso por/$com" "I10  voltas anteriores antes desta: recusam, sem mudar nada"
ok "$(tenta h0 "$VOLTA")" "não é este delta" "I11  volta sem o delta: recusa"
com=$(estado d1); ok "$(tenta d1 "$VOLTA")/$(estado d1)" "acionar o revisor de TSK-20260101-NATIVO, TSK-20260101-REVISO/$com" "I12  volta com tarefa dispensada: recusa e diz quais, sem mudar nada"
novo i13 d1; ok "$(tenta i13 "$VOLTA" -c "set c8.aceita_acordar = 'sim'")/$(q i13 "select lab.est('NATIVO')||lab.cadeia('NATIVO')")/$(q i13 'select lab.voltas(1)')$(q i13 "select lab.sofreu('NATIVO')")" "aplicou/executada:6true/0/0/1/1" "I13  volta com aceite: o registro fica, íntegro, e a cobrança antiga retorna"
conf() { { echo 'begin read only;'; cat "$D/sql/conferir_revisor.sql"; echo 'commit;'; } | $P -d "$1" -At | awk -F'|' '$2 != "t" {print $1}' | cut -d: -f1 | sort | uniq -c | tr -s ' ' | paste -sd'|'; }
ok "$(conf f0)/$(conf h0)/$(conf t)" " 4 depois/ 4 depois/ 3 antes" "I14  a conferência roda em transação só leitura e distingue antes e depois, com os dois motores"
echo "== tarefas não nativas: mesmo roteiro sem e com o delta"
for b in f0 h0; do novo c$b $b; novo k$b $b; $P -d k$b -f "$S"; $P -d c$b -f "$T/30_comuns.sql" >"$TMP/c$b"; $P -d k$b -f "$T/30_comuns.sql" >"$TMP/k$b"
  ok "$(cmp "$TMP/c$b" "$TMP/k$b" && echo igual)/$(head -1 "$TMP/k$b")" "igual/3/3/2/1|1/2/1/1|2/2/2/1|2/2/2/1" "C0$([ $b = f0 ] && echo 1 || echo 2)  sobre $b: caixa, acionamentos, avisos, agentes e registro do motor iguais, linha a linha"; done
echo "== concorrência"
novo r1 t; q r1 "select lab.vivo(), lab.focar('SIMULT','a')" >/dev/null
q r1 "begin; select lab.gr('SIMULT')->>'status'; select pg_sleep(1.2); commit" >"$TMP/r1a" & p=$!; sleep 0.4
q r1 "select lab.voltas(1)" >/dev/null & p2=$!; q r1 "select lab.gr('SIMULT')->>'motivo'" >"$TMP/r1b"; wait $p $p2; q r1 "select lab.voltas(3)" >/dev/null
ok "$(head -1 "$TMP/r1a")/$(cut -c1-16 "$TMP/r1b")/$(q r1 "select lab.est('SIMULT') || ' ' || split_part(lab.sofreu('SIMULT'), '/', 1) || split_part(lab.sofreu('SIMULT'), '/', 2) || split_part(lab.sofreu('SIMULT'), '/', 3)")" "201/nada a conciliar/executada:4 000" "R01  duas gravações e o motor ao mesmo tempo: uma grava, a outra não duplica, ninguém é acionado"
novo r2 t; q r2 "select lab.vivo(), lab.focar('NATIVO','a'), lab.focar('SIMULT','a'), lab.focar('REVISO','a'), lab.focar('FALHAM','a')" >/dev/null
for w in 1 2; do for i in $(seq 40); do echo "select lab.voltas(1);"; done | $P -d r2 >/dev/null 2>"$TMP/r2e$w" & done
for c in NATIVO SIMULT REVISO FALHAM; do sleep 0.1; q r2 "select lab.gr('$c')->>'status'"; done >"$TMP/r2"; wait
ok "$(paste -sd' ' "$TMP/r2")/$(q r2 "select count(*) from pts_hml.acionamentos where tarefa in (select lab.tk(c) from unnest(array['NATIVO','SIMULT','REVISO','FALHAM']) c)")/$(q r2 "select count(*) from pts_hml.caixa where dados ? 'reenvio_de' and tarefa in (select lab.tk(c) from unnest(array['NATIVO','SIMULT','REVISO','FALHAM']) c)")" "201 201 201 201/0/0" "R02  80 voltas de motor e vigia em duas sessões, durante quatro gravações: 0 acionamento e 0 reabertura"
echo "== regressão com o delta instalado"
suite() { $P -d "$1" -f "$2" 2>&1 | grep -E "^(OK|FALHA)|ERROR" | grep -v "falha plantada" | awk '/ERROR.*não se confirmou/ && !a++ {next} /ERROR.*já recebido/ && !b++ {next} 1' || true; }   # os dois erros que os testes N07 e X03 provocam
novo g1 t; novo g2 t; suite g1 "$C8/testes/20_testes.sql" >"$TMP/g1" & suite g2 "$F/testes/20_focal.sql" >"$TMP/g2" & wait
ok "$(grep -c '^OK' "$TMP/g1")/$(grep -vc '^OK' "$TMP/g1" || true)" "60/0" "G01  os 60 testes originais do C-8 passam sem mudança"
ok "$(grep -c '^OK' "$TMP/g2")/$(grep -v '^OK' "$TMP/g2" | cut -c1-9 | paste -sd,)" "59/FALHA T12" "G02  dos 60 do C-8 focal, 59 passam; só T12 (recusar com o revisor ligado) muda, e é o pedido da ordem"
echo "== prova, dispensa e falsificação"
novo x t; suite x "$T/20_revisor.sql" | tee "$TMP/x"; grep -qE '^FALHA|ERROR' "$TMP/x" && falhas=1; N=$(grep -c "lab.ok('" "$T/20_revisor.sql"); ok "$(grep -c '^OK' "$TMP/x")" "$N" "T00  os $N testes rodaram"
[ "${1:-}" = --sem-mutacoes ] || {
echo "== contraprovas: cada regra estragada de propósito tem de ser pega"
mapfile -t M <"$T/mutacoes.txt"; n=${#M[@]}; for ((i=1; i<=n; i++)); do novo "m$i" h0; done
# a trava do resultado é por md5: na contraprova ela sai, para o defeito chegar aos testes
mut() { python3 -I - "$S" "$TMP/m$1.sql" "${M[$1-1]}" <<'PY' || { echo "FALHA m$1 trecho não encontrado uma única vez: ${M[$1-1]}"; return; }
import sys; a, b, l = sys.argv[1:]; s = open(a).read()
for p in l.split(" ;;; "):   # um par por trecho; linha sem " ==> " = a linha inteira sai
    x, y = p.split(" ==> ") if " ==> " in p else (p + "\n", ""); assert s.count(x) == 1, (s.count(x), x); s = s.replace(x, y)
t = "if q is not null then raise exception 'C-8 revisor: o resultado"; assert s.count(t) == 1; open(b, "w").write(s.replace(t, "if false then raise exception 'C-8 revisor: o resultado"))
PY
  $P -d "m$1" -f "$TMP/m$1.sql" || { echo "FALHA m$1 não instalou"; return; }
  k=$(suite "m$1" "$T/20_revisor.sql" | { grep -vE '^OK' || true; } | sed 's/^psql:[^ ]* //' | awk '{print $2}' | sort -u | paste -sd' '); [ -n "$k" ] && echo "OK    m$1 pega por: ${k:0:60}" || echo "FALHA m$1 passou despercebida: ${M[$1-1]:0:140}"; }
for ((i=1; i<=n; i++)); do mut $i >"$TMP/m$i.res" 2>&1 & ((i % 4)) || wait; done; wait
for ((i=1; i<=n; i++)); do cat "$TMP/m$i.res"; done | tee "$TMP/muts"; ok "$(grep -c '^OK' "$TMP/muts" || true)" "$n" "M00  as $n contraprovas foram pegas"; }
[ $falhas = 0 ] && echo "TUDO OK" || { echo "HÁ FALHAS"; exit 1; }
