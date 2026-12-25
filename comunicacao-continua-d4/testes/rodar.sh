#!/bin/bash
# Uso (na raiz do solutions-estudio): bash comunicacao-continua-d4/testes/rodar.sh      cerca de 8 min (1 min com SO_SUITE=1); com DENO=caminho roda também as suítes do D1
#   SO_SUITE=1 pula os defeitos plantados · SO=regex filtra quais (ex.: SO="m0[1-5]") · JUNTAS=n quantos defeitos ao mesmo tempo (4)
source "$(dirname "$0")/base.sh"; set +e; falha=0
suite() { MODELO=$1 node --test --test-reporter=tap "$Q/testes/canal.test.mjs" > "$T/s.$1" 2>&1; }
placar() { echo "$(grep -c '^ok' "$T/s.$1") ok, $(grep -c '^not ok' "$T/s.$1") falhas $(grep '^not ok' "$T/s.$1" | grep -oE 'CC-[0-9]+' | tr '\n' ' ')"; }
echo "== $($PSQL -d hoje -Atc 'select version()' | cut -c1-20), node $(node --version)"
echo "== laboratório × HML (MD5 que o D1 registrou do v0.3): $($PSQL -d hoje -Atc "select count(*) from pg_proc where (proname, md5(prosrc)) in (('prova_eventos_dev','3d7feca4cb33b1713f6b28dd3baf591c'),('prova_eventos_ciclo','263b61ffec5713ed65db37a61a4745f3'))")/2 iguais"
suite hoje & suite novo & suite novo31 & wait
echo "== HOJE (v0.3): $(placar hoje)"; grep -E '^(not )?ok' "$T/s.hoje"
echo "== CANAL CONTÍNUO sobre v0.3: $(placar novo)"; grep -E '^(not )?ok' "$T/s.novo"; echo "== CANAL CONTÍNUO sobre v0.3.1: $(placar novo31)"
for m in novo novo31; do grep -q '^not ok' "$T/s.$m" && falha=1; [ "$(grep -c '^ok' "$T/s.$m")" = 29 ] || falha=1; done
# ---- volta e ordem de instalação
fun() { $PSQL -d "$1" -Atc "select md5(string_agg(pg_get_functiondef(p.oid) || coalesce(p.proacl::text, ''), '' order by p.oid::regprocedure::text)) from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname in ('prova_eventos', 'estudio_joana', 'joana_memoria', 'pts_hml') or (s.nspname = 'public' and p.proname ~ '^(prova_eventos|estudio_joana|joana_|pts_)')"; }
esq() { "$PGBIN/pg_dump" -s -h "$T/pg" -U "$U" "$1" | grep -vE '^\\(un)?restrict' | sha256sum | cut -c1-16; }
ok() { if [ "$2" = "$3" ]; then echo "$1: idêntico ✔"; else echo "$1: DIFERENTE ✖"; falha=1; fi; }
C=$SQL_CANAL; V=$Q/sql/canal_continuo_volta.sql; echo "== volta e ordem"
clone v1 novo; ap v1 "$V"; ok "volta sobre v0.3 (funções)" "$(fun hoje)" "$(fun v1)"; ok "volta sobre v0.3 (esquema inteiro)" "$(esq hoje)" "$(esq v1)"
clone v2 novo31; ap v2 "$V"; ok "volta sobre v0.3.1 (esquema inteiro)" "$(esq hoje31)" "$(esq v2)"
clone v3 novo; ap v3 "$T/v031.sql"; ok "v0.3.1 do D1 aplicado DEPOIS do canal = aplicado antes" "$(fun novo31)" "$(fun v3)"
ap v3 "$T/v031_volta.sql"; ok "volta do v0.3.1 com o canal instalado" "$(fun novo)" "$(fun v3)"
ap v3 "$T/v03_volta.sql"; ap v3 "$V"; clone v4 hoje; ap v4 "$T/v03_volta.sql"; ok "volta do v0.3 do D1 primeiro e a do canal depois" "$(esq v4)" "$(esq v3)"
a=$(esq novo); r=$(ap novo "$C" 2>&1); [ -n "$r" ] && ok "instalar duas vezes para com erro e não muda nada" "$a" "$(esq novo)" || { echo "instalar duas vezes: aceitou ✖"; falha=1; }
fora() { "$PGBIN/pg_dump" -s -h "$T/pg" -U "$U" -n pts_hml -n estudio_joana -n joana_memoria "$1" | grep -vE '^\\(un)?restrict' | sha256sum; }
ok "Central (pts_hml), canal estudio_joana e Joana integral antes × depois" "$(fora hoje)" "$(fora novo)"
r=$($PSQL -d hoje -At -f "$Q/sql/conferir_antes.sql" | grep -c '|ok$'); [ "$r" = 3 ] && ap novo "$Q/sql/acompanhar.sql" && echo "conferir_antes.sql (3/3) e acompanhar.sql rodam ✔" || { echo "consultas ✖"; falha=1; }
# ---- suítes do D1, sem alteração, com o canal LIGADO
if [ -n "${DENO:-}" ]; then echo "== suítes do D1, dos commits dele, sem alteração"
  git -C "$R" show "$V03:protocolo/despertar-joana/testes/despertar_test.ts" > "$T/dj_test.ts"; git -C "$R" show "$V031:protocolo/despertar-joana-v031/testes/v031_test.ts" > "$T/dr_test.ts"
  for x in "hoje dj" "novo dj" "novo31 dj" "hoje31 dr" "novo31 dr"; do set -- $x; d=d1_$1_$2; clone $d $1; case $1 in novo*) $PSQL -d $d -qAtc "select public.prova_eventos_canal('ligar')" >/dev/null;; esac
    ( PSQL="$PSQL -d $d" NUCLEO="$T/nucleo.ts" timeout 300 "$DENO" test -A --no-check --no-lock "$T/$2_test.ts" 2>&1 | sed 's/\x1b\[[0-9;]*m//g' > "$T/s.$d" ) & done; wait
  for d in d1_hoje_dj d1_novo_dj d1_novo31_dj d1_hoje31_dr d1_novo31_dr; do echo "$d: $(grep -E '[0-9]+ passed' "$T/s.$d" | tail -1)"; done
  for d in d1_novo_dj d1_novo31_dj d1_novo31_dr; do grep -qE '\| 0 failed' "$T/s.$d" || { falha=1; grep -E 'FAILED|error:' "$T/s.$d" | sort -u | head -6; }; done; fi
# ---- defeitos plantados
if [ -z "${SO_SUITE:-}" ]; then echo "== defeitos plantados"; mkdir "$T/m"; node "$Q/testes/mutacoes.mjs" "$T/m" || falha=1
  um() { clone "$1" hoje && ap "$1" "$T/m/$1.sql" >"$T/s.$1" 2>&1 && suite "$1"; }
  for f in "$T"/m/m*.sql; do um "$(basename "$f" .sql)" & while [ "$(jobs -rp | wc -l)" -ge "${JUNTAS:-4}" ]; do wait -n; done; done; wait
  for f in "$T"/m/m*.sql; do m=$(basename "$f" .sql); q=$(grep '^not ok' "$T/s.$m" | grep -oE 'CC-[0-9]+' | tr '\n' ' '); if [ -n "$q" ]; then echo "$(cat "$T/m/$m.nome"): pego ✔ $q"; else echo "$(cat "$T/m/$m.nome"): NÃO pego ✖ $(tail -1 "$T/s.$m")"; falha=1; fi; done; fi
[ $falha = 0 ] && echo "RESULTADO: tudo certo" || echo "RESULTADO: HÁ FALHA"; exit $falha
