#!/bin/bash
# PIL-02: testes num Postgres 16 DESCARTÁVEL (só socket local, sem rede, dados fictícios). Nunca aponta para banco real.
# Contrato: a cadeia SQL do commit fixo registrado como base do HML (ORD-20261219-9CZ5E1FS). Montagem no mesmo molde do rodar.sh da PIL-01.
# Uso, na raiz do repositório: bash protocolo/pil02-diagnostico-central-pts/testes/rodar.sh
set -euo pipefail
CONTRATO=0011b750426117e8fdf6094fd6c98f7a53f64ac9; PIL01=41b6d6c95e7279c749cb4eb15824f7a04ac7bb9e; V03=e085645aade95c904f573e3e745fecafbda7ba8b; V02=3ff0307
T=$(cd "$(dirname "$0")" && pwd); D=$(dirname "$T"); R=$(git -C "$T" rev-parse --show-toplevel); PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}; F=diagnostico_central_pts
for c in $CONTRATO $PIL01 $V03; do git -C "$R" cat-file -e "$c^{commit}" 2>/dev/null || git -C "$R" fetch -q origin "$c"; done
TMP=$(mktemp -d); chmod 755 "$TMP"; mkdir "$TMP/c" "$TMP/pg"; git -C "$R" archive "$CONTRATO" supabase | tar -x -C "$TMP/c"
if [ "$(id -u)" = 0 ]; then chown postgres "$TMP/pg"; pg() { su postgres -c "$1"; }; U=postgres; else pg() { bash -c "$1"; }; U=$(id -un); fi
trap 'pg "$PGBIN/pg_ctl -D $TMP/pg/d stop -m immediate" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
pg "$PGBIN/initdb -D $TMP/pg/d -A trust -U $U >/dev/null && $PGBIN/pg_ctl -D $TMP/pg/d -o '-k $TMP/pg -c listen_addresses= -c fsync=off' -l $TMP/pg/log -w start >/dev/null"
export PGOPTIONS='-c client_min_messages=warning'; P="psql -X -q -v ON_ERROR_STOP=1 -h $TMP/pg -U $U"; C="$TMP/c/supabase"
$P -d postgres -c 'create database base'
$P -d base -f "$C/testes/janela2/apoio/00_stubs_supabase.sql" >/dev/null
for f in $(grep -E '^pts_hml' "$C/ORDEM.txt") pts_hml_janela2_g1eb1t.sql; do
  sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "$C/$f" | $P -d base >/dev/null 2>"$TMP/err" || { echo "erro no contrato: $f"; head -3 "$TMP/err"; exit 1; }
done
$P -d base -f "$C/testes/janela2/apoio/05_fixtures.sql" >/dev/null
$P -d base -f "$T/10_ficticios.sql" >/dev/null
echo "== contrato $CONTRATO montado em PostgreSQL $($P -d base -Atc 'show server_version')"
estado() { "$PGBIN/pg_dump" -h "$TMP/pg" -U "$U" "$1" | grep -vE '^\\(un)?restrict' | sha256sum | cut -c1-64; }
falhas=0; ok() { if [ "$1" = "$2" ]; then echo "OK    $3"; else echo "FALHA $3"; falhas=1; fi; }
antes=$(estado base)
$P -d postgres -c 'create database t template base'; $P -d t -f "$D/$F.sql"; $P -d t -f "$D/$F.sql"
com=$(estado t); $P -d t -Atc "select pts_hml.$F(), pts_hml.$F(now() - interval '90 days')" >/dev/null
ok "$com" "$(estado t)" "L01  chamar a função não muda um byte do banco (pg_dump igual)"
$P -d postgres -c 'create database v template t'; $P -d v -f "$D/${F}_volta.sql"
ok "$antes" "$(estado v)" "V01  a volta devolve o banco ao estado de antes (pg_dump igual)"
$P -d postgres -c 'create database s template t' -c 'create database k template t'
$P -d s -f "$T/20_testes.sql" | tee "$TMP/saida"; grep -q '^FALHA' "$TMP/saida" && falhas=1
ok "$(grep -c '^OK' "$TMP/saida")" 30 "T00  os 30 testes SQL rodaram"
echo "== comparação com resumo_noite (${PIL01:0:7}) e despertar v0.3 (${V03:0:7}), só neste banco descartável"
g() { git -C "$R" show "$1:$2"; }
g $PIL01 protocolo/pil01-resumo-noite/resumo_noite.sql | $P -d k >/dev/null
git -C "$R" cat-file -e "$V02^{commit}" 2>/dev/null || git -C "$R" fetch -q origin claude/d1-eventos-estudio
g $V02 supabase/prova/prova_eventos_p0.sql | $P -d k >/dev/null; g $V02 supabase/prova/prova_eventos_v02.sql | $P -d k >/dev/null
g $V03 protocolo/despertar-joana/sql/despertar_joana_v03.sql | $P -d k >/dev/null
$P -d k -f "$T/30_comparacao.sql" | tee "$TMP/comp"; grep -q '^FALHA' "$TMP/comp" && falhas=1
ok "$(grep -c '^OK' "$TMP/comp")" 4 "K00  as 4 comparações rodaram"
echo "== contraprovas: cada regra estragada de propósito tem de ser pega"
mut() { # id, trecho original, trecho trocado
  python3 - "$D/$F.sql" "$TMP/$1.sql" "$2" "$3" <<'PY' || { echo "FALHA $1 trecho não encontrado uma única vez"; return; }
import sys; a,b,x,y=sys.argv[1:]; s=open(a).read(); assert s.count(x)==1; open(b,"w").write(s.replace(x,y))
PY
  $P -d "$1" -f "$TMP/$1.sql"
  if $P -d "$1" -f "$T/20_testes.sql" >"$TMP/$1.out" 2>&1 && ! grep -q '^FALHA' "$TMP/$1.out"; then echo "FALHA $1 passou despercebida: $2"
  else echo "OK    $1 pega por: $(grep -oE '^FALHA [A-Z0-9]+' "$TMP/$1.out" | cut -d' ' -f2 | paste -sd, || true)$(grep -m1 -o 'ERROR.*' "$TMP/$1.out" || true)"; fi; }
M=(
"o.tipo <> 'controle'" "true"
"o.criada_em >= desde or exists" "true or exists"
"coalesce(f.n_linhas, 0) = 1 as" "coalesce(f.n_linhas, 0) >= 1 as"
"commit=([0-9a-f]{40})" "commit=([0-9a-f]{39,40})"
"v.gravado_em >= f.fase_em" "true"
"n.estado not in ('cancelada','recusada')" "true"
"and coalesce(n.expira_em <= now(), false))) as superada" "and false)) as superada"
"n.id > f.id" "false"
"and not v.superada and not v.devolvida and" "and not v.superada and"
"v.estado = 'concluida' and v.n_commits > 1" "false"
"v.estado = 'impedida' and v.pts_estado is not null and not v.superada and not v.cita_depois" "false"
"v.tipo = 'executar' and v.aberta and v.pts_estado in ('executada','em_teste','aguardando_aprovacao','aprovada') and v.avancou_em >= v.criada_em" "v.tipo = 'executar' and v.aberta and v.pts_estado in ('executada','em_teste','aguardando_aprovacao','aprovada')"
"order by a.id desc limit 1" "order by a.id limit 1"
"'fase_hash', i.fase_hash" "'fase_hash', i.fase_hash || 'x'"
"stable security invoker" "volatile security definer"
"from public, anon, authenticated, service_role" "from anon"
)
n=$((${#M[@]} / 2)); for ((i=1; i<=n; i++)); do $P -d postgres -c "create database m$i template base"; done   # os clones são feitos em série
for ((i=1; i<=n; i++)); do mut "m$i" "${M[2*i-2]}" "${M[2*i-1]}" >"$TMP/m$i.res" 2>&1 & ((i % 4)) || wait; done; wait
for ((i=1; i<=n; i++)); do cat "$TMP/m$i.res"; done | tee "$TMP/muts"
ok "$(grep -c '^OK' "$TMP/muts")" "$n" "M00  as $n contraprovas foram pegas"
[ $falhas = 0 ] && echo "TUDO OK" || { echo "HÁ FALHAS"; exit 1; }
