#!/bin/bash
# C-8 rodada nova: testes num Postgres 16 DESCARTÁVEL (só socket local, sem rede, dados fictícios). Nunca aponta para banco real.
# Mesma base de ../../rodadas/testes/rodar.sh, com o C-8 rodadas de 58fa2e0 já instalado. Uso, na raiz do repositório:
#   bash protocolo/c8-conciliacao/rodada-nova/testes/rodar.sh [--sem-mutacoes]
set -euo pipefail
CONTRATO=0011b750426117e8fdf6094fd6c98f7a53f64ac9; V02=3ff0307; V03=e085645aade95c904f573e3e745fecafbda7ba8b
T=$(cd "$(dirname "$0")" && pwd); D=$(dirname "$T"); C8=$(dirname "$D"); F="$C8/fechamento"; V="$C8/revisor"; O="$C8/rodadas"; R=$(git -C "$T" rev-parse --show-toplevel); PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}; S="$D/sql/c8_rodada_nova.sql"; VOLTA="$D/sql/c8_rodada_nova_volta.sql"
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
{ cat "$C8/testes/10_laboratorio.sql"; bash "$F/testes/nativa.sh"; cat "$F/testes/10_casos.sql" "$V/testes/10_casos.sql" "$O/testes/10_casos.sql" "$T/10_casos.sql"; } >"$TMP/casos.sql"; $P -d lab0 -f "$TMP/casos.sql" >/dev/null
falhas=0; ok() { if [ "$1" = "$2" ]; then echo "OK    $3"; else echo "FALHA $3  [$1] [$2]"; falhas=1; fi; }
novo() { $P -d postgres -c "create database $1 template $2"; }
estado() { "$PGBIN/pg_dump" -h "$TMP/pg" -U "$U" "$1" | grep -vE '^\\(un)?restrict|^SELECT pg_catalog.setval' | sha256sum | cut -c1-64; }
dados() { "$PGBIN/pg_dump" -a -h "$TMP/pg" -U "$U" "$1" | grep -vE '^\\(un)?restrict|^SELECT pg_catalog.setval' | sha256sum; }
tenta() { if $P -d "$1" "${@:3}" -f "$2" >/dev/null 2>"$TMP/e"; then echo aplicou; else grep -oE 'chave do C-8 ligada|não é o conferido|não é este delta|já existe|acionar o revisor de [A-Z0-9, -]+|derrubaria a dispensa' "$TMP/e" | head -1; fi; }
q() { $P -d "$1" -Atc "$2"; }
base() { $P -d "$1" -f "$C8/sql/c8_conciliacao.sql" -f "$F/sql/c8_fechamento.sql" -f "$V/sql/c8_revisor.sql" -f "$O/sql/c8_rodadas.sql"; }
novo f0 lab0; base f0          # motor do contrato, com comentários
novo h0 lab0; python3 -I "$C8/testes/variante_hml.py" "$C" sql | $P -d h0; base h0   # motor como está no HML
novo t h0; $P -d t -f "$S"
echo "== base do HML simulada, com o C-8 rodadas de 58fa2e0 instalado, em PostgreSQL $(q lab0 'show server_version')"
echo "== o impedimento residual do D3, antes e depois (dispensa:acionamentos do revisor/do auditor/reaberturas/avisos)"
novo d0 h0; novo d1 t
ok "$($P -d d0 -f "$T/40_defeito.sql" 2>/dev/null | tail -1)" "nova=false:2/2/2/1 corrigida=false:2/2/2/1 executada:6 executada:4" "D01  antes: entrega nova, mesmo APROVADA, não restaura a dispensa e o revisor legado é acionado"
ok "$($P -d d1 -f "$T/40_defeito.sql" 2>/dev/null | tail -1)" "nova=true:0/0/0/0 corrigida=true:0/0/0/0 executada:6 executada:4" "D02  depois: as duas rodadas ficam dispensadas, ninguém é acionado e o PTS não ganha evento"
echo "== caso já registrado (molde da WW8YZH: executada no seq 6, chaves retiradas)"
novo w h0; q w "select lab.vivo(), lab.focar('NATIVO','a')" >/dev/null; q w "select lab.gr('NATIVO')->>'status'" >/dev/null; q w "delete from pts_hml.config where chave like 'c8%'" >/dev/null
conf() { { echo 'begin read only;'; sed 's/TSK-20261226-WW8YZH/TSK-20260101-NATIVO/g' "$D/sql/conferir_rodada_nova.sql"; echo 'commit;'; } | $P -d "$1" -At | awk -F'|' '$2 != "t" {print $1}' | cut -d: -f1 | sort | uniq -c | tr -s ' ' | paste -sd'|'; }
com=$(dados w); wtudo=$(estado w); c1=$(conf w); $P -d w -f "$S"
ok "$c1/$(conf w)" " 5 depois/ 2 antes| 3 ausente" "W01  a conferência, só leitura, dá tudo certo antes e depois, inclusive a linha do caso"
ok "$(dados w)" "$com" "W02  instalar não muda um dado do banco: tarefa, cadeia, caixa, agenda e chaves iguais"
novo wv w; $P -d wv -f "$VOLTA"; ok "$(estado wv)" "$wtudo" "W03  volta sem rodada nova: aceita, e o banco fica idêntico"
q w "select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b')" >/dev/null; q w "select lab.voltas(4)" >/dev/null; com=$(estado w)
ok "$(q w "select lab.sofreu('NATIVO') || ' ' || lab.est('NATIVO') || ' ' || lab.sit('NATIVO')")" "0/0/0/0 executada:6 nova_aprovada:b" "W04  rodada nova no caso já registrado: nada acionado, dispensa de pé"
ok "$(tenta w "$VOLTA")/$(estado w)" "acionar o revisor de TSK-20260101-NATIVO/$com" "W05  volta depois da rodada nova: recusa e diz a tarefa, sem mudar nada"
ok "$(tenta w "$VOLTA" -c "set c8.aceita_acordar = 'sim'")/$(q w "select lab.disp('NATIVO')")" "aplicou/f" "W06  a mesma volta com aceite explícito: aplica"
echo "== instalação, atributos, permissões e volta"
ok "$( (cd "$O" && sha256sum -c SHA256SUMS 2>/dev/null) | grep -vc ': OK' || true)/$(python3 -I "$D/sql/montar.py" --conferir && echo igual)" "0/igual" "I01  a pasta rodadas/ está intacta, e os três SQL são a montagem exata"
fun() { q "$1" "select p.oid::regprocedure || ' ' || md5((to_jsonb(p) - 'oid')::text) || ' ' || md5((to_jsonb(p) - 'oid' - 'prosrc')::text) from pg_proc p where pronamespace not in (select oid from pg_namespace where nspname like 'pg_%' or nspname = 'information_schema') order by 1"; }
ok "$(diff <(fun h0) <(fun t) | grep '^>' | cut -d' ' -f2 | sort | paste -sd' ')/$(diff <(fun h0 | cut -d' ' -f1,3) <(fun t | cut -d' ' -f1,3) | grep -c '^[<>]')" "pts_hml.c8_dispensa(text) pts_hml.c8_foco(text) pts_hml.c8_nativos_passo() pts_hml.c8_rodada(text,boolean) pts_hml.c8_vigente(text)/5" "I02  mudam duas funções (c8_foco passa de sql a plpgsql) e nascem três; dono, permissões e atributos das outras ficam iguais"
ok "$(q t "select count(*) from unnest(array['anon', 'authenticated', 'service_role']) u, unnest(array['pts_hml.c8_vigente(text)', 'pts_hml.c8_rodada(text,boolean)', 'pts_hml.c8_nativos_passo()', 'pts_hml.c8_dispensa(text)', 'pts_hml.c8_foco(text)']) f where has_function_privilege(u, f, 'execute')")/$(q t "select count(*) from cron.job where command ~ 'c8'")/$(q t "select count(*) from pts_hml.config where chave like 'c8%'")" "0/0/0" "I03  ninguém ganhou permissão; nada agendado; nenhuma chave criada"
for b in f0 h0; do novo i$b $b; $P -d i$b -f "$S"; $P -d i$b -f "$VOLTA"; ok "$(estado i$b)" "$(estado $b)" "I04  ida e volta sobre $b: banco idêntico (pg_dump igual)"; done
ok "$(tenta t "$S")/$(tenta h0 "$VOLTA")" "já existe/não é este delta" "I05  instalar duas vezes, ou voltar sem instalar: recusa"
n=5; while IFS='|' read -r quer nome sql; do n=$((n+1)); b=n$n; novo $b h0; q $b "$sql" >/dev/null; com=$(estado $b); ok "$(tenta $b "$S")/$(estado $b)" "$quer/$com" "I$(printf %02d $n)  $nome: recusa, sem mudar nada"; $P -d postgres -c "drop database $b"; done <<'B2'
não é o conferido|c8_dispensa com outro corpo|do $x$ begin execute replace(pg_get_functiondef('pts_hml.c8_dispensa(text)'::regprocedure), 'return false; end if;', 'return false;  end if;'); end $x$
não é o conferido|c8_foco com outro corpo|do $x$ begin execute replace(pg_get_functiondef('pts_hml.c8_foco(text)'::regprocedure), '24 hours', '48 hours'); end $x$
não é o conferido|c8_parecer com outro corpo|do $x$ begin execute replace(pg_get_functiondef('pts_hml.c8_parecer(text,jsonb)'::regprocedure), 'pede correção', 'pede  correção'); end $x$
não é o conferido|c8_foco executável por service_role|grant execute on function pts_hml.c8_foco(text) to service_role
não é o conferido|c8_conciliar executável por authenticated|grant execute on function pts_hml.c8_conciliar(text,boolean,boolean) to authenticated
não é o conferido|c8_dispensa com SECURITY DEFINER|alter function pts_hml.c8_dispensa(text) security definer
não é o conferido|vigia de outro dono|create role outro_dono; alter function pts_hml.vigia_sem_resposta() owner to outro_dono
chave do C-8 ligada|autorização focal gravada|select lab.focar('NATIVO','a')
chave do C-8 ligada|chave geral antiga ligada|select lab.ligar()
chave do C-8 ligada|chave dos nativos já gravada|select lab.nativos()
já existe|outra c8_vigente no banco|create function pts_hml.c8_vigente(int) returns int language sql as 'select 1'
B2
ok "$n" 16 "I17  os 11 casos rodaram"
novo nv t; q nv "select lab.nativos()" >/dev/null; ok "$(tenta nv "$VOLTA")" "chave do C-8 ligada" "I18  volta com o caminho geral ligado: recusa"
echo "== tarefas comuns e concorrência"
# GERALX é ciclo nativo apto: com c8_nativos ligada ele muda de propósito. No segundo ensaio o roteiro roda sem ele, dos dois lados
sed "s/lab.gr('GERALX')->>'status'/1/" "$V/testes/30_comuns.sql" >"$TMP/comuns_sem.sql"
comum() { local b=$1 m=$2 r=$3; novo c$b$m $b; novo k$b$m $b; $P -d k$b$m -f "$S"; [ $m = lig ] && q k$b$m "select lab.nativos()" >/dev/null; $P -d c$b$m -f "$r" >"$TMP/c$b$m"; $P -d k$b$m -f "$r" >"$TMP/k$b$m"; }
comum f0 des "$V/testes/30_comuns.sql"; comum h0 des "$V/testes/30_comuns.sql"; comum f0 lig "$TMP/comuns_sem.sql"; comum h0 lig "$TMP/comuns_sem.sql"
n=0; for x in f0des h0des f0lig h0lig; do n=$((n+1)); ok "$(cmp "$TMP/c$x" "$TMP/k$x" && echo igual)/$([ -s "$TMP/k$x" ] && echo rodou)" "igual/rodou" "C0$n  tarefas comuns sobre ${x:0:2}, c8_nativos ${x:2}: caixa, acionamentos, avisos, agentes e registro do motor iguais, linha a linha"; done
novo r1 t; q r1 "select lab.vivo(), lab.nativos()" >/dev/null; N1="array['CORREC','DUPLAA','DUPLAB','GERALX','NATIVO','REVISO','SIMULT']"
com=$(q r1 "select md5(string_agg(o::text, '' order by id)) from pts_hml.ordens o"); comuns() { q r1 "select md5(string_agg(t::text, '' order by id)) from pts_hml.tarefas t where id not in (select lab.tk(c) from unnest($N1 || 'FALHAM'::text) c)"; }; antes=$(comuns)
for w in 1 2; do for i in $(seq 40); do echo "select lab.voltas(1);"; done | $P -d r1 >/dev/null 2>"$TMP/r1e$w" & done
# o passo real escolhe pelo minuto; para percorrer a fila em segundos, duas sessões percorrem os candidatos dele, uma tarefa por transação
for w in 1 2; do for k in CORREC DUPLAA DUPLAB FALHAM GERALX NATIVO REVISO SIMULT; do echo "select pts_hml.c8_nativos_passo(); select lab.gr('$k')->>'status';"; done | $P -d r1 -At >"$TMP/r1s$w" 2>"$TMP/r1x$w" & done; wait
ok "$(q r1 "select count(*) filter (where estado = 'executada' and lab.cadeia(c) and (select count(*) from pts_hml.eventos e where e.tarefa = id and e.dados->>'estado' = 'executada') = 1) || '/' || count(*) from pts_hml.tarefas join unnest($N1) c on id = lab.tk(c)")" "7/7" "R01  caminho geral em duas sessões, com 80 voltas de motor e vigia: cada ciclo grava uma vez só, cadeias íntegras"
ok "$(q r1 "select count(*) || '/' || (select count(*) from pts_hml.caixa where dados ? 'reenvio_de' and tarefa in (select lab.tk(c) from unnest($N1) c)) from pts_hml.acionamentos where agente <> 'dev1-claude' and tarefa in (select lab.tk(c) from unnest($N1) c)")/$(q r1 "select md5(string_agg(o::text, '' order by id)) from pts_hml.ordens o")/$(comuns)" "0/0/$com/$antes" "R02  no mesmo ensaio: 0 acionamento, 0 reabertura, nenhuma ordem criada ou mudada, nenhuma outra tarefa tocada"
novo r2 t; q r2 "select lab.vivo(), lab.focar('NATIVO','a')" >/dev/null; q r2 "select lab.gr('NATIVO'); select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b')" >/dev/null
q r2 "begin; select pts_hml.c8_rodada(lab.tk('NATIVO'), true)->>'status'; select pg_sleep(1); commit" >"$TMP/r2a" & p=$!; sleep 0.4; q r2 "select pts_hml.c8_rodada(lab.tk('NATIVO'), true)->>'motivo'" >"$TMP/r2b"; wait $p
ok "$(head -1 "$TMP/r2a")/$(cat "$TMP/r2b")/$(q r2 "select lab.est('NATIVO')")" "201/rodada já registrada/executada:7" "R03  duas gravações da mesma rodada ao mesmo tempo: uma nota só"
q r2 "begin; select lab.nova('NATIVO', 'EX', 'c'); select pg_sleep(1); commit" >/dev/null & p=$!; sleep 0.4; antes=$(q r2 "select lab.sit('NATIVO')"); wait $p
ok "$antes/$(q r2 "select lab.sit('NATIVO')")" "nova_aprovada:b/em_curso:c" "R04  entrega ainda não confirmada não conta; confirmada, passa a ser a que vale"
echo "== regressão com o delta instalado"
puro() { $P -d "$1" -f "$2" 2>&1 | grep -E "^(OK|FALHA)|ERROR" || true; }
suite() { $P -d "$1" -f "$2" 2>&1 | grep -E "^(OK|FALHA)|ERROR" | grep -v "falha plantada" | awk '/ERROR.*não se confirmou/ && !a++ {next} /ERROR.*já recebido/ && !b++ {next} 1' || true; }   # os dois erros que os testes N07 e X03 do revisor provocam
for i in 1 2 3 4 5 6 7; do novo g$i t; done; novo z3 h0; q g4 "select lab.prazo('0')" >/dev/null; q g6 "select lab.prazo('0')" >/dev/null
suite g1 "$C8/testes/20_testes.sql" >"$TMP/g1" & suite g2 "$F/testes/20_focal.sql" >"$TMP/g2" & suite g4 "$V/testes/20_revisor.sql" >"$TMP/g4" & suite z3 "$V/testes/20_revisor.sql" >"$TMP/z3" & suite g5 "$O/testes/20_rodadas.sql" >"$TMP/g5" & suite g6 "$O/testes/20_rodadas.sql" >"$TMP/g6" & wait
res() { echo "$(grep -c '^OK' "$1")/$(grep -v '^OK' "$1" | cut -c1-9 | paste -sd,)"; }
ok "$(res "$TMP/g1")" "60/" "S01  os 60 testes originais do C-8 passam sem mudança"
ok "$(res "$TMP/g2")" "59/FALHA T12" "S02  C-8 focal: 59 de 60, como na base (T12 mudou em 4ca9d57)"
ok "$(res "$TMP/g4")" "$(res "$TMP/z3")" "S03  C-8 revisor, com prazo 0: mesmo resultado da base ($(res "$TMP/z3"))"
ok "$(res "$TMP/g6")" "39/" "S04  C-8 rodadas, com prazo 0: 39 de 39, como na base"
ok "$(res "$TMP/g5")" "28/FALHA A05,FALHA F01,FALHA F02,FALHA F03,FALHA F04,FALHA F06,FALHA F07,FALHA F08,FALHA F09,FALHA F10,FALHA F11" "S05  C-8 rodadas, com o prazo padrão: mudam só os 11 que exigiam cobrança NA HORA depois de CORRIGIR ou entrega nova; agora ela espera até 60 min"
echo "== rodada nova, prova, expiração, veto, registro e caminho geral"
novo x t; puro x "$T/20_rodada_nova.sql" | tee "$TMP/x"; grep -qE '^FALHA|ERROR' "$TMP/x" && falhas=1; N=$(grep -c "lab.ok('" "$T/20_rodada_nova.sql"); ok "$(grep -c '^OK' "$TMP/x")" "$N" "T00  os $N testes rodaram"
[ "${1:-}" = --sem-mutacoes ] || {
echo "== contraprovas: cada regra estragada de propósito tem de ser pega"
mapfile -t M <"$T/mutacoes.txt"; n=${#M[@]}; for ((i=1; i<=n; i++)); do novo "m$i" h0; done
# a trava do resultado é por md5: na contraprova ela sai, para o defeito chegar aos testes. "##1" = só a primeira ocorrência
mut() { python3 -I - "$S" "$TMP/m$1.sql" "${M[$1-1]}" <<'PY' || { echo "FALHA m$1 trecho não encontrado uma única vez: ${M[$1-1]}"; return; }
import sys; a, b, l = sys.argv[1:]; s = open(a).read(); x, y = l.split(" ==> ") if " ==> " in l else (l.removesuffix(" ==>"), "")
if x.endswith(" ##1"): x = x[:-4]; assert s.count(x) >= 1
else: assert s.count(x) == 1, (s.count(x), x)
s = s.replace(x, y, 1); t = "if q is not null then raise exception 'C-8 rodada nova: o resultado"; assert s.count(t) == 1; open(b, "w").write(s.replace(t, "if false then raise exception 'C-8 rodada nova: o resultado"))
PY
  $P -d "m$1" -f "$TMP/m$1.sql" || { echo "FALHA m$1 não instalou"; return; }
  k=$(puro "m$1" "$T/20_rodada_nova.sql" | { grep -vE '^OK' || true; } | sed 's/^psql:[^ ]* //' | awk '{print $2}' | sort -u | paste -sd' '); [ -n "$k" ] && echo "OK    m$1 pega por: ${k:0:60}" || echo "FALHA m$1 passou despercebida: ${M[$1-1]:0:140}"; }
for ((i=1; i<=n; i++)); do mut $i >"$TMP/m$i.res" 2>&1 & ((i % 4)) || wait; done; wait
for ((i=1; i<=n; i++)); do cat "$TMP/m$i.res"; done | tee "$TMP/muts"; ok "$(grep -c '^OK' "$TMP/muts" || true)" "$n" "M00  as $n contraprovas foram pegas"; }
[ $falhas = 0 ] && echo "TUDO OK" || { echo "HÁ FALHAS"; exit 1; }
