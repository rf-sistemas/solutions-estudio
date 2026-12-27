#!/bin/bash
# C-8 rodadas: testes num Postgres 16 DESCARTÁVEL (só socket local, sem rede, dados fictícios). Nunca aponta para banco real.
# Mesma base do revisor/testes/rodar.sh: contrato 0011b75 + eventos v0.2 + despertar v0.3 + corpos do HML + nativa + C-8 focal de 8f54d986 + C-8 revisor de 4ca9d57.
# Uso, na raiz do repositório: bash protocolo/c8-conciliacao/rodadas/testes/rodar.sh [--sem-mutacoes]
set -euo pipefail
CONTRATO=0011b750426117e8fdf6094fd6c98f7a53f64ac9; V02=3ff0307; V03=e085645aade95c904f573e3e745fecafbda7ba8b
T=$(cd "$(dirname "$0")" && pwd); D=$(dirname "$T"); C8=$(dirname "$D"); F="$C8/fechamento"; V="$C8/revisor"; R=$(git -C "$T" rev-parse --show-toplevel); PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}; S="$D/sql/c8_rodadas.sql"; VOLTA="$D/sql/c8_rodadas_volta.sql"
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
{ cat "$C8/testes/10_laboratorio.sql"; bash "$F/testes/nativa.sh"; cat "$F/testes/10_casos.sql" "$V/testes/10_casos.sql" "$T/10_casos.sql"; } >"$TMP/casos.sql"; $P -d lab0 -f "$TMP/casos.sql" >/dev/null
falhas=0; ok() { if [ "$1" = "$2" ]; then echo "OK    $3"; else echo "FALHA $3  [$1] [$2]"; falhas=1; fi; }
novo() { $P -d postgres -c "create database $1 template $2"; }
estado() { "$PGBIN/pg_dump" -h "$TMP/pg" -U "$U" "$1" | grep -vE '^\\(un)?restrict|^SELECT pg_catalog.setval' | sha256sum | cut -c1-64; }
tenta() { if $P -d "$1" "${@:3}" -f "$2" >/dev/null 2>"$TMP/e"; then echo aplicou; else grep -oE 'chave do C-8 ligada|não é o conferido|não é este delta|acionar o revisor de [A-Z0-9, -]+|derrubaria a dispensa' "$TMP/e" | head -1; fi; }
q() { $P -d "$1" -Atc "$2"; }
ANT="$V/sql/c8_revisor.sql"
novo f0 lab0; $P -d f0 -f "$C8/sql/c8_conciliacao.sql" -f "$F/sql/c8_fechamento.sql" -f "$ANT"          # motor do contrato, com comentários
novo h0 lab0; python3 -I "$C8/testes/variante_hml.py" "$C" sql | $P -d h0; $P -d h0 -f "$C8/sql/c8_conciliacao.sql" -f "$F/sql/c8_fechamento.sql" -f "$ANT"   # motor como está no HML
novo t h0; $P -d t -f "$S"
echo "== base do HML simulada, com o C-8 revisor de 4ca9d57 instalado, em PostgreSQL $(q lab0 'show server_version')"
ok "$(q h0 "select string_agg(left(md5(prosrc), 8), ' ' order by proname) from pg_proc where oid in ('pts_hml.c8_conciliar(text,boolean,boolean)'::regprocedure, 'pts_hml.c8_dispensa(text)'::regprocedure, 'pts_hml.motor_ciclo()'::regprocedure, 'pts_hml.vigia_sem_resposta()'::regprocedure)")" "0ea2ed70 037ffdc0 2501373d 42b89d67" "I00  os quatro corpos da bancada são os que a ordem diz instalados no HML"
echo "== os dois achados do D3, antes e depois"
novo d0 h0; novo d1 t
ok "$($P -d d0 -f "$T/40_defeito.sql" 2>/dev/null | paste -sd' ')" "achado1=C8F01/atribuida:2 reaprovada=2/2/2/1 vencida=2/2/2/1" "D01  antes: a segunda auditoria APROVADA dá erro; reaprovar ou deixar vencer uma ordem reativa revisor e auditor"
ok "$($P -d d1 -f "$T/40_defeito.sql" 2>/dev/null | paste -sd' ')" "achado1=00000/executada:4 reaprovada=0/0/0/0 vencida=0/0/0/0" "D02  depois: grava, e ninguém é acionado, reaberto ou cobrado"
echo "== caso já registrado com o corpo instalado (molde da WW8YZH: seq 6, 2 ordens, chaves retiradas)"
novo w h0; q w "select lab.vivo(), lab.focar('NATIVO','a')" >/dev/null; q w "select lab.gr('NATIVO')->>'status'" >/dev/null; q w "delete from pts_hml.config where chave like 'c8%'" >/dev/null
dados() { "$PGBIN/pg_dump" -a -h "$TMP/pg" -U "$U" "$1" | grep -vE '^\\(un)?restrict|^SELECT pg_catalog.setval' | sha256sum; }
conf() { { echo 'begin read only;'; sed 's/TSK-20261226-WW8YZH/TSK-20260101-NATIVO/g' "$D/sql/conferir_rodadas.sql"; echo 'commit;'; } | $P -d "$1" -At | awk -F'|' '$2 != "t" {print $1}' | cut -d: -f1 | sort | uniq -c | tr -s ' ' | paste -sd'|'; }
com=$(dados w); wtudo=$(estado w); c1=$(conf w); $P -d w -f "$S"
ok "$c1/$(conf w)" " 1 depois/ 1 antes" "W01  a conferência, só leitura, dá tudo certo antes e depois, inclusive a linha do caso"
ok "$(dados w)" "$com" "W02  instalar não muda um dado do banco: tarefa, cadeia, caixa e chaves iguais"
novo wv w; $P -d wv -f "$VOLTA"; ok "$(estado wv)" "$wtudo" "W03  volta com o caso registrado e sem rodada nova: aceita, e o banco fica idêntico"
q w "select lab.voltas(4)" >/dev/null; ok "$(q w "select lab.sofreu('NATIVO') || ' ' || lab.est('NATIVO') || ' ' || lab.disp('NATIVO')")" "0/0/0/0 executada:6 true" "W04  4 voltas de motor e vigia depois: nada acionado, seq 6, dispensa de pé"
q w "select lab.concluiu('NATIVO', 'CX', 'auditar', lab.parecer('NATIVO', 'CX', 'APROVADO', 'a'))" >/dev/null; com=$(estado w)
ok "$(tenta w "$VOLTA")/$(estado w)" "acionar o revisor de TSK-20260101-NATIVO/$com" "W05  volta depois de uma rodada nova: recusa e diz a tarefa, sem mudar nada"
ok "$(tenta w "$VOLTA" -c "set c8.aceita_acordar = 'sim'")/$(q w "select lab.disp('NATIVO')")" "aplicou/f" "W06  a mesma volta com aceite explícito: aplica"
echo "== instalação, atributos, permissões e volta"
ok "$( (cd "$V" && sha256sum -c SHA256SUMS 2>/dev/null) | grep -vc ': OK' || true)/$(python3 -I "$D/sql/montar.py" --conferir && echo igual)" "0/igual" "I01  a pasta revisor/ está intacta, e os três SQL são a montagem exata"
fun() { q "$1" "select p.oid::regprocedure || ' ' || md5((to_jsonb(p) - 'oid')::text) || ' ' || md5((to_jsonb(p) - 'oid' - 'prosrc')::text) from pg_proc p where pronamespace not in (select oid from pg_namespace where nspname like 'pg_%' or nspname = 'information_schema') order by 1"; }
ok "$(diff <(fun h0) <(fun t) | grep '^>' | cut -d' ' -f2 | paste -sd' ')/$(diff <(fun h0 | cut -d' ' -f1,3) <(fun t | cut -d' ' -f1,3) | wc -l)" "pts_hml.c8_dispensa(text)/0" "I02  muda só o corpo de c8_dispensa; dono, permissões e atributos de todas as funções ficam iguais"
for b in f0 h0; do novo i$b $b; $P -d i$b -f "$S"; $P -d i$b -f "$VOLTA"; ok "$(estado i$b)" "$(estado $b)" "I03  ida e volta sobre $b: banco idêntico (pg_dump igual)"; done
ok "$(tenta t "$S")/$(tenta h0 "$VOLTA")" "não é o conferido/não é este delta" "I04  instalar duas vezes, ou voltar sem instalar: recusa"
novo i5 t; $P -d i5 -f "$VOLTA" -f "$V/sql/c8_revisor_volta.sql"; novo i5b lab0; python3 -I "$C8/testes/variante_hml.py" "$C" sql | $P -d i5b; $P -d i5b -f "$C8/sql/c8_conciliacao.sql" -f "$F/sql/c8_fechamento.sql"; ok "$(estado i5)" "$(estado i5b)" "I05  as duas voltas em ordem devolvem o banco de antes do C-8 revisor"
n=5; while IFS='|' read -r quer nome sql; do n=$((n+1)); b=n$n; novo $b h0; q $b "$sql" >/dev/null; com=$(estado $b); ok "$(tenta $b "$S")/$(estado $b)" "$quer/$com" "I$(printf %02d $n)  $nome: recusa, sem mudar nada"; $P -d postgres -c "drop database $b"; done <<'B'
não é o conferido|c8_dispensa com um espaço a mais|do $x$ begin execute replace(pg_get_functiondef('pts_hml.c8_dispensa(text)'::regprocedure), 'return false; end if;', 'return false;  end if;'); end $x$
não é o conferido|c8_dispensa executável por service_role|grant execute on function pts_hml.c8_dispensa(text) to service_role
não é o conferido|c8_dispensa executável por todos|grant execute on function pts_hml.c8_dispensa(text) to public
não é o conferido|c8_dispensa volátil|alter function pts_hml.c8_dispensa(text) volatile
não é o conferido|c8_dispensa strict|alter function pts_hml.c8_dispensa(text) strict
não é o conferido|c8_dispensa com SECURITY DEFINER|alter function pts_hml.c8_dispensa(text) security definer
não é o conferido|c8_dispensa com outro search_path|alter function pts_hml.c8_dispensa(text) set search_path = public
não é o conferido|c8_dispensa de outro dono|create role outro_dono; alter function pts_hml.c8_dispensa(text) owner to outro_dono
não é o conferido|c8_conciliar executável por authenticated|grant execute on function pts_hml.c8_conciliar(text,boolean,boolean) to authenticated
não é o conferido|vigia executável por anon|grant execute on function pts_hml.vigia_sem_resposta() to anon
não é o conferido|motor sem SECURITY DEFINER|alter function pts_hml.motor_ciclo() security invoker
chave do C-8 ligada|autorização focal gravada|select lab.focar('NATIVO','a')
chave do C-8 ligada|chave geral ligada|select lab.ligar()
B
ok "$n" 18 "I19  os 13 casos rodaram"
echo "== tarefas não nativas e concorrência"
for b in f0 h0; do novo c$b $b; novo k$b $b; $P -d k$b -f "$S"; $P -d c$b -f "$V/testes/30_comuns.sql" >"$TMP/c$b"; $P -d k$b -f "$V/testes/30_comuns.sql" >"$TMP/k$b"
  ok "$(cmp "$TMP/c$b" "$TMP/k$b" && echo igual)/$(head -1 "$TMP/k$b")" "igual/3/3/2/1|1/2/1/1|2/2/2/1|2/2/2/1" "C0$([ $b = f0 ] && echo 1 || echo 2)  sobre $b: caixa, acionamentos, avisos, agentes e registro do motor iguais, linha a linha"; done
TS="array['DUPLAA','DUPLAB','NATIVO','SIMULT']"; soma() { q "$1" "select count(*) || '/' || (select count(*) from pts_hml.caixa where dados ? 'reenvio_de' and tarefa in (select lab.tk(c) from unnest($TS) c)) from pts_hml.acionamentos where agente <> 'dev1-claude' and tarefa in (select lab.tk(c) from unnest($TS) c)"; }
novo r1 t; q r1 "select lab.vivo(), lab.focar2('DUPLAA','a'), lab.focar2('DUPLAB','b'), lab.focar('NATIVO','a'), lab.focar('SIMULT','a')" >/dev/null
for w in 1 2; do for i in $(seq 40); do echo "select lab.voltas(1);"; done | $P -d r1 >/dev/null 2>"$TMP/r1e$w" & done
for c in DUPLAA:a DUPLAB:b NATIVO:a SIMULT:a; do k=${c%:*}; q r1 "select lab.gr('$k')->>'status'"; q r1 "select lab.concluiu('$k', 'EX', 'auditar', lab.parecer('$k', 'EX', 'APROVADO', '${c#*:}'))" >/dev/null; q r1 "select lab.ordem('$k', 'GX')" >/dev/null; done >"$TMP/r1"; wait
ok "$(paste -sd' ' "$TMP/r1")/$(soma r1)" "201 201 201 201/0/0" "R01  80 voltas de motor e vigia em duas sessões, durante quatro gravações, quatro reaprovações e quatro ordens novas: 0 acionamento e 0 reabertura"
novo r2 t; q r2 "select lab.vivo(), lab.focar2('DUPLAA','a')" >/dev/null
q r2 "begin; select lab.gr('DUPLAA')->>'status'; select pg_sleep(1); commit" >"$TMP/r2a" & p=$!; sleep 0.4; q r2 "select lab.gr('DUPLAA')->>'motivo'" >"$TMP/r2b"; wait $p
ok "$(head -1 "$TMP/r2a")/$(cut -c1-16 "$TMP/r2b")/$(q r2 "select lab.est('DUPLAA')")" "201/nada a conciliar/executada:4" "R02  duas gravações ao mesmo tempo depois de CORRIGIR e APROVADO: uma grava, a outra não duplica"
q r2 "begin; select lab.concluiu('DUPLAA', 'EX', 'auditar', lab.parecer('DUPLAA', 'EX', 'CORRIGIR', 'a')); select pg_sleep(1); commit" >/dev/null & p=$!; sleep 0.4; antes=$(q r2 "select lab.disp('DUPLAA')"); wait $p
ok "$antes/$(q r2 "select lab.disp('DUPLAA')")" "t/f" "R03  CORRIGIR ainda não confirmado não conta; confirmado, derruba na consulta seguinte"
echo "== regressão com o delta instalado"
puro() { $P -d "$1" -f "$2" 2>&1 | grep -E "^(OK|FALHA)|ERROR" || true; }   # sem filtro: nenhum teste das rodadas provoca erro
suite() { $P -d "$1" -f "$2" 2>&1 | grep -E "^(OK|FALHA)|ERROR" | grep -v "falha plantada" | awk '/ERROR.*não se confirmou/ && !a++ {next} /ERROR.*já recebido/ && !b++ {next} 1' || true; }   # os dois erros que os testes N07 e X03 do revisor provocam
novo g1 t; novo g2 t; novo g3 t; suite g1 "$C8/testes/20_testes.sql" >"$TMP/g1" & suite g2 "$F/testes/20_focal.sql" >"$TMP/g2" & suite g3 "$V/testes/20_revisor.sql" >"$TMP/g3" & wait
res() { echo "$(grep -c '^OK' "$1")/$(grep -v '^OK' "$1" | cut -c1-9 | paste -sd,)"; }
ok "$(res "$TMP/g1")" "60/" "G01  os 60 testes originais do C-8 passam sem mudança"
ok "$(res "$TMP/g2")" "59/FALHA T12" "G02  C-8 focal: 59 de 60, como na base; T12 já tinha mudado em 4ca9d57"
ok "$(res "$TMP/g3")" "29/FALHA Q01,FALHA Q02" "G03  C-8 revisor: 29 de 31; mudam só Q01 e Q02 (ordem só emitida derrubava a dispensa), e é o achado 2"
echo "== rodadas, prova e falsificação"
novo x t; puro x "$T/20_rodadas.sql" | tee "$TMP/x"; grep -qE '^FALHA|ERROR' "$TMP/x" && falhas=1; N=$(grep -c "lab.ok('" "$T/20_rodadas.sql"); ok "$(grep -c '^OK' "$TMP/x")" "$N" "T00  os $N testes rodaram"
[ "${1:-}" = --sem-mutacoes ] || {
echo "== contraprovas: cada regra estragada de propósito tem de ser pega"
mapfile -t M <"$T/mutacoes.txt"; n=${#M[@]}; for ((i=1; i<=n; i++)); do novo "m$i" h0; done
# a trava do resultado é por md5: na contraprova ela sai, para o defeito chegar aos testes
mut() { python3 -I - "$S" "$TMP/m$1.sql" "${M[$1-1]}" <<'PY' || { echo "FALHA m$1 trecho não encontrado uma única vez: ${M[$1-1]}"; return; }
import sys; a, b, l = sys.argv[1:]; s = open(a).read()
for p in l.split(" ;;; "):   # um par por trecho; linha sem " ==> " = a linha inteira sai
    x, y = p.split(" ==> ") if " ==> " in p else (p + "\n", ""); assert s.count(x) == 1, (s.count(x), x); s = s.replace(x, y)
t = "if q is not null then raise exception 'C-8 rodadas: o resultado"; assert s.count(t) == 1; open(b, "w").write(s.replace(t, "if false then raise exception 'C-8 rodadas: o resultado"))
PY
  $P -d "m$1" -f "$TMP/m$1.sql" || { echo "FALHA m$1 não instalou"; return; }
  k=$(puro "m$1" "$T/20_rodadas.sql" | { grep -vE '^OK' || true; } | sed 's/^psql:[^ ]* //' | awk '{print $2}' | sort -u | paste -sd' '); [ -n "$k" ] && echo "OK    m$1 pega por: ${k:0:60}" || echo "FALHA m$1 passou despercebida: ${M[$1-1]:0:140}"; }
for ((i=1; i<=n; i++)); do mut $i >"$TMP/m$i.res" 2>&1 & ((i % 4)) || wait; done; wait
for ((i=1; i<=n; i++)); do cat "$TMP/m$i.res"; done | tee "$TMP/muts"; ok "$(grep -c '^OK' "$TMP/muts" || true)" "$n" "M00  as $n contraprovas foram pegas"; }
[ $falhas = 0 ] && echo "TUDO OK" || { echo "HÁ FALHAS"; exit 1; }
