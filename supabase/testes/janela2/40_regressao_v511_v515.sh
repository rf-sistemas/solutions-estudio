#!/bin/bash
# G-3 (parecer D3): roda as suítes OFICIAIS da v5.11 (6ed7b24) e da v5.12..v5.15 (37eb1c4) DUAS vezes — sem e com a janela2
# injetada logo depois da v5.10 — e compara linha a linha. Tudo em PG16 descartável, em cópias temporárias (git worktree), sem
# mexer nos ramos. Uso (raiz do repositório): ./supabase/testes/janela2/40_regressao_v511_v515.sh
set -uo pipefail
R=$(cd "$(dirname "$0")/../../.." && pwd); J=$(mktemp --suffix=.sql); cat "$R/supabase/pts_hml_janela2_g1eb1t.sql" "$R/supabase/pts_hml_janela2_g2b.sql" > "$J";   # janela2 + delta G-2b, como no HML
 export JANELA2_POL="$R/supabase/testes/janela2/apoio/50_politica_suites_v511_v515.sql"; OUT=${OUT:-$(mktemp -d /tmp/regr.XXXXXX)}
V511=${V511:-6ed7b24761cd0fbef3960aa2a9e881de1d1354ad}; V515=${V515:-37eb1c4b30d094e8d00b6ac909d575033781f36b}
prep() {   # $1 commit, $2 pasta, $3 suíte
  git -C "$R" worktree add -q --detach "$2" "$1" 2>/dev/null || { git -C "$R" worktree remove --force "$2" 2>/dev/null; git -C "$R" worktree add -q --detach "$2" "$1"; }
  local s="$2/supabase/testes/$3/rodar.sh"
  if [ "$3" = v5_11 ]; then
    python3 - "$s" <<'P'
import sys; p=sys.argv[1]; t=open(p).read(); a='  $PSQL -d "$1" -q -v ON_ERROR_STOP=1 -f "$RAIZ/supabase/pts_hml_v5_11_central_fila.sql"'
assert t.count(a)==1; t=t.replace(a,'  if [ -n "${JANELA2_SQL:-}" ]; then $PSQL -d "$1" -q -v ON_ERROR_STOP=1 -f "$JANELA2_SQL" >/dev/null 2>"$TMP/err" || { grep -v NOTICE "$TMP/err" | head -3; return 1; }; $PSQL -d "$1" -q -v ON_ERROR_STOP=1 -f "$JANELA2_POL" >/dev/null || return 1; fi\n'+a); open(p,"w").write(t)
P
  else
    python3 - "$s" <<'P'
import sys; p=sys.argv[1]; t=open(p).read(); a='  aplica "$1" "$V5/supabase/pts_hml_v5_11_central_fila.sql"'
assert t.count(a)==1; t=t.replace(a,'  if [ -n "${JANELA2_SQL:-}" ]; then aplica "$1" "$JANELA2_SQL" || return 1; aplica "$1" "$JANELA2_POL" || return 1; fi\n'+a); open(p,"w").write(t)
P
  fi
}
roda() {   # $1 pasta, $2 suíte, $3 rótulo, $4 porta, [JANELA2_SQL]
  # com a janela2, as suítes rodam com a chave de fixture local (3c): elas gravam direto na tabela além do teto e movem `em`.
  # Sem a chave, o gatilho recusa essas fixtures (é a trava funcionando) — rode FIXTURE=off para ver.
  local po=""; [ -n "${5:-}" ] && [ "${FIXTURE:-on}" = on ] && po="-c pts_hml.fixture_local=on"
  (cd "$1" && OD015_DIR= PORTA=$4 JANELA2_SQL="${5:-}" PGOPTIONS="$po" bash "supabase/testes/$2/rodar.sh") > "$OUT/$3.log" 2>&1
  grep -E '^== ' "$OUT/$3.log" | sed -E 's/[0-9]+ asserções/N asserções/; s/: (pass|fail|skipped)=.*//' > "$OUT/$3.res"
}
prep "$V511" "$OUT/w511" v5_11; prep "$V515" "$OUT/w515" v5_12
roda "$OUT/w511" v5_11 v511-sem 55601; roda "$OUT/w511" v5_11 v511-com 55602 "$J"
roda "$OUT/w515" v5_12 v515-sem 55603; roda "$OUT/w515" v5_12 v515-com 55604 "$J"
for s in v511 v515; do
  echo "### suíte $s: $(grep -c '^== ok' "$OUT/$s-sem.log") ok sem janela2 · $(grep -c '^== ok' "$OUT/$s-com.log") ok com janela2"
  diff <(grep -E '^== ' "$OUT/$s-sem.log") <(grep -E '^== ' "$OUT/$s-com.log") | grep -E '^[<>]' || echo "   (idêntico)"
done
git -C "$R" worktree remove --force "$OUT/w511"; git -C "$R" worktree remove --force "$OUT/w515"
echo "logs: $OUT"
