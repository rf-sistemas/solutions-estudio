# D8 · bancada da validação: PostgreSQL 16 descartável (só socket local) com TUDO junto, cada peça lida do git pelo commit. Nada alcança o HML e nenhum commit é criado.
#   D7 00b87bf (vigia, laboratório) + D4 8712f73 (passos 01, 02, 03, 18 e 19 do roteiro dela; 04 a 17 já vêm do laboratório do D7) + alertas DESTA pasta de trabalho (ou D8C=<commit>) + SQL da v31 2e536f5
# Deixa: semd8 (tudo menos os alertas e a v31) e soma (tudo). Variáveis: W, V31, ALERTAS.
: "${DEPS:?informe DEPS (pasta com npm i http_ece)}" "${DENO:?informe DENO (2.1.4)}" "${DENO29:?informe DENO29 (pasta que contém o deno 2.9.10)}"
D7C=00b87bf D4C=8712f73 D1C=2e536f5 D8C=${D8C:-}; RAIZ=$(git rev-parse --show-toplevel); AQUI=$RAIZ/alertas-vigia-d8-validacao-v31/testes; W=$(mktemp -d); chmod 755 "$W"; export PORTA=${PORTA:-56591} DEPS DENO
limpa() { cd /; type parar_pg >/dev/null 2>&1 && parar_pg; for d in r v31; do git -C "$RAIZ" worktree remove --force "$W/$d" 2>/dev/null; done; rm -rf "$W" "${TMP:-/nada}"; }; trap limpa EXIT
set -e; arvore=$(git merge-tree --write-tree $D7C $D4C); git worktree add -q --detach --no-checkout "$W/r" $D7C; git -C "$W/r" read-tree -u --reset "$arvore"; git worktree add -q --detach "$W/v31" $D1C; V31=$W/v31
{ if [ -n "$D8C" ]; then git archive $D8C alertas-vigia-d8; else tar -c -C "$RAIZ" alertas-vigia-d8; fi; } | tar -x -C "$W/r"; cd "$W/r"; A=alertas-vigia-d8; ALERTAS=$W/r/$A
source adaptadores-d4-d8/testes/base.sh; trap limpa EXIT; set +e; F=0
q() { $PSQL -d "$1" -At -c "$2" 2>&1; }; aplica() { $PSQL -d "$1" -q -v ON_ERROR_STOP=1 ${3:+-v "$3"} -f "$2" 2>&1 >/dev/null | sed -n 's/.*ERROR:  //p' | head -1; }
ok() { if [ "$2" = "$3" ]; then echo "✔ $1"; else echo "✖ $1: esperado '${3:0:200}', obtido '${2:0:400}'"; F=1; fi; }
tira() { local f=$TMP/$(echo "$1" | tr '/:' '__'); git show "$1" > "$f"; chmod a+r "$f"; echo "$f"; }
R4=$D4C:integracao-comunicacao-d4; passo4() { git show $R4/ROTEIRO-CONJUNTO.txt | grep -E "^$1 \|" | cut -d'|' -f$2 | tr -d ' '; }
JI=$D4C:protocolo/joana-integral; { git show $JI/v11/joana_integral_v1_1_tst.sql | sed -n '/^CREATE OR REPLACE FUNCTION public.prova_eventos(/,/^end \$function\$/p'   # prova_eventos como no HML (ver rodar.sh dos alertas)
  git show $JI/v15/joana_integral_v1_5_d4v55.sql | sed -n "/^do .*'public.prova_eventos(text,jsonb)'/,/^end /p"; git show e085645:protocolo/despertar-joana/sql/despertar_joana_v03.sql | sed -n "/^do .*''dev_evento''/,/^end /p"; } > "$TMP/hml.sql"; chmod a+r "$TMP/hml.sql"
VIGIA=adaptadores-d4-d8/operacao/vigia.sql; [ -z "${VIGIA_ANTIGA:-}" ] || VIGIA=$(tira $VIGIA_ANTIGA:$VIGIA)   # contraprova
S31=("$V31/identificacao-operacao/sql/operacao.sql" "$V31/validade-pos-janela/sql/validade.sql" "$V31/correcao-operacao/sql/correcao.sql"); chmod -R a+rX "$V31" 2>/dev/null
instala4() { local n f; for n in 01 02 03 18 19; do f=$(passo4 $n 2); [ -z "${SEM_CN1:-}" ] || f=${f/2c09a00:/43364dd:}; ap $1 "$(tira "$f")"; done; }
instala31() { local f; for f in "${S31[@]}"; do [ -z "${SEM_VALIDADE:-}" ] || [[ $f != *validade.sql ]] || continue; ap $1 "$f"; done; }
retrato() { run_pg "$PGBIN/pg_dump -h $TMP -p $PORTA --schema-only -d $1" | grep -vE '^\\(un)?restrict' | sha256sum; q $1 "select md5(string_agg(chave||valor, ',' order by chave)) from pts_hml.config; select md5(coalesce(string_agg(jobname||schedule||command, ',' order by jobname),'')) from cron.job"; }
$PSQL -q -c "create database vigia template d7base"; ap vigia "$VIGIA" "$TMP/hml.sql"
git show 916b55f:supabase/pts_hml_v15_leitura_mcp.sql > "$TMP/v15.sql"; chmod a+r "$TMP/v15.sql"; ap vigia "$TMP/v15.sql"
$PSQL -q -c "create database semd8 template vigia"; instala4 semd8
$PSQL -q -c "create database soma template semd8"; instala31 soma; ap soma $A/sql/avisos_vigia.sql
