#!/bin/bash
# C-8 conciliação: testes num Postgres 16 DESCARTÁVEL (só socket local, sem rede, dados fictícios). Nunca aponta para banco real.
# Contrato: supabase/ do commit 0011b75 (base registrada do HML) + eventos v0.2 e despertar v0.3, que já estão no HML.
# Uso, na raiz do repositório: bash protocolo/c8-conciliacao/testes/rodar.sh
set -euo pipefail
CONTRATO=0011b750426117e8fdf6094fd6c98f7a53f64ac9; V02=3ff0307; V03=e085645aade95c904f573e3e745fecafbda7ba8b; D4=4b4bd02e188095ebf4d10ebffb886605013fd83e; D1=b299beb9568e099219589e60bd6d9720b45c3433; AUDITADO=95919664328c3acd8537ffce98e9d410b56063f3; ANTES=4638379c8025290363dc18c0aba0f69930ddd6ec; PINOS=e49ba2b066add3bf81f78307b1bc3b6971b80ac3
T=$(cd "$(dirname "$0")" && pwd); D=$(dirname "$T"); R=$(git -C "$T" rev-parse --show-toplevel); PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}; S="$D/sql/c8_conciliacao.sql"; VOLTA="$D/sql/c8_conciliacao_volta.sql"; SOVOLTA="$D/sql/c8_conciliador_volta.sql"
for c in $CONTRATO $V03 $D4 $D1 $AUDITADO $ANTES $PINOS; do git -C "$R" cat-file -e "$c^{commit}" 2>/dev/null || git -C "$R" fetch -q origin "$c"; done
git -C "$R" cat-file -e "$V02^{commit}" 2>/dev/null || git -C "$R" fetch -q origin claude/d1-eventos-estudio
TMP=$(mktemp -d); chmod 755 "$TMP"; mkdir "$TMP/c" "$TMP/pg"; git -C "$R" archive "$CONTRATO" supabase | tar -x -C "$TMP/c"
if [ "$(id -u)" = 0 ]; then chown postgres "$TMP/pg"; pg() { su postgres -c "$1"; }; U=postgres; else pg() { bash -c "$1"; }; U=$(id -un); fi
trap 'pg "$PGBIN/pg_ctl -D $TMP/pg/d stop -m immediate" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
pg "$PGBIN/initdb -D $TMP/pg/d -A trust -U $U >/dev/null && $PGBIN/pg_ctl -D $TMP/pg/d -o '-k $TMP/pg -c listen_addresses= -c fsync=off' -l $TMP/pg/log -w start >/dev/null"
export PGOPTIONS='-c client_min_messages=warning'; P="psql -X -q -v ON_ERROR_STOP=1 -h $TMP/pg -U $U"; C="$TMP/c/supabase"
$P -d postgres -c 'create database base'; $P -d base -f "$C/testes/janela2/apoio/00_stubs_supabase.sql" >/dev/null
for f in $(grep -E '^pts_hml' "$C/ORDEM.txt") pts_hml_janela2_g1eb1t.sql; do
  sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "$C/$f" | $P -d base >/dev/null 2>"$TMP/err" || { echo "erro no contrato: $f"; head -3 "$TMP/err"; exit 1; }; done
$P -d base -f "$C/testes/janela2/apoio/05_fixtures.sql" >/dev/null
g() { git -C "$R" show "$1:$2"; }
for x in prova_eventos_p0 prova_eventos_v02; do g $V02 supabase/prova/$x.sql | $P -d base >/dev/null; done
g $V03 protocolo/despertar-joana/sql/despertar_joana_v03.sql | $P -d base >/dev/null
$P -d base -f "$T/10_laboratorio.sql" >/dev/null
echo "== contrato $CONTRATO + eventos v0.2 e despertar v0.3, em PostgreSQL $($P -d base -Atc 'show server_version')"
falhas=0; ok() { if [ "$1" = "$2" ]; then echo "OK    $3"; else echo "FALHA $3"; falhas=1; fi; }
novo() { $P -d postgres -c "create database $1 template ${2:-base}"; }
# o banco inteiro (esquema e dados), sem as posições de sequência: testes com erro gastam números, não dados
estado() { "$PGBIN/pg_dump" -h "$TMP/pg" -U "$U" "$1" | grep -vE '^\\(un)?restrict|^SELECT pg_catalog.setval' | sha256sum | cut -c1-64; }
objetos() { "$PGBIN/pg_dump" -s -h "$TMP/pg" -U "$U" "$1" | grep -vE '^\\(un)?restrict'; }

[ "${1:-}" = --pinos ] && { $P -d base -f "$T/05_pinos.sql"; exit 0; }
echo "== montagem, instalação inerte, simulação e volta"
bash "$D/sql/montar.sh" >"$TMP/montado.sql"; ok "$(sha256sum <"$TMP/montado.sql")" "$(sha256sum <"$S")" "I01  o SQL é a montagem exata das fontes fixadas (PIL-02 0b8578a, regra b299beb)"
conf() { { echo 'begin read only;'; cat "${2:-$D/sql/conferir_antes.sql}"; echo 'commit;'; } | $P -d "$1" -At | awk -F'|' '$2 != "t" {print $1}' | paste -sd';'; }   # as linhas que não deram true
bash "$D/sql/montar.sh" conferir >"$TMP/conferir.sql"; ok "$(sha256sum <"$TMP/conferir.sql")/$(conf base)/$($P -d base -At -f "$D/sql/conferir_antes.sql" | grep -c '|t|')" "$(sha256sum <"$D/sql/conferir_antes.sql")//45" "I00  a conferência prévia é a montada, roda em transação só leitura e dá as 45 linhas certas no laboratório"
$P -d base -f "$T/05_pinos.sql" | grep -v '^=' | sed 's/,$//' | while read -r l; do grep -qF "$l" "$S" && grep -qF "$l" "$D/sql/conferir_antes.sql" || echo "$l"; done >"$TMP/pin"; ok "$(wc -l <"$TMP/pin")" 0 "I10  os pinos da conferência e da instalação são os que o laboratório calcula agora"
antes=$(estado base); novo t; $P -d t -f "$S"
diff <(objetos base) <(objetos t) >"$TMP/dif" || true
ok "$(grep -c '^<' "$TMP/dif" || true)/$(grep -cE '^> CREATE ' "$TMP/dif")/$(grep -cE '^> CREATE FUNCTION pts_hml.(c8_conciliar|c8_ler|d1_fato_estado|diagnostico_central_pts)\(' "$TMP/dif")" "0/4/4" "I02  instalar só acrescenta as quatro funções; nada existente muda"
novo v t; $P -d v -f "$VOLTA"; ok "$antes" "$(estado v)" "I03  a volta devolve o banco ao estado de antes (pg_dump igual)"
if $P -d t -f "$S" >/dev/null 2>"$TMP/e"; then r=aplicou; else r=$(grep -o 'já existe neste banco' "$TMP/e"); fi; ok "$r" "já existe neste banco" "I04  instalar por cima de função existente: recusa inteira"
novo l; $P -d l -c "insert into pts_hml.config values ('c8_estados_central','true')"
if $P -d l -f "$S" >/dev/null 2>"$TMP/e"; then r=aplicou; else r=$(grep -o 'nascer desligada' "$TMP/e"); fi; ok "$r" "nascer desligada" "I05  chave já ligada: recusa inteira"
novo s t; $P -d s -c "select lab.ligar()" >/dev/null; com=$(estado s)
PGOPTIONS="$PGOPTIONS -c default_transaction_read_only=on" $P -d s -Atc "select pts_hml.c8_conciliar(id) from pts_hml.tarefas" >"$TMP/sim"; ok "$com/$(grep -c '"simulacao": true' "$TMP/sim" | sed 's/^[1-9][0-9]*$/sim/')" "$(estado s)/sim" "I06  simular todas as tarefas, em transação só leitura, não muda um dado do banco"
novo u t; $P -d u -c "create function pts_hml.usa() returns jsonb language sql as 'select pts_hml.d1_fato_estado(''x'',''executada'')'"; com=$(estado u)
if $P -d u -f "$VOLTA" >/dev/null 2>"$TMP/e"; then r=voltou; else r=$(grep -o 'em uso por' "$TMP/e"); fi; ok "$r/$com" "em uso por/$(estado u)" "I07  volta com a regra em uso por outra peça: para sem mudar nada"
novo w t; $P -d w -c "select lab.ligar()" >/dev/null; $P -d w -c "select lab.gr('PIL02X')" >/dev/null; $P -d w -f "$VOLTA"
ok "$($P -d w -Atc "select lab.est('PIL02X') || lab.cadeia('PIL02X') || (to_regprocedure('pts_hml.c8_conciliar(text,boolean,boolean)') is null)")" "executada:5truetrue" "I08  volta depois de usar: o registro fica, com a cadeia íntegra"
duas() { # banco: duas chamadas ao mesmo tempo, a primeira segura a transação por 1 s
  $P -d "$1" -c "select lab.ligar()" >/dev/null
  $P -d "$1" -Atc "begin; select lab.gr('CONCOR')->>'status'; select pg_sleep(1); commit" >"$TMP/$1.c1" & local p=$!; sleep 0.4
  $P -d "$1" -Atc "select lab.gr('CONCOR')->>'motivo'" >"$TMP/$1.c2" 2>&1 || true; wait $p
  echo "$(head -1 "$TMP/$1.c1")/$(cut -c1-16 "$TMP/$1.c2" | head -1)/$($P -d "$1" -Atc "select lab.est('CONCOR')")"; }
novo c t; ok "$(duas c)" "201/nada a conciliar/executada:4" "I09  duas ao mesmo tempo: uma grava, a outra espera e não duplica"

echo "== A-1 do D3: os dois defeitos no SQL auditado (${AUDITADO:0:7}) e o mesmo roteiro no SQL corrigido"
g $AUDITADO protocolo/c8-conciliacao/sql/c8_conciliacao.sql >"$TMP/auditado.sql"; novo a1a; $P -d a1a -f "$TMP/auditado.sql"; novo a1d t
a1() { $P -d "$1" -At -f "$T/40_a1.sql" | paste -sd' '; }
ok "$(sha256sum <"$TMP/auditado.sql" | cut -c1-64)" d64a4b9afcaa20c267de10e4a85022ec64a4b0af8fedf371ca76d77129bb3525 "B00  o SQL de antes é o auditado pelo D3"
ok "$(a1 a1a)" "gravar_nulo=201/executada:5 revisor_nulo=201/executada:4" "B01  antes: os dois defeitos se reproduzem (NULL grava; NULL ignora a trava do revisor)"
ok "$(a1 a1d)" "gravar_nulo=200/atribuida:3 revisor_nulo=422/atribuida:2" "B02  depois: NULL só simula; NULL não dispensa o aceite do revisor"

echo "== A-2 a A-6 do D3: cada defeito no SQL de antes (${ANTES:0:7}) e o mesmo roteiro no corrigido"
g $ANTES protocolo/c8-conciliacao/sql/c8_conciliacao.sql >"$TMP/antes.sql"; g $ANTES protocolo/c8-conciliacao/sql/conferir_antes.sql >"$TMP/conferir0.sql"; novo ant; $P -d ant -f "$TMP/antes.sql"; novo dep t
ok "$(sha256sum <"$TMP/antes.sql" | cut -c1-64)" 53e65371dfada800e85aff336f1bac8d7a5ddd3c77a85ae43d7a8176af7fbe8b "H00  o SQL de antes é o da ordem (sha256 53e65371…)"
a26() { $P -d "$1" -At -f "$T/50_a2a6.sql" | paste -sd' '; }
ok "$(a26 ant)" "a2=201/acionados:2 a4=201/executada:4" "H01  antes: revisor e auditoria ligados depois são acionados (A-2); entrega de outro repositório é gravada (A-4)"
ok "$(a26 dep)" "a2=201/acionados:0 a4=422/atribuida:2" "H02  depois: nada é acionado; a entrega de outro repositório é recusada"
# A-3: cada base divergente, na conferência de antes, na nova e na instalação
divergentes() { # modelo, prefixo dos bancos, prefixo dos testes
n=0; while IFS='|' read -r nome item sql; do n=$((n+1)); b="$2$n"; novo "$b" "$1"; $P -d "$b" -c "$sql"; com=$(objetos "$b" | sha256sum)
  if $P -d "$b" -f "$S" >/dev/null 2>"$TMP/e"; then r=instalou; else r=$(grep -o 'a base não é a conferida' "$TMP/e" || echo outro erro); fi
  ok "[$(conf "$b" "$TMP/conferir0.sql")] [$(conf "$b")] $r $com" "[] [$item] a base não é a conferida $(objetos "$b" | sha256sum)" "$3$n  $nome: antes passava; agora a conferência aponta e a instalação recusa inteira"
done <<'B'
gatilho novo em eventos|base: gatilho eventos.zz_novo, que o laboratório não tem|create function pts_hml.zz() returns trigger language plpgsql as 'begin return new; end'; create trigger zz_novo before insert on pts_hml.eventos for each row execute function pts_hml.zz()
transicao_ok trocada|base: função pts_hml.transicao_ok(text,text)|create or replace function pts_hml.transicao_ok(de text, para text) returns boolean language sql immutable set search_path = pts_hml, extensions, pg_catalog as 'select true'
gatilho de eventos desligado|base: gatilho eventos.evento_coerente|alter table pts_hml.eventos disable trigger evento_coerente
gatilho de eventos apagado|base: gatilho eventos.batimento_no_evento|drop trigger batimento_no_evento on pts_hml.eventos
gatilho com o mesmo nome e outra função|base: gatilho caixa.caixa_substitui|create function pts_hml.zz() returns trigger language plpgsql as 'begin return new; end'; drop trigger caixa_substitui on pts_hml.caixa; create trigger caixa_substitui after insert on pts_hml.caixa for each row execute function pts_hml.zz()
mesmo texto, outro search_path|base: função pts_hml.hash_evento(text,text,integer,text,jsonb,text,text)|alter function pts_hml.hash_evento(text,text,integer,text,jsonb,text,text) set search_path = public
outra versão da mesma função|base: sem outra versão de função conferida (sobrecarga)|create function pts_hml.transicao_ok(de varchar, para varchar) returns boolean language sql immutable as 'select true'
regra de reescrita em eventos|base: sem regra de reescrita (RULE) nas tabelas|create rule zz as on insert to pts_hml.caixa do also select 1
B
}; divergentes base b H1
# A-5: o C-8 completo (D1 b299beb + registro e trava do D4) por cima, e as voltas fora e na ordem
g $D1 custodia/sql/d1_custodia_estados.sql >"$TMP/d1.sql"; g $D1 custodia/sql/d1_custodia_estados_volta.sql >"$TMP/d1v.sql"; g $D1 custodia/integracao-d4/c8_registro_regra_unica.sql >"$TMP/reg.sql"; g $D1 custodia/integracao-d4/c8_registro_regra_unica_volta.sql >"$TMP/regv.sql"
for b in ant dep; do novo "k$b" $b; $P -d "k$b" -f "$TMP/d1.sql"; $P -d "k$b" -f "$TMP/reg.sql"; $P -d "k$b" -c "select lab.ligar()" >/dev/null; done; novo kv kdep
tenta() { if $P -d "$1" -f "$2" >/dev/null 2>"$TMP/e"; then echo voltou; else grep -oE 'other objects depend on it|em uso por' "$TMP/e" | head -1; fi; }
gr() { $P -d "$1" -Atc "select lab.gr('$2')->>'status'" 2>&1 | grep -oE '^[0-9]+$|function [a-z0-9_.]+\(.*\) does not exist' | head -1; }
$P -d kant -f "$TMP/regv.sql"; ok "$(tenta kant "$TMP/d1v.sql")/$(gr kant PIL02X)" "voltou/function pts_hml.d1_fato_estado(text, text) does not exist" "H21  antes: a volta do C-8 completo apaga a regra, e o conciliador quebra"
ok "$(gr kdep PIL02X)/$($P -d kdep -Atc "select lab.est('PIL02X') || lab.cadeia('PIL02X')")" "201/executada:5true" "H22  depois: com o C-8 completo e a trava dele ligados, o conciliador grava, com a cadeia íntegra"
$P -d kv -f "$TMP/regv.sql"; com=$(estado kv); ok "$(tenta kv "$TMP/d1v.sql")/$com" "other objects depend on it/$(estado kv)" "H23  volta do D1 antes da nossa: o banco recusa e nada muda"
psql -X -q -h "$TMP/pg" -U "$U" -d kv -f "$TMP/d1v.sql" >/dev/null 2>&1 || true; r=$(estado kv); ok "$r/$(gr kv TARDIO)" "$com/201" "H24  a mesma volta sem parar no erro: também nada muda, e o conciliador segue funcionando"
novo ko kdep; com=$(estado ko); ok "$(tenta ko "$VOLTA")/$com" "em uso por/$(estado ko)" "H25  volta completa com a regra em uso: para sem mudar nada"
novo kr; $P -d kr -f "$TMP/d1.sql"; $P -d kr -f "$TMP/reg.sql"; novo kc t; $P -d kc -f "$TMP/d1.sql"; $P -d kc -f "$TMP/reg.sql"; $P -d kc -f "$SOVOLTA"
ok "$(diff <(objetos kr) <(objetos kc) | grep -E '^[<>] CREATE' | tr -s ' ')" "> CREATE FUNCTION pts_hml.diagnostico_central_pts(p_desde timestamp with time zone DEFAULT NULL::timestamp with time zone, p_tarefa text DEFAULT NULL::text) RETURNS jsonb" "H26  volta só do conciliador: o C-8 completo fica como se instalado sozinho; sobra só o diagnóstico"
for f in "$TMP/regv.sql" "$TMP/d1v.sql" "$VOLTA" "$VOLTA"; do $P -d kc -f "$f"; done; ok "$(estado kc)" "$antes" "H27  voltas na ordem do roteiro: o banco fica igual ao de antes de tudo (pg_dump igual)"
if $P -d kr -f "$S" >/dev/null 2>"$TMP/e"; then r=aplicou; else r=$(grep -o 'já existe neste banco' "$TMP/e"); fi; ok "$r" "já existe neste banco" "H28  conciliador por cima do C-8 completo: recusa inteira"
# A-6: linha travada e transação só leitura
sim() { ( PGOPTIONS="$PGOPTIONS -c default_transaction_read_only=on" $P -d "$1" -Atc "select pts_hml.c8_conciliar(lab.tk('PIL02X'))->>'status'" 2>&1 | grep -oE '^[0-9]+$|read-only transaction' ); }
trava() { $P -d "$1" -Atc "begin; select pts_hml.c8_conciliar(lab.tk('PIL02X'))->>'status'; select pg_sleep(1); commit" >/dev/null & local p=$!; sleep 0.4
  $P -d "$1" -Atc "select 'livre' from pts_hml.tarefas where id = lab.tk('PIL02X') for update nowait" 2>&1 | grep -oE 'livre|could not obtain lock'; wait $p; }
espera() { $P -d "$1" -Atc "begin; select 1 from pts_hml.tarefas where id = lab.tk('PIL02X') for update; select pg_sleep(1); commit" >/dev/null & local p=$!; sleep 0.4
  $P -d "$1" -Atc "set lock_timeout = '200ms'; select pts_hml.c8_conciliar(lab.tk('PIL02X'))->>'status'" 2>&1 | grep -oE '^[0-9]+$|lock timeout'; wait $p; }
for b in ant dep; do novo "z$b" $b; $P -d "z$b" -c "select lab.ligar()" >/dev/null; done
ok "$(sim zant)/$(trava zant)/$(espera zant)" "read-only transaction/could not obtain lock/lock timeout" "H31  antes: a simulação falha em transação só leitura, trava a linha e espera quem a trava"
ok "$(sim zdep)/$(trava zdep)/$(espera zdep)" "200/livre/200" "H32  depois: roda em transação só leitura, não trava e não espera"

echo "== pinos do HML (ORD-20261224-AQTCYZ6M): a mesma base com os dois corpos que o HML tem, sem os comentários"
variante() { python3 -I "$T/variante_hml.py" "$C" "$1"; }
variante sql >"$TMP/variante.sql"; variante tabela >"$TMP/variante.txt"
$P -d base -f "$T/60_troca.sql"
novo hml; $P -d hml -f "$TMP/variante.sql"; g $PINOS protocolo/c8-conciliacao/sql/c8_conciliacao.sql >"$TMP/pinos0.sql"; g $PINOS protocolo/c8-conciliacao/sql/conferir_antes.sql >"$TMP/conferir1.sql"
MOTOR='base: função pts_hml.motor_ciclo()'; TRANS='base: função pts_hml.transicao_ok(text,text)'
lidos() { $P -d "$1" -Atc "select n || '|' || md5(p.prosrc) || '|' || length(p.prosrc) from unnest(array['pts_hml.motor_ciclo()','pts_hml.transicao_ok(text,text)']) n join pg_proc p on p.oid = n::regprocedure order by n"; }
attrs() { $P -d "$1" -Atc "select md5(string_agg((to_jsonb(p) - 'prosrc' - 'oid')::text, '' order by p.oid::regprocedure::text)) from pg_proc p where pronamespace = 'pts_hml'::regnamespace"; }
instala() { if $P -d "$1" -f "${2:-$S}" >/dev/null 2>"$TMP/e"; then echo instalou; else grep -o 'a base não é a conferida' "$TMP/e" || echo outro erro; fi; }
linhas() { $P -d "$1" -At -f "$D/sql/conferir_antes.sql" | grep -c "$2" || true; }
ok "$(lidos hml)" "$(cat "$TMP/variante.txt")" "J01  reconstrução exata: no Postgres, md5 e tamanho dos dois corpos são os lidos no HML (4947 e 638)"
diff <(objetos base) <(objetos hml) >"$TMP/dif" || true
ok "$(grep -c '^<' "$TMP/dif")/$(grep '^<' "$TMP/dif" | grep -vc -- '--' || true)/$(grep -c '^>' "$TMP/dif")/$(attrs hml)" "6/0/2/$(attrs base)" "J02  da base para a do HML mudam só as 6 linhas com comentário (4 saem, 2 perdem o sufixo); atributos, dono e permissões iguais"
ok "$(sha256sum <"$TMP/pinos0.sql" | cut -c1-64)/$(conf hml "$TMP/conferir1.sql")/$(instala hml "$TMP/pinos0.sql")" "22e1e096aab40c4fb4a1b873083be0cb3fee44ff4dde7d72f89edee2053e1aff/$MOTOR;$TRANS/a base não é a conferida" "J03  antes (e49ba2b): a conferência dá false só nesses dois pinos, como no HML, e a instalação recusa"
ok "$(conf hml)/$(linhas hml '|t|')/$(linhas hml 'corpo do HML')/$(linhas base 'corpo do HML')" "/45/2/0" "J04  depois: o preflight dá as 45 linhas certas na base do HML, e a coluna lido diz qual corpo achou"
hantes=$(estado hml); novo ht hml; $P -d ht -f "$S"; diff <(objetos hml) <(objetos ht) >"$TMP/dif" || true
ok "$(grep -c '^<' "$TMP/dif" || true)/$(grep -cE '^> CREATE ' "$TMP/dif")/$($P -d ht -Atc "select pts_hml.c8_conciliar(lab.tk('PIL02X'), true)->>'status'")" "0/4/409" "J05  na base do HML: instalar só acrescenta as quatro funções, e nasce desligado"
novo hvt ht; $P -d hvt -f "$VOLTA"; ok "$(estado hvt)" "$hantes" "J06  na base do HML: a volta devolve o banco ao estado de antes (pg_dump igual)"
r=; for f in motor_ciclo transicao_ok; do novo "so_$f"; variante $f | $P -d "so_$f"; r="$r$(lidos "so_$f" | grep -cxFf "$TMP/variante.txt")/$(conf "so_$f")/$(instala "so_$f") "; done
ok "$r" "1//instalou 1//instalou " "J07  só um dos dois corpos trocado: cada função é conferida por si, e a instalação aceita"
novo hw ht; $P -d hw -c "select lab.ligar()" >/dev/null; $P -d hw -c "select lab.gr('PIL02X')" >/dev/null; $P -d hw -f "$VOLTA"
ok "$($P -d hw -Atc "select lab.est('PIL02X') || lab.cadeia('PIL02X')")/$(lidos hw)" "executada:5true/$(cat "$TMP/variante.txt")" "J08  na base do HML: gravar e depois voltar; o registro fica, a cadeia é íntegra e os dois corpos não mudam"
novo hc ht; ok "$(duas hc)" "201/nada a conciliar/executada:4" "J09  na base do HML: duas ao mesmo tempo, uma grava e a outra não duplica"
echo "-- as 8 bases divergentes do A-3, agora sobre a base do HML"
divergentes hml hb J1
echo "-- o que os pinos novos NÃO aceitam"
cat >"$TMP/neg" <<B
hml|motor: uma condição funcional trocada no corpo do HML|$MOTOR|select lab.troca('pts_hml.motor_ciclo()', 'ag.modo <> ''manual''', 'true')
hml|transição: um estado a mais no corpo do HML|$TRANS|select lab.troca('pts_hml.transicao_ok(text,text)', '''em_teste'')', '''em_teste'',''criada'')')
hml|motor: corpo do HML com um comentário novo (hash desconhecido, nada é normalizado)|$MOTOR|select lab.troca('pts_hml.motor_ciclo()', E'\nbegin\n', E'\nbegin -- x\n')
hml|transição: corpo do HML com um espaço a mais no fim (hash desconhecido)|$TRANS|select lab.troca('pts_hml.transicao_ok(text,text)', null, ' ')
base|motor: corpo do contrato com um comentário a mais (hash desconhecido)|$MOTOR|select lab.troca('pts_hml.motor_ciclo()', null, E'-- x\n')
hml|motor: corpo do HML, sem SECURITY DEFINER|$MOTOR|alter function pts_hml.motor_ciclo() security invoker
hml|motor: corpo do HML, outro search_path|$MOTOR|alter function pts_hml.motor_ciclo() set search_path = public
hml|transição: corpo do HML, volátil em vez de imutável|$TRANS|alter function pts_hml.transicao_ok(text,text) volatile
hml|transição: corpo do HML, sem search_path|$TRANS|alter function pts_hml.transicao_ok(text,text) reset search_path
hml|transição com o corpo do motor (o pino vale só para a sua função)|$TRANS|select lab.troca('pts_hml.transicao_ok(text,text)', (select prosrc from pg_proc where oid = 'pts_hml.transicao_ok(text,text)'::regprocedure), (select prosrc from pg_proc where oid = 'pts_hml.motor_ciclo()'::regprocedure))
hml|outra função conferida, só com um comentário a mais (não tem segundo pino)|base: função pts_hml.cfg(text)|select lab.troca('pts_hml.cfg(text)', null, E'\n-- x\n')
B
n=20; while IFS='|' read -r modelo nome item sql; do n=$((n+1)); novo "ng$n" "$modelo"; $P -d "ng$n" -c "set check_function_bodies = off" -c "$sql" >/dev/null
  ok "$(instala "ng$n")/$(conf "ng$n")" "a base não é a conferida/$item" "J$n  $nome: a conferência aponta e a instalação recusa inteira"; done <"$TMP/neg"; ok "$n" 31 "J32  os 11 casos rodaram"
[ "${1:-}" = --sem-mutacoes ] || {
i=0; while IFS='|' read -r x y; do i=$((i+1)); python3 - "$S" "$TMP/pm$i.sql" "$x" "$y" <<'PY'
import sys; a,b,x,y=sys.argv[1:]; s=open(a).read(); assert s.count(x)==1, x; open(b,"w").write(s.replace(x,y))
PY
  k=; for ((j=21; j<=31; j++)); do [ "$(instala "ng$j" "$TMP/pm$i.sql")" = instalou ] && { k="$k J$j"; $P -d "ng$j" -f "$VOLTA"; }; done
  ok "$([ -n "$k" ] && echo pega)" pega "J4$i  contraprova: com a conferência estragada ($y), passariam:$k"
done <<'B'
(m = md5_lab or m = md5_hml) and a = atrib_lab|m = md5_lab and a = atrib_lab or m = md5_hml
(m = md5_lab or m = md5_hml) and a = atrib_lab|(m = md5_lab or md5_hml is not null) and a = atrib_lab
(m = md5_lab or m = md5_hml) and a = atrib_lab|(m = md5_lab or m in (select h.md5_hml from hml h)) and a = atrib_lab
B
ok "$i" 3 "J44  as 3 contraprovas rodaram"; }
echo "-- a regressão da gravação e da retenção na base do HML"
novo ha ht; novo hd ht
ok "$(a1 ha)" "gravar_nulo=200/atribuida:3 revisor_nulo=422/atribuida:2" "J51  A-1 na base do HML: NULL só simula e não dispensa o aceite"
ok "$(a26 hd)" "a2=201/acionados:0 a4=422/atribuida:2" "J52  A-2 e A-4 na base do HML, com o motor do HML: nada é acionado; outro repositório é recusado"
novo hx ht; $P -d hx -f "$T/20_testes.sql" 2>&1 | grep -E "^(OK|FALHA)|ERROR" | grep -v "falha plantada" >"$TMP/saidah" || true; grep -v '^OK' "$TMP/saidah" || true
ok "$(grep -c '^OK' "$TMP/saidah")/$(grep -vc '^OK' "$TMP/saidah" || true)" "$(grep -c "lab.ok('" "$T/20_testes.sql")/0" "J53  todos os testes de regra, prova, autoria, travas e retenção (os da lista abaixo) passam também na base do HML"

echo "== regra, prova, autoria e travas"
novo x t; $P -d x -f "$T/20_testes.sql" 2>&1 | grep -E "^(OK|FALHA)|ERROR" | grep -v "falha plantada" | tee "$TMP/saida"; grep -q '^FALHA' "$TMP/saida" && falhas=1
N=$(grep -c "lab.ok('" "$T/20_testes.sql"); ok "$(grep -c '^OK' "$TMP/saida")" "$N" "T00  os $N testes rodaram"
echo "== parecer, com a leitura do D4 (${D4:0:7}) presente"
{ g $D4 autonomia-d4/sql/d4_central_seguro.sql | sed -n '/^create or replace function pts_hml.d4_repos_do_projeto/,/\$\$;/p'; g $D4 decisao-segura-d4/sql/d4_decisao_segura.sql | sed -n '/^create or replace function pts_hml.d4_conteudo_central/,/^end \$\$;/p'; } >"$TMP/d4.sql"
novo q t; $P -d q -f "$TMP/d4.sql"; $P -d q -f "$T/30_parecer.sql" | tee "$TMP/par"; grep -q '^FALHA' "$TMP/par" && falhas=1; ok "$(grep -c '^OK' "$TMP/par")" 5 "Q00  os 5 testes rodaram"

[ "${1:-}" = --sem-mutacoes ] || {
echo "== contraprovas: cada regra do conciliador estragada de propósito tem de ser pega"
mut() { python3 - "$S" "$TMP/$1.sql" "$2" "$3" <<'PY' || { echo "FALHA $1 trecho não encontrado uma única vez: $2"; return; }
import sys; a,b,x,y=sys.argv[1:]; s=open(a).read(); assert s.count(x)==1; open(b,"w").write(s.replace(x,y))
PY
  $P -d "$1" -f "$TMP/$1.sql"
  if [[ "$2" = *"for update"* ]]; then r=$(duas "$1"); if [ "$r" = "201/nada a conciliar/executada:4" ]; then echo "FALHA $1 passou despercebida: $2"; else echo "OK    $1 pega por: I09 ($r)"; fi; return; fi
  if $P -d "$1" -f "$T/20_testes.sql" >"$TMP/$1.out" 2>&1 && ! grep -q '^FALHA' "$TMP/$1.out"; then echo "FALHA $1 passou despercebida: $2"
  else echo "OK    $1 pega por: $(grep -oE '^FALHA [A-Z0-9]+' "$TMP/$1.out" | cut -d' ' -f2 | paste -sd, || true) $(grep -v 'falha plantada' "$TMP/$1.out" | grep -m1 -o 'ERROR.*' | cut -c1-90 || true)"; fi; }
M=(
"(pts_hml.cfg('c8_estados_central')) is distinct from 'true'::jsonb" "false"
"(pts_hml.cfg('c8_estados_central')) is distinct from 'true'::jsonb" "(pts_hml.cfg('c8_estados_central')) #>> '{}' is distinct from 'true'"
"x->>'codigo' = 'conclusao_sem_transicao'" "x->>'codigo' in ('conclusao_sem_transicao','conclusao_sem_nota','conclusao_sem_evidencia')"
"when t.estado = 'criada' then" "when false then"
"when duvida is not null then" "when false then"
"when o.para <> t.executor then" "when false then"
"when v_em is null then" "when false then"
"when o.selo is distinct from pts_hml._selo_ordem(o) then" "when false then"
"when quebras > 0 then" "when false then"
"when proprias <> 2 then" "when proprias < 1 then"
"and a.por = v_em" ""
"when t.bloqueio is not null then" "when false then"
"when t.permissao_expira < now() then" "when false then"
"when acorda is not null and p_acorda_revisor is not true then" "when false then"
"acorda is not null and p_acorda_revisor is not true then" "acorda is not null then"
"in (t.revisor, pts_hml.cfg('agente_auditoria') #>> '{}')" "in (t.revisor)"
"and a.ativo and a.modo <> 'manual'" "and a.ativo"
"where id = p_tarefa for update;   -- uma" "where id = p_tarefa;   -- uma"
"elsif f#>>'{fato,ordem}' <> o.ordem_id" "elsif f#>>'{fato,ordem}' = o.ordem_id"
"if f ? 'erro' or f->'fato' is null then" "if false then"
"array['em_execucao', 'executada'] else" "array['em_execucao', 'executada', 'em_teste'] else"
"if (r->>'status') is distinct from '201' then" "if false then"
"if p_gravar is not true then" "if false then"
"' sha256 ' || (it#>>'{central,fase_hash}')" "' sha256 ' || md5(it#>>'{central,fase_hash}')"
"'move_estado', x.tipo = 'executar'" "'move_estado', true"
"c8_conciliar(text, boolean, boolean) from public, anon, authenticated, service_role" "c8_conciliar(text, boolean, boolean) from anon"
"if p_gravar is not true then" "if not p_gravar then"
"and p_acorda_revisor is not true then" "and not p_acorda_revisor then"
"  if p_gravar is true then" "  if true then"
"  if p_acorda_revisor is not true then" "  if false then"
"  if p_acorda_revisor is not true then" "  if not p_acorda_revisor then"
"  if p_acorda_revisor is not true then" "  if true then"
" and c.xmin::text = (pg_current_xact_id()::text::numeric % 4294967296)::bigint::text" ""
"when aut is null then" "when false then"
"when ent[1] <> aut then" "when false then"
"when ent[1] <> aut then" "when lower(ent[1]) <> lower(aut) then"
"jsonb_typeof(pts_hml.cfg('c8_repos_autorizados') -> o.ordem_id) = 'string'" "true"
"-> o.ordem_id) = 'string' then pts_hml.cfg('c8_repos_autorizados') ->> o.ordem_id end" "-> o.ordem_id) = 'string' then pts_hml.cfg('c8_repos_autorizados') ->> o.ordem_id else 'rf-sistemas/solutions-estudio' end"
"when exists (select 1 from jsonb_path_query" "when false and exists (select 1 from jsonb_path_query"
"split_part(x #>> '{}', '#', 1)" "(x #>> '{}')"
"' (autorizado para a ordem), ramo '" "', ramo '"
"c8_ler(text, text) from public, anon, authenticated, service_role" "c8_ler(text, text) from anon"
)
n=$((${#M[@]} / 2)); for ((i=1; i<=n; i++)); do novo "m$i"; done   # os clones são feitos em série
for ((i=1; i<=n; i++)); do mut "m$i" "${M[2*i-2]}" "${M[2*i-1]}" >"$TMP/m$i.res" 2>&1 & ((i % 4)) || wait; done; wait
for ((i=1; i<=n; i++)); do cat "$TMP/m$i.res"; done | tee "$TMP/muts"
ok "$(grep -c '^OK' "$TMP/muts")" "$n" "M00  as $n contraprovas foram pegas"; }
[ $falhas = 0 ] && echo "TUDO OK" || { echo "HÁ FALHAS"; exit 1; }
