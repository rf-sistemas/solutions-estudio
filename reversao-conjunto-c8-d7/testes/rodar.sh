#!/bin/bash
# D7 · só a dependência entre o conjunto da comunicação (39df072) e o C-8 já instalado e desligado (04cb4fb).
# PostgreSQL DESCARTÁVEL, só socket local, dados fictícios. Uso: PGBIN=/caminho/pg17/bin TESTS=/caminho/solutions-tests bash reversao-conjunto-c8-d7/testes/rodar.sh
# A bancada e o roteiro são os do D4, usados como estão. Nenhum arquivo de D1, D4 ou D8 é alterado.
RD=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd); L="$RD/../integracao-comunicacao-d4"; export PORTA=${PORTA:-55917} SO_JUNTO=1
source "$L/testes/base.sh"; set +eu; P="$REPO/integracao-comunicacao-d4"; F=0
eval "$(grep -E '^(ok|arq|passos|instalar|desfazer|l13)\(\)' "$P/testes/consolidado.sh")"
C8=04cb4fb263fd772367bbe3da64041c74bc1be20a:protocolo/c8-conciliacao; NOSSA="$RD/sql/d1_custodia_estados_volta_c8.sql"; chmod -R a+rX "$RD"
NS="('pts_hml','public','estudio_joana','prova_eventos','joana_memoria')"
retrato() { # definição inteira das funções, dono, permissões, dependências do C-8, gatilhos, regras, colunas, políticas, configuração, agenda e conteúdo das tabelas
  q $1 "select 'f '||p.oid::regprocedure||' '||md5(pg_get_functiondef(p.oid))||' '||pg_get_userbyid(p.proowner)||' '||coalesce(p.proacl::text,'-') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in $NS and p.prokind='f' order by 1"
  q $1 "select 'd '||pg_describe_object(classid,objid,objsubid)||' <- '||pg_describe_object(refclassid,refobjid,refobjsubid) from pg_depend where objid in (select oid from pg_proc where proname in ('c8_ler','c8_conciliar','d1_fato_estado','diagnostico_central_pts')) and deptype='n' order by 1"
  q $1 "select 'g '||tgrelid::regclass||' '||tgenabled::text||' '||pg_get_triggerdef(oid) from pg_trigger where not tgisinternal order by 1"
  q $1 "select 'k '||conrelid::regclass||' '||conname||' '||pg_get_constraintdef(oid) from pg_constraint where conrelid<>0 order by 1"
  q $1 "select 'r '||c.oid::regclass||' '||c.relkind::text||c.relrowsecurity::text||' '||coalesce(c.relacl::text,'-') from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in $NS order by 1"
  q $1 "select 'l '||attrelid::regclass||'.'||attname||' '||format_type(atttypid,atttypmod)||' '||attnotnull from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname in $NS and c.relkind='r' and attnum>0 and not attisdropped order by 1"
  q $1 "select 'p '||schemaname||'.'||tablename||' '||policyname||' '||cmd||coalesce(qual,'')||coalesce(with_check,'') from pg_policies order by 1"
  q $1 "select 'c '||chave||' '||valor from pts_hml.config order by 1"; q $1 "select 'j '||jobname||' '||schedule||' '||command from cron.job order by 1"
  q $1 "select 'n '||nspname from pg_namespace where nspname !~ '^pg_' order by 1"
  q $1 "select 't '||c.oid::regclass||' '||(xpath('/row/h/text()', query_to_xml(format('select md5(coalesce(string_agg(x::text,chr(10) order by x::text),'''')) h from %s x', c.oid::regclass),false,true,'')))[1]::text from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in $NS and c.relkind='r' order by 1"; }
igual() { diff <(retrato $1) <(retrato $2) | head -8 | cut -c1-220; }
c8() { # as quatro funções (definição, dono, permissões), dependências, chaves e a resposta do conciliador
  retrato $1 | grep -E '^(f pts_hml\.(c8_|d1_fato_estado|diagnostico_central_pts)|d function pts_hml\.c8_ler|c c8_)' | grep -v '<- schema'; q $1 "select (pts_hml.c8_conciliar(id,true,true))->>'status' from (select id from pts_hml.tarefas order by id limit 1) x"; }
conf() { $PSQL -d $1 -At -f "$RD/sql/conferir_c8.sql" | awk -F'|' '$1<8 && $3!="t"'; }
volta_c8() { local n i v; while IFS='|' read -r n i v; do [ "$v" != - ] && [ "$n" -ge "${2:-01}" ] && [ "$n" -le "${3:-19}" ] || continue; [ "$n" = 15 ] && v="$NOSSA" || v=$(arq $v); um $1 "$v" || return; [ "$(c8 $1)" = "$BOM" ] || { echo "C-8 mudou depois da volta $n"; return; }; done < <(passos | tac); }

echo "== PostgreSQL $(q hml 'show server_version'); a base do D4, com os dois corpos sem comentários que o HML tem, e o C-8 por cima"
git -C "$REPO" archive 0011b75 supabase | tar -x -C "$T"; git -C "$REPO" show $C8/testes/variante_hml.py > "$T/v.py"; python3 -I "$T/v.py" "$T/supabase" sql > "$T/variante.sql"; chmod a+r "$T/variante.sql"
clone h0 hml; ok "V-01 os dois corpos do HML entram" "$(um h0 "$T/variante.sql")" ""
clone h8 h0; ok "V-02 o C-8 (04cb4fb) instala" "$(um h8 "$(arq $C8/sql/c8_conciliacao.sql)")" ""; BOM=$(c8 h8); echo "$BOM" | sed 's/^/     /'
ok "V-03 as definições são as lidas no HML em 25/12" "$(q h8 "select string_agg(left(md5(pg_get_functiondef(oid)),8),' ' order by proname) from pg_proc where proname in ('c8_conciliar','c8_ler','d1_fato_estado','diagnostico_central_pts','registrar_evento','transicao_ok','motor_ciclo')")" "58e94fe9 d47bdbf4 0bb54ee3 725df869 94d69fc7 098fc0de b65c6a9e"
ok "V-04 conferir_c8.sql: 1 a 7 em t" "$(conf h8)" ""
echo "== instalar os 19 passos por cima do C-8"
clone i8 h8; b=; while IFS='|' read -r n i v; do r=$(um i8 "$(arq $i)"); [ -z "$r" ] && [ "$(c8 i8)" = "$BOM" ] || { b="$n: $r"; break; }; done < <(passos)
ok "V-05 os 19 entram, e o C-8 fica igual e desligado depois de cada um" "$b" ""; ok "V-06 as 112 funções conferem" "$($PSQL -d i8 -At -f "$P/sql/conferir_conjunto.sql" | awk -F'|' '{print $NF}' | sort | uniq -c | tr -s ' ')" " 112 t"; ok "V-07 conferir_c8.sql" "$(conf i8)" ""
echo "== voltar pelo roteiro original"
clone o1 i8; ok "V-08 19 a 16 voltam" "$(desfazer o1 16 19)" ""; retrato o1 > "$T/o1"
ok "V-09 o 15 é recusado por causa do C-8, e nada muda nesse passo" "$(desfazer o1 15 15 | grep -oE 'd1_custodia_estados_volta.sql|cannot drop function pts_hml.d1_fato_estado\(text,text\) because other objects depend on it' | sort -u | paste -sd' '; diff "$T/o1" <(retrato o1) | head -3)" "cannot drop function pts_hml.d1_fato_estado(text,text) because other objects depend on it d1_custodia_estados_volta.sql"
ok "V-10 parado ali, o C-8 segue igual" "$(c8 o1)" "$BOM"
clone o2 o1; ok "V-11 saída A: reinstalar 16 a 19 devolve o conjunto completo" "$(instalar o2 16 19; igual o2 i8)" ""
ok "V-12 saída B: seguir do 15 com a volta proposta, até o 01" "$(volta_c8 o1 01 15)" ""
echo "== voltar pelo roteiro proposto"
clone n1 i8; ok "V-13 19 a 01 voltam, e o C-8 fica igual e desligado depois de cada passo" "$(volta_c8 n1)" ""; ok "V-14 conferir_c8.sql" "$(conf n1)" ""
ok "V-15 as saídas B e a volta direta dão o mesmo banco" "$(igual o1 n1)" ""
echo "     diferença para o banco de antes da instalação:"; diff <(retrato h8) <(retrato n1) | cut -c1-200 | sed 's/^/       /'
ok "V-16 só o texto de transicao_ok difere, e só nos comentários" "$(diff <(retrato h8) <(retrato n1) | grep '^>' | cut -d' ' -f3 | paste -sd' ') $(q n1 "select md5(regexp_replace(regexp_replace(prosrc,'\s+--[^\n]*','','g'),'\s','','g')) from pg_proc where proname='transicao_ok'")" "pts_hml.transicao_ok(text,text) $(q h8 "select md5(regexp_replace(prosrc,'\s','','g')) from pg_proc where proname='transicao_ok'")"
ok "V-17 a base continua aceita pela conferência do C-8 (só acusa que as quatro funções já existem)" "$($PSQL -d n1 -At -f "$(arq $C8/sql/conferir_antes.sql)" | grep -E '^base:' | awk -F'|' '$2!="t"')" ""
ok "V-18 instalar tudo de novo dá o mesmo banco" "$(instalar n1; igual n1 i8)" ""
echo "== com a coordenação usada: propostas guardadas em d4_guarda"
clone u1 i8; ok "V-19 proposta e item fictícios" "$($PSQL -d u1 -q -v ON_ERROR_STOP=1 2>&1 <<'Q'
insert into pts_hml.d4_co_propostas (codigo,protocolo,seq_origem,projeto,demanda,itens,resumo,teto_ordens,custo_max_brl,validade_h,texto,texto_sha256,proposta_por,vence_em)
 values ('PRP-20261225-0000000A','teste',1,'teste',1,'[]','fictícia',1,0,1,'fictícia',repeat('a',64),'teste',now()+interval '1 hour');
insert into pts_hml.d4_co_itens (demanda,proposta,n,tarefa) select 'PRP-20261225-0000000A/1','PRP-20261225-0000000A',1,id from pts_hml.tarefas order by id limit 1;
Q
)" ""
ok "V-20 a volta proposta passa inteira" "$(volta_c8 u1)" ""; ok "V-21 a proposta e o item ficam em d4_guarda" "$(q u1 "select (select count(*) from d4_guarda.d4_co_propostas)||'/'||(select count(*) from d4_guarda.d4_co_itens)")" 1/1
ok "V-22 reinstalar traz as duas de volta, com o C-8 igual" "$(instalar u1; q u1 "select (select count(*) from pts_hml.d4_co_propostas)||'/'||(select count(*) from pts_hml.d4_co_itens)||'/'||(to_regnamespace('d4_guarda') is null)"; c8 u1)" "1/1/true
$BOM"
echo "== contraprovas da peça proposta"
clone s1 hml; ok "V-23 sem o C-8, a volta proposta dá o mesmo que a original" "$(instalar s1; desfazer s1 16 19; um s1 "$NOSSA"; desfazer s1 01 14; igual s1 hml)" ""
clone x1 i8; desfazer x1 16 19; q x1 "create or replace function pts_hml.d1_fato_estado(p_tarefa text, p_para text) returns jsonb language sql stable as 'select null::jsonb'" >/dev/null; retrato x1 > "$T/x1"
ok "V-24 se d1_fato_estado não for a do C-8, recusa e nada muda" "$(um x1 "$NOSSA" | grep -c 'não é a do C-8'; diff "$T/x1" <(retrato x1) | head -3)" 1
clone y1 i8; ok "V-25 fora de ordem (15 antes do 16), igual à regra original: conferido só que o C-8 não muda" "$(um y1 "$NOSSA"; c8 y1)" "$BOM"
[ $F = 0 ] && echo "TUDO OK" || echo "HÁ FALHAS"; exit $F
