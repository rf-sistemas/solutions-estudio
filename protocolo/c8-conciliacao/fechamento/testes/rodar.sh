#!/bin/bash
# C-8 focal: testes num Postgres 16 DESCARTÁVEL (só socket local, sem rede, dados fictícios). Nunca aponta para banco real.
# A base é a do rodar.sh do C-8 (contrato 0011b75 + eventos v0.2 + despertar v0.3), com os dois corpos do HML e o C-8 de 04cb4fb instalado.
# Uso, na raiz do repositório: bash protocolo/c8-conciliacao/fechamento/testes/rodar.sh [--sem-mutacoes]
set -euo pipefail
CONTRATO=0011b750426117e8fdf6094fd6c98f7a53f64ac9; V02=3ff0307; V03=e085645aade95c904f573e3e745fecafbda7ba8b
T=$(cd "$(dirname "$0")" && pwd); D=$(dirname "$T"); C8=$(dirname "$D"); R=$(git -C "$T" rev-parse --show-toplevel); PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}; S="$D/sql/c8_fechamento.sql"; VOLTA="$D/sql/c8_fechamento_volta.sql"
for c in $CONTRATO $V03; do git -C "$R" cat-file -e "$c^{commit}" 2>/dev/null || git -C "$R" fetch -q origin "$c"; done
git -C "$R" cat-file -e "$V02^{commit}" 2>/dev/null || git -C "$R" fetch -q origin claude/d1-eventos-estudio
TMP=$(mktemp -d); chmod 755 "$TMP"; mkdir "$TMP/c" "$TMP/pg"; git -C "$R" archive "$CONTRATO" supabase | tar -x -C "$TMP/c"
if [ "$(id -u)" = 0 ]; then chown postgres "$TMP/pg"; pg() { su postgres -c "$1"; }; U=postgres; else pg() { bash -c "$1"; }; U=$(id -un); fi
trap 'pg "$PGBIN/pg_ctl -D $TMP/pg/d stop -m immediate" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
pg "$PGBIN/initdb -D $TMP/pg/d -A trust -U $U >/dev/null && $PGBIN/pg_ctl -D $TMP/pg/d -o '-k $TMP/pg -c listen_addresses= -c fsync=off' -l $TMP/pg/log -w start >/dev/null"
export PGOPTIONS='-c client_min_messages=warning'; P="psql -X -q -v ON_ERROR_STOP=1 -h $TMP/pg -U $U"; C="$TMP/c/supabase"; g() { git -C "$R" show "$1:$2"; }
$P -d postgres -c 'create database base'; $P -d base -f "$C/testes/janela2/apoio/00_stubs_supabase.sql" >/dev/null
for f in $(grep -E '^pts_hml' "$C/ORDEM.txt") pts_hml_janela2_g1eb1t.sql; do sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "$C/$f" | $P -d base >/dev/null 2>"$TMP/err" || { echo "erro no contrato: $f"; head -3 "$TMP/err"; exit 1; }; done
$P -d base -f "$C/testes/janela2/apoio/05_fixtures.sql" >/dev/null
for x in prova_eventos_p0 prova_eventos_v02; do g $V02 supabase/prova/$x.sql | $P -d base >/dev/null; done; g $V03 protocolo/despertar-joana/sql/despertar_joana_v03.sql | $P -d base >/dev/null
$P -d base -f "$C8/testes/10_laboratorio.sql" >/dev/null; python3 -I "$C8/testes/variante_hml.py" "$C" sql | $P -d base; bash "$T/nativa.sh" | $P -d base >/dev/null; $P -d base -f "$T/10_casos.sql" >/dev/null
falhas=0; ok() { if [ "$1" = "$2" ]; then echo "OK    $3"; else echo "FALHA $3  [$1] [$2]"; falhas=1; fi; }
novo() { $P -d postgres -c "create database $1 template ${2:-base}"; }
estado() { "$PGBIN/pg_dump" -h "$TMP/pg" -U "$U" "$1" | grep -vE '^\\(un)?restrict|^SELECT pg_catalog.setval' | sha256sum | cut -c1-64; }
objetos() { "$PGBIN/pg_dump" -s -h "$TMP/pg" -U "$U" "$1" | grep -vE '^\\(un)?restrict'; }
tenta() { if $P -d "$1" -f "$2" >/dev/null 2>"$TMP/e"; then echo aplicou; else grep -oE 'já instalado|não é o de 04cb4fb|a chave c8_focal já existe|nativa não está instalada|em uso por|não é este delta' "$TMP/e" | head -1; fi; }
echo "== base do HML simulada, com o C-8 de 04cb4fb e a nativa, em PostgreSQL $($P -d base -Atc 'show server_version')"
novo c8; $P -d c8 -f "$C8/sql/c8_conciliacao.sql"; antes=$(estado c8); novo t c8; $P -d t -f "$S"
echo "== montagem, instalação inerte e volta"
ok "$(cd "$C8" && sha256sum -c SHA256SUMS 2>/dev/null | grep -vc ': OK' || true)/$(python3 -I "$D/sql/montar.py" --conferir && echo igual)" "0/igual" "I01  o C-8 auditado está intacto (19 arquivos), e os dois SQL são a montagem exata a partir dele"
diff <(objetos c8) <(objetos t) >"$TMP/dif" || true
ok "$(grep -E '^[<>] (CREATE|GRANT|REVOKE|ALTER)' "$TMP/dif" | sed -E 's/\(.*//' | sort | uniq -c | tr -s ' ' | paste -sd'|')/$(diff <($P -d c8 -Atc 'select chave, valor from pts_hml.config order by 1') <($P -d t -Atc 'select chave, valor from pts_hml.config order by 1') | wc -l)" \
   " 1 > ALTER FUNCTION pts_hml.c8_foco| 1 > ALTER FUNCTION pts_hml.c8_parecer| 1 > CREATE FUNCTION pts_hml.c8_foco| 1 > CREATE FUNCTION pts_hml.c8_parecer| 1 > REVOKE ALL ON FUNCTION pts_hml.c8_foco| 1 > REVOKE ALL ON FUNCTION pts_hml.c8_parecer/0" "I02  instalar cria só duas funções; nenhuma tabela, gatilho, permissão ou chave muda"
ok "$($P -d c8 -Atc "$(printf %s "select string_agg(p.oid::regprocedure::text||md5(p.prosrc),',' order by 1) from pg_proc p where pronamespace='pts_hml'::regnamespace and proname not in ('c8_conciliar','d1_fato_estado')")")" "$($P -d t -Atc "select string_agg(p.oid::regprocedure::text||md5(p.prosrc),',' order by 1) from pg_proc p where pronamespace='pts_hml'::regnamespace and proname not in ('c8_conciliar','d1_fato_estado','c8_foco','c8_parecer')")" "I03  das funções existentes, só c8_conciliar e d1_fato_estado mudam de corpo"
novo v t; $P -d v -f "$VOLTA"; ok "$(estado v)" "$antes" "I04  a volta devolve o banco ao C-8 de antes (pg_dump igual)"
ok "$(tenta t "$S")" "já instalado" "I05  instalar duas vezes: recusa"
novo x1 c8; $P -d x1 -c "create or replace function pts_hml.c8_ler(p_tarefa text, p_para text default null) returns jsonb language sql stable as 'select null::jsonb'" -c "alter function pts_hml.c8_conciliar(text,boolean,boolean) security definer"; com=$(estado x1); ok "$(tenta x1 "$S")/$(estado x1)" "não é o de 04cb4fb/$com" "I06  C-8 instalado com atributo diferente: recusa, sem mudar nada"
ok "$(tenta base "$S")" "não é o de 04cb4fb" "I07  sem o C-8 instalado: recusa"
novo x2 c8; $P -d x2 -c "insert into pts_hml.config values ('c8_focal','{}')"; ok "$(tenta x2 "$S")" "a chave c8_focal já existe" "I08  chave já gravada: recusa, para nascer desligada"
com=$(estado t); ok "$(tenta t "$C8/sql/c8_conciliacao_volta.sql")/$(estado t)" "em uso por/$com" "I09  volta do C-8 antes da volta deste delta: recusa, sem mudar nada"
ok "$(tenta c8 "$VOLTA")" "não é este delta" "I10  volta sem o delta instalado: recusa"
$P -d v -f "$C8/sql/c8_conciliacao_volta.sql"; ok "$(estado v)" "$(estado base)" "I11  as duas voltas na ordem: banco como antes de tudo (pg_dump igual)"
novo u t; $P -d u -c "select lab.focar('NATIVO','a')" >/dev/null; $P -d u -c "select lab.gr('NATIVO')" >/dev/null; $P -d u -f "$VOLTA"; ok "$($P -d u -Atc "select lab.est('NATIVO')||lab.cadeia('NATIVO')||(pts_hml.cfg('c8_focal') is null)")" "executada:6truetrue" "I12  volta depois de usar: o registro fica, com a cadeia íntegra, e a autorização sai"
novo c t; $P -d c -c "select lab.focar('SIMULT','a')" >/dev/null
$P -d c -Atc "begin; select lab.gr('SIMULT')->>'status'; select pg_sleep(1); commit" >"$TMP/c1" & p=$!; sleep 0.4; $P -d c -Atc "select lab.gr('SIMULT')->>'motivo'" >"$TMP/c2"; wait $p
ok "$(head -1 "$TMP/c1")/$(cut -c1-16 "$TMP/c2")/$($P -d c -Atc "select lab.est('SIMULT')")" "201/nada a conciliar/executada:4" "I13  duas ao mesmo tempo: uma grava, a outra não duplica"
conf() { { echo 'begin read only;'; cat "$2"; echo 'commit;'; } | $P -d "$1" -At | awk -F'|' '$2 != "t" {print $1}' | cut -d: -f1 | sort | uniq -c | tr -s ' ' | paste -sd'|'; }
ok "$(conf c8 "$D/sql/conferir_fechamento.sql")/$(conf t "$D/sql/conferir_fechamento.sql")/$(conf base "$D/sql/conferir_fechamento.sql")" " 2 depois/ 2 antes/ 2 antes| 2 depois" "I14  a conferência roda em transação só leitura e distingue antes, depois e sem o C-8"
ok "$(conf t "$C8/sql/conferir_antes.sql")" " 4 instalação" "I15  as 39 linhas base: e agente: do preflight do C-8 seguem certas com o delta instalado"
echo "== regressão: os testes originais do C-8 com este delta instalado"
novo r1 t; $P -d r1 -f "$C8/testes/20_testes.sql" 2>&1 | grep -E "^(OK|FALHA)|ERROR" | grep -v "falha plantada" >"$TMP/r1" || true
ok "$(grep -c '^OK' "$TMP/r1")/$(grep -vc '^OK' "$TMP/r1" || true)" "$(grep -c "lab.ok('" "$C8/testes/20_testes.sql")/0" "G00  todos os testes originais de regra, prova, autoria, travas e retenção passam sem mudança"; grep -v '^OK' "$TMP/r1" || true
echo "== fechamento focal"
focal() { $P -d "$1" -f "$T/20_focal.sql" 2>&1 | grep -E "^(OK|FALHA)|ERROR" | grep -v "falha plantada" || true; }
novo f t; focal f | tee "$TMP/f"; grep -qE '^FALHA|ERROR' "$TMP/f" && falhas=1; N=$(($(grep -c "lab.ok('" "$T/20_focal.sql") + 7)); ok "$(grep -c '^OK' "$TMP/f")" "$N" "T00  os $N testes rodaram"   # A01 a A08 saem de uma linha só
[ "${1:-}" = --sem-mutacoes ] || {
echo "== contraprovas: cada regra nova estragada de propósito tem de ser pega"
mapfile -t M <"$T/mutacoes.txt"; n=${#M[@]}; for ((i=1; i<=n; i++)); do novo "m$i" c8; done
mut() { python3 -I - "$S" "$TMP/m$1.sql" "${M[$1-1]}" <<'PY' || { echo "FALHA m$1 trecho não encontrado uma única vez: ${M[$1-1]}"; return; }
import sys; a, b, l = sys.argv[1:]; x, y = l.split(" ==> ") if " ==> " in l else (l.removesuffix(" ==>"), ""); s = open(a).read(); assert s.count(x) == 1, (s.count(x), x); open(b, "w").write(s.replace(x, y))
PY
  $P -d "m$1" -f "$TMP/m$1.sql" || { echo "FALHA m$1 não instalou"; return; }
  k=$(focal "m$1" | { grep -vE '^OK' || true; } | awk '{print $2}' | sort -u | paste -sd' '); [ -n "$k" ] && echo "OK    m$1 pega por: ${k:0:60}" || echo "FALHA m$1 passou despercebida: ${M[$1-1]:0:140}"; }
for ((i=1; i<=n; i++)); do mut $i >"$TMP/m$i.res" 2>&1 & ((i % 4)) || wait; done; wait
for ((i=1; i<=n; i++)); do cat "$TMP/m$i.res"; done | tee "$TMP/muts"; ok "$(grep -c '^OK' "$TMP/muts" || true)" "$n" "M00  as $n contraprovas foram pegas"; }
[ $falhas = 0 ] && echo "TUDO OK" || { echo "HÁ FALHAS"; exit 1; }
