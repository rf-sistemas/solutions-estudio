#!/bin/bash
# C-8 conciliação: testes num Postgres 16 DESCARTÁVEL (só socket local, sem rede, dados fictícios). Nunca aponta para banco real.
# Contrato: supabase/ do commit 0011b75 (base registrada do HML) + eventos v0.2 e despertar v0.3, que já estão no HML.
# Uso, na raiz do repositório: bash protocolo/c8-conciliacao/testes/rodar.sh
set -euo pipefail
CONTRATO=0011b750426117e8fdf6094fd6c98f7a53f64ac9; V02=3ff0307; V03=e085645aade95c904f573e3e745fecafbda7ba8b; D4=4b4bd02e188095ebf4d10ebffb886605013fd83e; AUDITADO=95919664328c3acd8537ffce98e9d410b56063f3
T=$(cd "$(dirname "$0")" && pwd); D=$(dirname "$T"); R=$(git -C "$T" rev-parse --show-toplevel); PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}; S="$D/sql/c8_conciliacao.sql"; VOLTA="$D/sql/c8_conciliacao_volta.sql"
for c in $CONTRATO $V03 $D4 $AUDITADO; do git -C "$R" cat-file -e "$c^{commit}" 2>/dev/null || git -C "$R" fetch -q origin "$c"; done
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

[ "${1:-}" = --md5 ] && { $P -d base -Atc "select string_agg(format('  (%L, %L)', n, md5(p.prosrc)), E',\\n' order by n) from unnest(array['pts_hml.registrar_evento(text,text,integer,text,timestamptz,jsonb,text)','pts_hml._gravar(text,text,jsonb,text,text,timestamptz,text)','pts_hml.tarefa_protegida()','pts_hml.evento_coerente()','pts_hml.conferir_cadeia(text)','pts_hml._fase_hash()','pts_hml._selo_ordem(pts_hml.ordens)','pts_hml.caixa_substitui()']) n join pg_proc p on p.oid = n::regprocedure"; exit 0; }
echo "== montagem, instalação inerte, simulação e volta"
bash "$D/sql/montar.sh" >"$TMP/montado.sql"; ok "$(sha256sum <"$TMP/montado.sql")" "$(sha256sum <"$S")" "I01  o SQL é a montagem exata das fontes fixadas (PIL-02 0b8578a, regra b299beb)"
ok "$($P -d base -At -f "$D/sql/conferir_antes.sql" | awk -F'|' '{print $2}' | sort | uniq -c | tr -s ' ')" " 14 t" "I00  a conferência prévia, só leitura, dá tudo certo na base do laboratório"
antes=$(estado base); novo t; $P -d t -f "$S"
diff <(objetos base) <(objetos t) >"$TMP/dif" || true
ok "$(grep -c '^<' "$TMP/dif" || true)/$(grep -cE '^> CREATE ' "$TMP/dif")/$(grep -cE '^> CREATE FUNCTION pts_hml.(c8_conciliar|d1_fato_estado|diagnostico_central_pts)\(' "$TMP/dif")" "0/3/3" "I02  instalar só acrescenta as três funções; nada existente muda"
novo v t; $P -d v -f "$VOLTA"; ok "$antes" "$(estado v)" "I03  a volta devolve o banco ao estado de antes (pg_dump igual)"
if $P -d t -f "$S" >/dev/null 2>"$TMP/e"; then r=aplicou; else r=$(grep -o 'já existe neste banco' "$TMP/e"); fi; ok "$r" "já existe neste banco" "I04  instalar por cima de função existente: recusa inteira"
novo l; $P -d l -c "insert into pts_hml.config values ('c8_estados_central','true')"
if $P -d l -f "$S" >/dev/null 2>"$TMP/e"; then r=aplicou; else r=$(grep -o 'nascer desligada' "$TMP/e"); fi; ok "$r" "nascer desligada" "I05  chave já ligada: recusa inteira"
novo s t; $P -d s -c "insert into pts_hml.config values ('c8_estados_central','true')"; com=$(estado s)
$P -d s -Atc "select pts_hml.c8_conciliar(id) from pts_hml.tarefas" >"$TMP/sim"; ok "$com/$(grep -c '"simulacao": true' "$TMP/sim" | sed 's/^[1-9][0-9]*$/sim/')" "$(estado s)/sim" "I06  simular todas as tarefas não muda um dado do banco"
novo u t; $P -d u -c "create function pts_hml.usa() returns jsonb language sql as 'select pts_hml.d1_fato_estado(''x'',''executada'')'"; com=$(estado u)
if $P -d u -f "$VOLTA" >/dev/null 2>"$TMP/e"; then r=voltou; else r=$(grep -o 'em uso por' "$TMP/e"); fi; ok "$r/$com" "em uso por/$(estado u)" "I07  volta com a regra em uso por outra peça: para sem mudar nada"
novo w t; $P -d w -c "insert into pts_hml.config values ('c8_estados_central','true')"; $P -d w -c "select lab.gr('PIL02X')" >/dev/null; $P -d w -f "$VOLTA"
ok "$($P -d w -Atc "select lab.est('PIL02X') || lab.cadeia('PIL02X') || (to_regprocedure('pts_hml.c8_conciliar(text,boolean,boolean)') is null)")" "executada:5truetrue" "I08  volta depois de usar: o registro fica, com a cadeia íntegra"
duas() { # banco: duas chamadas ao mesmo tempo, a primeira segura a transação por 1 s
  $P -d "$1" -c "insert into pts_hml.config values ('c8_estados_central','true') on conflict (chave) do update set valor = 'true'"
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
"where id = p_tarefa for update;" "where id = p_tarefa;"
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
)
n=$((${#M[@]} / 2)); for ((i=1; i<=n; i++)); do novo "m$i"; done   # os clones são feitos em série
for ((i=1; i<=n; i++)); do mut "m$i" "${M[2*i-2]}" "${M[2*i-1]}" >"$TMP/m$i.res" 2>&1 & ((i % 4)) || wait; done; wait
for ((i=1; i<=n; i++)); do cat "$TMP/m$i.res"; done | tee "$TMP/muts"
ok "$(grep -c '^OK' "$TMP/muts")" "$n" "M00  as $n contraprovas foram pegas"; }
[ $falhas = 0 ] && echo "TUDO OK" || { echo "HÁ FALHAS"; exit 1; }
