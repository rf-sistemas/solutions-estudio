#!/bin/bash
# D8 · retomada automática: PostgreSQL 16 DESCARTÁVEL (só socket local), montado pelo laboratório do D4 sem alterá-lo. Nada alcança o HML.
# Uso (raiz): bash retomada-automatica-d8/testes/rodar.sh [filtro]      SO=casos|instalacao|d5|continuidade|capacidade|jornada|mutacoes      DENO=<deno 2.1+> acrescenta a checagem da borda
export PORTA=${PORTA:-56431}; cd "$(dirname "$0")/../.."; source coordenacao-d4/testes/conjunto/base.sh; set +eu +o pipefail; F=0; A=retomada-automatica-d8; SQL=${SQLR:-$A/sql/retomada.sql}
for c in 3ff0307 e085645; do git cat-file -e $c^{commit} 2>/dev/null || git fetch -q origin claude/d1-despertar-joana; done
git show 3ff0307:supabase/prova/prova_eventos_v02.sql > "$TMP/v02.sql"; git show e085645:protocolo/despertar-joana/sql/despertar_joana_v03.sql > "$TMP/v03.sql"; git show e085645:protocolo/despertar-joana/funcao/nucleo.ts > "$TMP/n0.ts"
node $A/edge/encaixar-retomada.mjs "$TMP/n0.ts" "$TMP/nucleo.ts" || exit 1; chmod a+r "$TMP"/*.sql "$TMP"/*.ts; export D8_NUCLEO=$TMP/nucleo.ts D8_PASTA=$A/sql D4_PSQL="$PSQL"
$PSQL -q -c "create database d8antes template junto"; ap d8antes "$TMP/v02.sql" "$TMP/v03.sql" $A/testes/base.sql; $PSQL -q -c "create database d8base template d8antes"; ap d8base $SQL
# segunda base: o mesmo, com as janelas delegadas do D4 (4c13164) instaladas e ligadas, como no aceite do D5
JD=janelas-delegadas-d4; for c in 4c13164 3a314c8; do git cat-file -e $c^{commit} 2>/dev/null || git fetch -q origin claude/d4-janelas-delegadas claude/d4-janela-assinada; done; mkdir "$TMP/jd" "$TMP/t"
git archive 4c13164 $JD/sql $JD/cliente | tar -x -C "$TMP/jd"; git show 3a314c8:joana-estudio-d4/testes/apoio/assinar.mjs > "$TMP/assinar.mjs"; chmod -R a+rX "$TMP/jd"
$PSQL -q -c "create database d8janelas template d8antes"; ap d8janelas "$TMP/jd/$JD/sql/janelas_delegadas.sql" "$TMP/jd/$JD/sql/ligar.sql"; $PSQL -q -c "create database d8deleg template d8janelas"; ap d8deleg $SQL
$PSQL -q -c "create database d8cap template d8deleg"; ap d8cap $A/testes/centrais-hml.sql   # e os ciclos da Central que rodam no HML
cp $A/testes/{lab,apoio-continuidade,retomada.test,continuidade.test,capacidade.test}.mjs $A/testes/d5/*.mjs "$TMP/t/"; cp "$TMP/t/lab.mjs" "$TMP/t/.lab.mjs"; chmod a+rX "$TMP/t"; export D5_ASSINAR=$TMP/assinar.mjs D5_CLIENTE=$TMP/jd/$JD/cliente/delegacao.mjs
suite() { # suite <arquivo> <filtro> : na base com janelas delegadas, os casos do arquivo um processo por filtro
  local k ps=() n; n=$(echo "$2" | wc -w); for ((k=0;k<n;k++)); do D8_SESSAO=${3:-} MOLDE=${4:-d8deleg} node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$(echo "$2" | cut -d' ' -f$((k+1)))" "$TMP/t/$1" > "$TMP/$1.$k" 2>&1 & ps+=($!); done; wait "${ps[@]}"
  for ((k=0;k<n;k++)); do sed '/failing tests/,$d' "$TMP/$1.$k"; done | grep -E '^(✔|✖) (D5|CT|CP|FI|RV)-' | sed 's/ ([0-9.]*ms)//' | sort -k2 | tee "$TMP/r"; grep -h '^##' "$TMP/$1".*; [ -s "$TMP/r" ] && ! grep -q '^✖' "$TMP/r" || { F=1; for ((k=0;k<n;k++)); do sed -n '/failing tests/,$p' "$TMP/$1.$k" | grep -v node: | head -${LINHAS:-30}; done; }; echo "$1: $(grep -c '^✔' "$TMP/r") aprovados, $(grep -c '^✖' "$TMP/r") reprovados"; }
aplica() { $PSQL -d "$1" -q -v ON_ERROR_STOP=1 -f "$2" 2>&1 >/dev/null | sed -n 's/.*ERROR:  //p' | head -1; }
ok() { if [ "$2" = "$3" ]; then echo "✔ $1"; else echo "✖ $1: esperado '$3', obtido '${2:0:300}'"; F=1; fi; }
retrato() { run_pg "$PGBIN/pg_dump -h $TMP -p $PORTA --schema-only -d $1" | grep -vE '^\\(un)?restrict' | sha256sum; q $1 "select md5(string_agg(chave||valor, ',' order by chave)) from pts_hml.config; select md5(coalesce(string_agg(jobname||schedule||command, ',' order by jobname),'')) from cron.job"; }
casos() { # casos <base de saída> [filtro] : 4 partes ao mesmo tempo
  local k pids=(); export PARTES=4; for k in 0 1 2 3; do PARTE=$k node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec ${2:+--test-name-pattern="$2"} $A/testes/retomada.test.mjs > "$1.$k" 2>&1 & pids+=($!); done; for k in "${pids[@]}"; do wait $k; done
  for k in 0 1 2 3; do sed '/failing tests/,$d' "$1.$k"; done | grep -E '^(✔|✖) RT-' | sed 's/ ([0-9.]*ms)//' | sort -k2; }
if [ "${SO:-instalacao}" = instalacao ] && [ -z "${1:-}" ]; then
  $PSQL -q -c "create database i1 template d8antes" -c "create database i2 template junto"; antes=$(retrato i1); assina="insert into prova_eventos.assinaturas (id, user_id, nome, url, host, segredo, verificada_em, refresh_before) values ('sub_x', gen_random_uuid(), 'solutions.estudio.retomada', 'https://x.y', 'x.y', 's', now(), now() + interval '1 day')"
  ok "IR-01 sem o despertar do D1, não instala" "$(aplica i2 $SQL)" "PARAR: falta o despertar da Joana v0.3"
  ok "IR-02 ligar sem instalar é recusado" "$(aplica i1 $A/sql/retomada_ligar.sql)" "PARAR: falta retomada.sql"
  ok "IR-03 instala desligada: sem agenda e o ciclo não faz nada" "$(aplica i1 $SQL)$(q i1 "select retomada_d8.ciclo()::text || (select count(*) from cron.job where jobname like 'd8%')")" '{"ligado": false}0'
  ok "IR-04 instalar de novo é recusado" "$(aplica i1 $SQL)" "PARAR: retomada automática já instalada"
  ok "IR-05 ligar sem a assinatura da Joana é recusado" "$(aplica i1 $A/sql/retomada_ligar.sql)" "PARAR: a Joana ainda não assinou solutions.estudio.retomada"
  ok "IR-06 ninguém além do dono lê ou executa" "$(q i1 "select count(*) from pg_proc p, unnest(array['anon','authenticated','service_role']) r where p.pronamespace = 'retomada_d8'::regnamespace and has_function_privilege(r, p.oid, 'execute')")$(q i1 "select bool_or(has_schema_privilege(r, 'retomada_d8', 'usage')) from unnest(array['anon','authenticated','service_role']) r")" 0f
  q i1 "$assina" >/dev/null; aplica i1 $A/sql/retomada_ligar.sql; ok "IR-07 ligada: uma agenda de 1 minuto" "$(q i1 "select schedule||' '||command from cron.job where jobname = 'd8-retomada'")" "* * * * * select retomada_d8.ciclo()"
  ok "IR-08 remover ligada é recusado" "$(aplica i1 $A/sql/retomada_volta.sql)" "PARAR: desligue antes com retomada_desligar.sql"
  ok "IR-09 desligar duas vezes e remover não dá erro" "$(aplica i1 $A/sql/retomada_desligar.sql)$(aplica i1 $A/sql/retomada_desligar.sql)$(aplica i1 $A/sql/retomada_volta.sql)" ""
  ok "IR-10 depois da volta: estrutura, permissões, configuração e agendas idênticas às de antes" "$([ "$(retrato i1)" = "$antes" ] && echo igual)" igual
  ok "IR-11 instala de novo depois da volta" "$(aplica i1 $SQL)" ""
  node $A/edge/encaixar-retomada.mjs "$TMP/nucleo.ts" "$TMP/n2.ts" 2>/dev/null; ok "IR-12 a proposta ao D1 recusa um arquivo que já tem o evento" "$?" 1
  node alertas-vigia-d8/proposta-d1/encaixar-eventos.mjs "$TMP/n0.ts" "$TMP/nv.ts" && node $A/edge/encaixar-retomada.mjs "$TMP/nv.ts" "$TMP/nvr.ts"; ok "IR-13 encaixa também sobre a versão com o evento da vigia" "$?$(grep -c 'EVENTO_VIGIA, EVENTO_RETOMADA\]' "$TMP/nvr.ts")" 01
  [ -z "${DENO:-}" ] || { NO_COLOR=1 "$DENO" check "$TMP/nucleo.ts" "$TMP/nvr.ts" > "$TMP/check" 2>&1; ok "IR-14 os dois núcleos passam na checagem do Deno" "$?" 0; }
  $PSQL -q -c "create database i3 template d8antes" -c "\\c i3" -c "create table joana_memoria.intencoes (tarefa text, ordem_id text, estado text)"; ok "IR-16 pedidos da Joana nativa com estrutura diferente da r9.1: não instala" "$(aplica i3 $SQL)" "PARAR: joana_memoria.intencoes sem a coluna suspensa_em (esperada a Joana nativa r9.1)"
  # a volta com a delegação do D4 em vigor, a retomada ligada e um aviso já registrado: o que é do D4 e da Central fica como estava
  $PSQL -q -c "create database i4 template d8janelas"; q i4 "$assina" >/dev/null; antes=$(retrato i4); aplica i4 $SQL; aplica i4 $A/sql/retomada_ligar.sql; q i4 "insert into retomada_d8.avisos (dados) values ('{}'); select retomada_d8.ciclo()" > /dev/null
  ok "IR-17 com as janelas delegadas ligadas: desligar e remover devolve o banco idêntico" "$(aplica i4 $A/sql/retomada_desligar.sql)$(aplica i4 $A/sql/retomada_volta.sql)$([ "$(retrato i4)" = "$antes" ] && echo igual)" igual
  ok "IR-15 nada fora desta pasta mudou" "$(git status --porcelain | grep -v " $A" | head -3)$(git diff --name-only d96edb6 | grep -v "^$A" | head -3)" ""
fi
if [ "${SO:-casos}" = casos ]; then casos "$TMP/s" "${1:-}" | tee "$TMP/r"; grep -q '^✖' "$TMP/r" && F=1; [ -s "$TMP/r" ] || { F=1; head -30 "$TMP/s.0"; }; for k in 0 1 2 3; do sed -n '/failing tests/,$p' "$TMP/s.$k" | head -${LINHAS:-30}; done; echo "casos: $(grep -c '^✔' "$TMP/r") aprovados, $(grep -c '^✖' "$TMP/r") reprovados"; fi
[ "${SO:-}" != d5 ] || { suite aceite.test.mjs '^D5-0[1-4] ^D5-0[568] ^D5-0[79]'; suite interrupcao.test.mjs '^RV-0[13] ^RV-0[456] ^RV-(02|07|11)'; }
[ "${SO:-}" != continuidade ] || suite continuidade.test.mjs '^CT-0[1-3] ^CT-0[4-6] ^CT-0[7-9]'
[ "${SO:-}" != capacidade ] || suite capacidade.test.mjs "${F1:-^(CP-0[3-7]|FI-1)} ${F2:-^FI-0[1-4]} ${F3:-^FI-0[5-9]}" 1 d8cap
[ "${SO:-}" != jornada ] || suite capacidade.test.mjs '^CP-01 ^CP-02' 1 d8cap   # 1.500 minutos virtuais cada; rodar sem outra coisa ao lado (4 a 6 min)
if [ "${SO:-}" = mutacoes ]; then . $A/testes/mutacoes.sh; fi
exit $F
