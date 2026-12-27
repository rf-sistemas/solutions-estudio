#!/bin/bash
# C-8 nativos: testes num Postgres 16 DESCARTÁVEL (só socket local, sem rede, dados fictícios). Nunca aponta para banco real.
# Mesma base de ../../rodada-nova/testes/rodar.sh, com o C-8 rodada nova de cb90884 já instalado. Uso, na raiz do repositório:
#   bash protocolo/c8-conciliacao/nativos/testes/rodar.sh [--sem-mutacoes]
set -euo pipefail
CONTRATO=0011b750426117e8fdf6094fd6c98f7a53f64ac9; V02=3ff0307; V03=e085645aade95c904f573e3e745fecafbda7ba8b
T=$(cd "$(dirname "$0")" && pwd); D=$(dirname "$T"); C8=$(dirname "$D"); F="$C8/fechamento"; V="$C8/revisor"; O="$C8/rodadas"; N="$C8/rodada-nova"; R=$(git -C "$T" rev-parse --show-toplevel); PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}; S="$D/sql/c8_nativos.sql"; VOLTA="$D/sql/c8_nativos_volta.sql"
for c in $CONTRATO $V03; do git -C "$R" cat-file -e "$c^{commit}" 2>/dev/null || git -C "$R" fetch -q origin "$c"; done
git -C "$R" cat-file -e "$V02^{commit}" 2>/dev/null || git -C "$R" fetch -q origin claude/d1-eventos-estudio
TMP=$(mktemp -d); chmod 755 "$TMP"; mkdir "$TMP/c" "$TMP/pg"; git -C "$R" archive "$CONTRATO" supabase | tar -x -C "$TMP/c"
if [ "$(id -u)" = 0 ]; then chown postgres "$TMP/pg"; pg() { su postgres -c "$1"; }; U=postgres; else pg() { bash -c "$1"; }; U=$(id -un); fi
trap 'pg "$PGBIN/pg_ctl -D $TMP/pg/d stop -m immediate" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
pg "$PGBIN/initdb -D $TMP/pg/d -A trust -U $U >/dev/null && $PGBIN/pg_ctl -D $TMP/pg/d -o '-k $TMP/pg -c listen_addresses= -c fsync=off' -l $TMP/pg/log -w start >/dev/null"
export PGOPTIONS='-c client_min_messages=error'; P="psql -X -q -v ON_ERROR_STOP=1 -h $TMP/pg -U $U"; C="$TMP/c/supabase"; g() { git -C "$R" show "$1:$2"; }
$P -d postgres -c 'create database lab0'; $P -d lab0 -f "$C/testes/janela2/apoio/00_stubs_supabase.sql" >/dev/null
for f in $(grep -E '^pts_hml' "$C/ORDEM.txt") pts_hml_janela2_g1eb1t.sql; do sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "$C/$f" | $P -d lab0 >/dev/null 2>"$TMP/err" || { echo "erro no contrato: $f"; head -3 "$TMP/err"; exit 1; }; done
$P -d lab0 -f "$C/testes/janela2/apoio/05_fixtures.sql" >/dev/null
for x in prova_eventos_p0 prova_eventos_v02; do g $V02 supabase/prova/$x.sql | $P -d lab0 >/dev/null; done; g $V03 protocolo/despertar-joana/sql/despertar_joana_v03.sql | $P -d lab0 >/dev/null
{ cat "$C8/testes/10_laboratorio.sql"; bash "$F/testes/nativa.sh"; cat "$F/testes/10_casos.sql" "$V/testes/10_casos.sql" "$O/testes/10_casos.sql" "$N/testes/10_casos.sql" "$T/10_casos.sql"; } >"$TMP/casos.sql"; $P -d lab0 -f "$TMP/casos.sql" >/dev/null
falhas=0; ok() { if [ "$1" = "$2" ]; then echo "OK    $3"; else echo "FALHA $3  [$1] [$2]"; falhas=1; fi; }
novo() { $P -d postgres -c "create database $1 template $2"; }
estado() { "$PGBIN/pg_dump" -h "$TMP/pg" -U "$U" "$1" | grep -vE '^\\(un)?restrict|^SELECT pg_catalog.setval' | sha256sum | cut -c1-64; }
dados() { "$PGBIN/pg_dump" -a -h "$TMP/pg" -U "$U" "$1" | grep -vE '^\\(un)?restrict|^SELECT pg_catalog.setval' | sha256sum; }
tenta() { if $P -d "$1" "${@:3}" -f "$2" >/dev/null 2>"$TMP/e"; then echo aplicou; else grep -oE 'chave do C-8 ligada|não é o conferido|não é este delta|já existe|está agendado|não tem as colunas esperadas|derrubaria a dispensa de [A-Z0-9-]+' "$TMP/e" | head -1; fi; }
q() { $P -d "$1" -Atc "$2"; }
base() { $P -d "$1" -f "$C8/sql/c8_conciliacao.sql" -f "$F/sql/c8_fechamento.sql" -f "$V/sql/c8_revisor.sql" -f "$O/sql/c8_rodadas.sql" -f "$N/sql/c8_rodada_nova.sql"; }
novo f0 lab0; base f0          # motor do contrato, com comentários
novo h0 lab0; python3 -I "$C8/testes/variante_hml.py" "$C" sql | $P -d h0; base h0   # motor como está no HML
novo t h0; $P -d t -f "$S"
echo "== base do HML simulada, com o C-8 rodada nova de cb90884 instalado, em PostgreSQL $(q lab0 'show server_version')"
echo "== os três achados do D3 (0JJB9LPR), antes e depois"
novo d0 h0; novo d1 t; def() { $P -d "$1" -f "$T/40_defeito.sql" 2>/dev/null | paste -sd' '; }
ok "$(def d0)" "repos=201:executada:7 desde=201:executada:7 erro=ERRO veto=nova_aprovada:b" "D01  antes: grava fora de repos e de desde, uma tarefa com defeito derruba o passo, e o veto lido tarde não conta"
ok "$(def d1)" "repos=200:executada:6 desde=200:executada:6 erro=201 veto=titular_segurou:b" "D02  depois: os dois filtros valem, a outra tarefa grava, e o veto lido tarde derruba"
echo "== instalação, atributos, permissões e volta"
ok "$( (cd "$N" && sha256sum -c SHA256SUMS 2>/dev/null) | grep -vc ': OK' || true)/$(python3 -I "$D/sql/montar.py" --conferir && echo igual)" "0/igual" "I01  a pasta rodada-nova/ está intacta, e os cinco SQL são a montagem exata"
conf() { { echo 'begin read only;'; cat "$D/sql/conferir_nativos.sql"; echo 'commit;'; } | $P -d "$1" -At | awk -F'|' '$2 != "t" {print $1}' | cut -d: -f1 | sort | uniq -c | tr -s ' ' | paste -sd'|'; }
com=$(dados h0); c1=$(conf h0); ok "$c1/$(conf t)/$([ "$(dados t)" = "$com" ] && echo iguais)" " 4 depois/ 3 antes| 1 ausente/iguais" "I02  a conferência, só leitura, dá tudo certo antes e depois; instalar não muda um dado do banco"
fun() { q "$1" "select p.oid::regprocedure || ' ' || md5(j::text) || ' ' || md5((j - 'prosrc')::text) from pg_proc p cross join lateral (select to_jsonb(p) - 'oid' - 'proargdefaults' || jsonb_build_object('padrao', pg_get_expr(p.proargdefaults, 0)) as j) z where pronamespace not in (select oid from pg_namespace where nspname like 'pg_%' or nspname = 'information_schema') order by 1"; }
ok "$(diff <(fun h0) <(fun t) | grep '^>' | cut -d' ' -f2 | sort | paste -sd' ')/$(diff <(fun h0 | cut -d' ' -f1,3) <(fun t | cut -d' ' -f1,3) | grep -c '^[<>]')" "pts_hml.c8_nativos_passo() pts_hml.c8_nativos_vez(text) pts_hml.c8_rodada(text,boolean) pts_hml.c8_vigente(text)/1" "I03  mudam três corpos e nasce uma função; dono, permissões e atributos de todas as outras ficam iguais"
ok "$(q t "select count(*) from unnest(array['anon', 'authenticated', 'service_role']) u, unnest(array['pts_hml.c8_vigente(text)', 'pts_hml.c8_rodada(text,boolean)', 'pts_hml.c8_nativos_passo()', 'pts_hml.c8_nativos_vez(text)']) f where has_function_privilege(u, f, 'execute')")/$(q t "select count(*) from cron.job where command ~ 'c8'")/$(q t "select count(*) from pts_hml.config where chave like 'c8%'")/$(q t "select pts_hml.c8_nativos_passo()->>'status'")" "0/0/0/409" "I04  inerte: ninguém ganhou permissão, nada agendado, nenhuma chave, e o passo responde 409"
for b in f0 h0; do novo i$b $b; $P -d i$b -f "$S"; $P -d i$b -f "$VOLTA"; ok "$(estado i$b)" "$(estado $b)" "I05  ida e volta sobre $b: banco idêntico (pg_dump igual)"; done
ok "$(tenta t "$S")/$(tenta h0 "$VOLTA")" "já existe/não é este delta" "I06  instalar duas vezes, ou voltar sem instalar: recusa"
n=6; while IFS='|' read -r quer nome sql; do n=$((n+1)); b=n$n; novo $b h0; q $b "$sql" >/dev/null; com=$(estado $b); ok "$(tenta $b "$S")/$(estado $b)" "$quer/$com" "I$(printf %02d $n)  $nome: recusa, sem mudar nada"; $P -d postgres -c "drop database $b"; done <<'B2'
não é o conferido|c8_vigente com outro corpo|do $x$ begin execute replace(pg_get_functiondef('pts_hml.c8_vigente(text)'::regprocedure), 'else 60 end', 'else 61 end'); end $x$
não é o conferido|c8_foco com outro corpo|do $x$ begin execute replace(pg_get_functiondef('pts_hml.c8_foco(text)'::regprocedure), '24 hours', '48 hours'); end $x$
não é o conferido|c8_nativos_passo executável por service_role|grant execute on function pts_hml.c8_nativos_passo() to service_role
chave do C-8 ligada|chave dos nativos já gravada|select lab.nativos()
está agendado|passo já no cron|select cron.schedule('x', '* * * * *', 'select pts_hml.c8_nativos_passo()')
não tem as colunas esperadas|eventos sem a hora de origem|alter table estudio_joana.eventos drop column origem_em
B2
ok "$n" 12 "I13  os 6 casos rodaram"
# dispensa que só existe por causa do defeito do veto: a instalação recusa e diz qual; com aceite explícito, aplica e a dispensa cai
novo vt h0; q vt "select lab.vivo(), lab.focar('NATIVO','a')" >/dev/null; q vt "select lab.gr('NATIVO')" >/dev/null; q vt "delete from pts_hml.config where chave = 'c8_focal'" >/dev/null
q vt "select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b'), lab.msg('NATIVO', 2, 'pare tudo', 'veto', now() - interval '1 minute', now() + interval '1 minute')" >/dev/null; com=$(estado vt)
ok "$(tenta vt "$S")/$([ "$(estado vt)" = "$com" ] && echo igual)/$(tenta vt "$S" -c "set c8.aceita_acordar = 'sim'")/$(q vt "select lab.sit('NATIVO')")" "derrubaria a dispensa de TSK-20260101-NATIVO/igual/aplicou/titular_segurou:b" "I14  dispensa que cairia com a hora certa do veto: recusa e diz a tarefa; com aceite explícito, aplica"
echo "== roteiro de ativação e reversão de c8_nativos"
L="$D/sql/ligar_c8_nativos.sql"; DL="$D/sql/desligar_c8_nativos.sql"; novo l t; com=$(estado l)
ok "$(tenta h0 "$L")" "não é este delta" "L01  ligar sem este delta instalado: recusa"
$P -d l -At -f "$L" >"$TMP/l1"; ok "$(cut -d'|' -f2 "$TMP/l1")/$(q l "select command || ' ' || schedule from cron.job where jobname = 'pts-hml-c8-nativos'")/$(q l "select (valor->'repos')::text || ' ' || ((valor->>'desde')::timestamptz between now() - interval '1 minute' and now()) from pts_hml.config where chave = 'c8_nativos'")" "1/select pts_hml.c8_nativos_passo() * * * * */[\"rf-sistemas/solutions-estudio\"] true" "L02  ligar: uma agenda e uma chave, com desde = hora da ligação"
ok "$(q l "select g->>'status' || ' ' || (g->>'motivo') from pts_hml.c8_nativos_passo() g")/$(tenta l "$L")/$(tenta l "$VOLTA")" "200 nenhuma tarefa nativa à espera/chave do C-8 ligada/chave do C-8 ligada" "L03  ligado, os ciclos antigos não entram; ligar de novo, ou voltar com ele ligado: recusa"
ok "$($P -d l -At -f "$DL" | tail -1)/$($P -d l -At -f "$DL" | tail -1)/$([ "$(estado l)" = "$com" ] && echo identico)" "0|0|409/0|0|409/identico" "L04  desligar, duas vezes: agenda e chave fora, passo 409, banco idêntico ao de antes de ligar"
echo "== teste geral: várias tarefas, um passo por minuto, com motor e vigia no meio"
# o relógio da vez é o único trecho trocado: o minuto vem de uma tabela da bancada, para percorrer a fila sem esperar
geral() { novo $1 t; q $1 "create table lab.minuto (m bigint); insert into lab.minuto values (0); do \$x\$ declare f text := pg_get_functiondef('pts_hml.c8_nativos_passo()'::regprocedure); begin if strpos(f, 'floor(extract(epoch from now()) / 60)::bigint') = 0 then raise 'relógio não achado'; end if; execute replace(f, 'floor(extract(epoch from now()) / 60)::bigint', '(select m from lab.minuto)'); end \$x\$"
  q $1 "select lab.vivo(), lab.focar('NATIVO','a'), lab.focar('SIMULT','a'), lab.focar('REVISO','a')" >/dev/null; for c in NATIVO SIMULT REVISO; do q $1 "select lab.gr('$c')" >/dev/null; done; q $1 "delete from pts_hml.config where chave = 'c8_focal'"
  # três rodadas novas aprovadas: NATIVO entra; SIMULT tem veto escrito antes e lido depois; REVISO dá erro ao avaliar. Entre as que esperam gravar, FALHAM dá erro ao avaliar e GERALX ao simular
  for c in NATIVO SIMULT REVISO; do q $1 "select lab.nova('$c', 'CX', 'b'), lab.aprova('$c', 'DX', 'b')" >/dev/null; done
  q $1 "select lab.msg('SIMULT', 2, 'pare tudo', 'veto', now() - interval '1 hour', now()), lab.quebra('rodada', 'REVISO'), lab.quebra('foco', 'FALHAM'), lab.quebra('parecer', 'GERALX'), lab.nativos()" >/dev/null; }
minutos() { for i in $(seq $2); do echo "update lab.minuto set m = m + 1; select pts_hml.c8_nativos_passo()->>'status'; select 'v' from lab.voltas(1);"; done | $P -d $1 -At 2>"$TMP/ge" | grep -v v | sort | uniq -c | awk '{print $2}' | paste -sd,; }
geral ge; com=$(q ge "select md5(string_agg(o::text, '' order by id)) from pts_hml.ordens o"); outras=$(q ge "select md5(string_agg(t::text, '' order by id)) from pts_hml.tarefas t where id not in (select lab.tk(c) from unnest(array['CORREC','DUPLAA','DUPLAB','NATIVO']) c)")
r=$(minutos ge 24); sit() { q $1 "select string_agg(c || '=' || lab.est(c), ' ' order by c) from unnest(array['CORREC','DUPLAA','DUPLAB','FALHAM','GERALX','NATIVO','NEGAPT','OUTROC','REVISO','SIMULT']) c"; }
ok "$r/$(wc -c <"$TMP/ge")/$(sit ge)" "201,422,500/0/CORREC=executada:4 DUPLAA=executada:4 DUPLAB=executada:4 FALHAM=atribuida:2 GERALX=atribuida:2 NATIVO=executada:7 NEGAPT=atribuida:2 OUTROC=atribuida:2 REVISO=executada:4 SIMULT=executada:4" "G01  24 minutos: gravam as 4 que podem; as 3 com defeito, as 2 recusadas e a vetada ficam como estavam; nenhum erro solto"
ok "$(q ge "select md5(string_agg(o::text, '' order by id)) from pts_hml.ordens o")/$(q ge "select md5(string_agg(t::text, '' order by id)) from pts_hml.tarefas t where id not in (select lab.tk(c) from unnest(array['CORREC','DUPLAA','DUPLAB','NATIVO']) c)")/$(q ge "select string_agg(lab.sofreu(c), ' ') || ' ' || bool_and(lab.cadeia(c)) from unnest(array['CORREC','DUPLAA','DUPLAB','NATIVO']) c")" "$com/$outras/0/0/0/0 0/0/0/0 0/0/0/0 0/0/0/0 true" "G02  no mesmo ensaio: nenhuma ordem criada ou mudada, nenhuma outra tarefa tocada, 0 acionamento, cadeias íntegras"
for f in 'c8_rodada(text,boolean)' 'c8_foco(text)' 'c8_parecer(text,jsonb)'; do q ge "do \$x\$ begin execute regexp_replace(pg_get_functiondef('pts_hml.$f'::regprocedure), '\n  if p_tarefa = any [^\n]*defeito plantado[^\n]*', ''); end \$x\$"; done
r=$(minutos ge 16); ok "$r/$(sit ge)" "201,422/CORREC=executada:4 DUPLAA=executada:4 DUPLAB=executada:4 FALHAM=executada:4 GERALX=executada:4 NATIVO=executada:7 NEGAPT=atribuida:2 OUTROC=atribuida:2 REVISO=executada:5 SIMULT=executada:4" "G03  tirado o defeito, as três voltam à fila sozinhas e gravam; recusadas e vetada seguem iguais"
novo gw t; q gw "select lab.so('SIMULT'); " >/dev/null; q gw "set session_replication_role = replica; update pts_hml.tarefas set estado = 'cancelada' where id <> lab.tk('SIMULT')"; q gw "select lab.nativos(); alter function pts_hml.registrar_evento(text,text,int,text,timestamptz,jsonb,text) rename to registrar_real; create function pts_hml.registrar_evento(a text, b text, c int, d text, e timestamptz, f jsonb, g text) returns jsonb language sql as \$\$ select case when f->>'estado' = 'executada' then '{\"status\":503,\"erro\":\"falha plantada\"}' else pts_hml.registrar_real(a, b, c, d, e, f, g) end \$\$" >/dev/null
ok "$(q gw 'select pts_hml.c8_nativos_passo()' 2>&1 | grep -c 'falha plantada')/$(q gw "select lab.est('SIMULT') || ' ' || lab.cadeia('SIMULT')")" "1/atribuida:2 true" "G04  falha no meio da gravação: continua sendo erro e desfaz a transação inteira"
# concorrência: dois passos no mesmo minuto escolhem a mesma tarefa
novo gc t; q gc "set session_replication_role = replica; update pts_hml.tarefas set estado = 'cancelada' where id <> lab.tk('SIMULT')"; q gc "select lab.nativos()" >/dev/null
q gc "begin; select pts_hml.c8_nativos_passo()->>'status'; select pg_sleep(1); commit" >"$TMP/c1" & p=$!; sleep 0.4; q gc "select pts_hml.c8_nativos_passo()->>'status'" >"$TMP/c2"; wait $p
ok "$(head -1 "$TMP/c1")/$(cat "$TMP/c2")/$(q gc "select lab.est('SIMULT') || ' ' || lab.cadeia('SIMULT')")" "201/200/executada:4 true" "G05  dois passos ao mesmo tempo na mesma tarefa: um grava, o outro não repete"
echo "== tarefas comuns e regressão com o delta instalado"
sed "s/lab.gr('GERALX')->>'status'/1/" "$V/testes/30_comuns.sql" >"$TMP/comuns_sem.sql"
comum() { local b=$1 m=$2 r=$3; novo c$b$m $b; novo k$b$m $b; $P -d k$b$m -f "$S"; [ $m = lig ] && q k$b$m "select lab.nativos()" >/dev/null; $P -d c$b$m -f "$r" >"$TMP/c$b$m"; $P -d k$b$m -f "$r" >"$TMP/k$b$m"; }
comum f0 des "$V/testes/30_comuns.sql"; comum h0 des "$V/testes/30_comuns.sql"; comum f0 lig "$TMP/comuns_sem.sql"; comum h0 lig "$TMP/comuns_sem.sql"
n=0; for x in f0des h0des f0lig h0lig; do n=$((n+1)); ok "$(cmp "$TMP/c$x" "$TMP/k$x" && echo igual)/$([ -s "$TMP/k$x" ] && echo rodou)" "igual/rodou" "C0$n  tarefas comuns sobre ${x:0:2}, c8_nativos ${x:2}: caixa, acionamentos, avisos, agentes e registro do motor iguais, linha a linha"; done
puro() { $P -d "$1" -f "$2" 2>&1 | grep -E "^(OK|FALHA)|ERROR" || true; }
suite() { $P -d "$1" -f "$2" 2>&1 | grep -E "^(OK|FALHA)|ERROR" | grep -v "falha plantada" | awk '/ERROR.*não se confirmou/ && !a++ {next} /ERROR.*já recebido/ && !b++ {next} 1' || true; }   # os dois erros que os testes N07 e X03 do revisor provocam
# cada suíte antiga roda na base (b) e com o delta (d), e a saída tem de ser a mesma, linha a linha
for i in 1 2 4 5 6 7; do novo b$i h0; novo dd$i t; done
for i in 4 6; do q b$i "select lab.prazo('0')" >/dev/null; q dd$i "select lab.prazo('0')" >/dev/null; done
A=([1]="$C8/testes/20_testes.sql" [2]="$F/testes/20_focal.sql" [4]="$V/testes/20_revisor.sql" [5]="$O/testes/20_rodadas.sql" [6]="$O/testes/20_rodadas.sql" [7]="$N/testes/20_rodada_nova.sql")
for i in 1 2 4 5 6 7; do suite b$i "${A[$i]}" >"$TMP/b$i" & suite dd$i "${A[$i]}" >"$TMP/dd$i" & [ $i = 4 ] && wait; done; wait
res() { echo "$(grep -c '^OK' "$1")/$(grep -vc '^OK' "$1" || true)/$(cmp "$1" "$2" && echo igual)"; }
ok "$(res "$TMP/dd7" "$TMP/b7")" "62/0/igual" "S01  os 62 testes de rodada-nova/ passam sem mudança"
ok "$(res "$TMP/dd1" "$TMP/b1")" "60/0/igual" "S02  os 60 originais do C-8 passam"
ok "$(res "$TMP/dd2" "$TMP/b2")" "59/1/igual" "S03  focal: 59 de 60, igual à base (T12 mudou em 4ca9d57)"
ok "$(res "$TMP/dd4" "$TMP/b4")" "29/2/igual" "S04  revisor, com prazo 0: 29 de 31, igual à base"
ok "$(res "$TMP/dd6" "$TMP/b6")" "39/0/igual" "S05  rodadas, com prazo 0: 39 de 39"
ok "$(res "$TMP/dd5" "$TMP/b5")" "28/11/igual" "S06  rodadas, com o prazo padrão: 28 de 39, igual à base (os 11 mudaram em cb90884)"
echo "== filtros, isolamento e veto tardio"
novo x t; puro x "$T/20_nativos.sql" | tee "$TMP/x"; grep -qE '^FALHA|ERROR' "$TMP/x" && falhas=1; N1=$(grep -c "lab.ok('" "$T/20_nativos.sql"); ok "$(grep -c '^OK' "$TMP/x")" "$N1" "T00  os $N1 testes rodaram"
[ "${1:-}" = --sem-mutacoes ] || {
echo "== contraprovas: cada regra estragada de propósito tem de ser pega"
mapfile -t M <"$T/mutacoes.txt"; n=${#M[@]}; for ((i=1; i<=n; i++)); do novo "m$i" h0; done
# a trava do resultado é por md5: na contraprova ela sai, para o defeito chegar aos testes. "\n" no arquivo = quebra de linha
mut() { python3 -I - "$S" "$TMP/m$1.sql" "${M[$1-1]}" <<'PY' || { echo "FALHA m$1 trecho não encontrado uma única vez: ${M[$1-1]}"; return; }
import sys; a, b, l = sys.argv[1:]; s = open(a).read(); l = l.replace("\\n", "\n"); x, y = l.split(" ==> ")
assert s.count(x) == 1, (s.count(x), x)
s = s.replace(x, y, 1); t = "if q is not null then raise exception 'C-8 nativos: o resultado"; assert s.count(t) == 1; open(b, "w").write(s.replace(t, "if false then raise exception 'C-8 nativos: o resultado"))
PY
  $P -d "m$1" -f "$TMP/m$1.sql" || { echo "FALHA m$1 não instalou"; return; }
  k=$(puro "m$1" "$T/20_nativos.sql" | { grep -vE '^OK' || true; } | sed 's/^psql:[^ ]* //' | awk '{print $2}' | sort -u | paste -sd' '); [ -n "$k" ] && echo "OK    m$1 pega por: ${k:0:60}" || echo "FALHA m$1 passou despercebida: ${M[$1-1]:0:140}"; }
for ((i=1; i<=n; i++)); do mut $i >"$TMP/m$i.res" 2>&1 & ((i % 4)) || wait; done; wait
for ((i=1; i<=n; i++)); do cat "$TMP/m$i.res"; done | tee "$TMP/muts"; ok "$(grep -c '^OK' "$TMP/muts" || true)" "$n" "M00  as $n contraprovas foram pegas"; }
[ $falhas = 0 ] && echo "TUDO OK" || { echo "HÁ FALHAS"; exit 1; }
