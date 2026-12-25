#!/bin/bash
# ORD-20261225-JYER2SLD — a tela da Central e o servidor concordam sobre o máximo de uma janela nova.
# Postgres 16 DESCARTÁVEL (só socket local). A cadeia SQL v5.10 não está no main: sai do git, no commit implantado 0011b75 (só leitura).
# Uso: bash supabase/testes/limite-janela/rodar.sh [mutacoes]     HTML=<arquivo> testa outra versão da tela; FOTOS=<pasta> grava imagens.
set -euo pipefail
R=$(cd "$(dirname "$0")/../../.." && pwd); T=$(mktemp -d); chmod 755 "$T"; mkdir "$T/pg" "$T/fonte"; BASE=0011b750426117e8fdf6094fd6c98f7a53f64ac9
git -C "$R" cat-file -e $BASE 2>/dev/null || git -C "$R" fetch -q origin $BASE
git -C "$R" archive $BASE supabase | tar -x -C "$T/fonte"; git -C "$R" show 9c1c9fed12ad5cd3da9e955df64e080589a458a0:atividade.html > "$T/antes.html"
S=$T/fonte/supabase; B=${PGBIN:-/usr/lib/postgresql/16/bin}; PORTA=${PORTA:-55931}
if [ "$(id -u)" = 0 ]; then chown postgres "$T/pg"; pg() { su postgres -c "$1"; }; U=postgres; else pg() { bash -c "$1"; }; U=$(id -un); fi
trap 'pg "$B/pg_ctl -D $T/pg/d stop -m immediate" >/dev/null 2>&1 || true; rm -rf "$T"' EXIT
pg "$B/initdb -D $T/pg/d -A trust -U $U >/dev/null && $B/pg_ctl -D $T/pg/d -o '-p $PORTA -k $T/pg -c listen_addresses= -c fsync=off' -l $T/pg/log -w start >/dev/null"
export PGHOST=$T/pg PGPORT=$PORTA PGUSER=$U ANTES=$T/antes.html RAIZ=$R HTML=${HTML:-$R/atividade.html}
q() { psql -X -q -v ON_ERROR_STOP=1 "$@" >/dev/null 2>"$T/erro" || { grep -v NOTICE "$T/erro" | head -5; exit 1; }; }
q -d postgres -c "create database molde"; q -d molde -f "$S/testes/janela2/apoio/00_stubs_supabase.sql"
for f in $(grep -E '^pts_hml' "$S/ORDEM.txt"); do sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "$S/$f" > "$T/f.sql"; q -d molde -f "$T/f.sql"; done
q -d molde -f "$S/testes/janela2/apoio/prova_eventos_p0.sql"; q -d molde -f "$S/testes/janela2/apoio/05_fixtures.sql"
q -d molde -f "$R/supabase/pts_hml_janela2_g1eb1t.sql"      # a migração do main (mesmo blob do 0011b75)
if [ "${1:-}" != mutacoes ]; then node --test --test-reporter=spec "$R/supabase/testes/limite-janela/limite-janela.test.mjs"; exit; fi
i=0; mkdir "$T/m"
mut() {   # três por vez: cada uma usa os seus próprios bancos
  i=$((i+1)); local n=$i nome=$1 f=$T/m/$i.html
  python3 - "$R/atividade.html" "$2" "$3" "$f" <<'P'
import sys; s, a, b, o = sys.argv[1:]; t = open(s, encoding="utf-8").read(); assert t.count(a) == 1, "trecho: " + a; open(o, "w", encoding="utf-8").write(t.replace(a, b))
P
  while [ "$(jobs -rp | wc -l)" -ge 3 ]; do wait -n || true; done
  { local out p; if out=$(HTML=$f node --test --test-reporter=tap "$R/supabase/testes/limite-janela/limite-janela.test.mjs" 2>&1); then echo "$nome → NÃO PEGA"
    else p=$(echo "$out" | grep -oE '^not ok [0-9]+ - LJ-[0-9]+' | grep -oE 'LJ-[0-9]+' | sort -u | tr '\n' ' ' || true); [ -n "$p" ] && echo "$nome → pega por: $p" || echo "$nome → NÃO PEGA (a suíte não rodou)"; fi > "$T/m/$n.txt"; } &
}
mut "M1 trava max_janela removida da conta" 'n(s?.max_janela)' '99'
mut "M2 saldo das 24 h fora da conta" '["saldo das 24 h", n(s?.saldo_24h)]' '["saldo das 24 h", 99]'
mut "M3 orçamento fora da conta" 'if (s?.saldo_orcamento != null && ' 'if (false && '
mut "M4 limite do canal fora da conta" 'if (canal?.limite_dia != null)' 'if (false)'
mut "M5 texto volta a chamar o máximo de saldo" 'até ${max} nesta janela (${causa})' 'saldo ${max}'
mut "M6 aviso sem a causa" 'O que limita: ${causa}. ' ''
mut "M7 envio sem conferir a quantidade" 'v.q[a] <= max)) return aviso' 'true)) return aviso'
mut "M8 bloqueado liberado na tela" 'bloq = s.bloqueado || s.motivo' 'bloq = s.motivo'
mut "M9 teto24 assinado trocado" '${a}=${saldos[a].teto_24h}' '${a}=12'
wait; for n in $(seq 1 $i); do cat "$T/m/$n.txt"; done
if [ "$(cat "$T"/m/*.txt | grep -c 'pega por:')" = "$i" ]; then echo "MUTAÇÕES OK ($i/$i pegas)"; else echo "MUTAÇÕES: alguma não foi pega"; exit 1; fi
