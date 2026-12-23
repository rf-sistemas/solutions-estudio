#!/bin/bash
# D4 · F-1, F-2 e F-3 do parecer D3 0f007b9: o roteiro de ORDEM-HML.txt sobre o ponto de partida do HML, a volta inteira e as assinaturas guardadas.
# Uso (raiz): bash coordenacao-d4/testes/roteiro.sh   Só laboratório. Parte do script de reversão do D3, com a guarda e o roteiro completo.
source "$(dirname "$0")/base.sh"; set +e; F=0; O=coordenacao-d4/ORDEM-HML.txt; H=1e0fdff   # a Central do D4 que o D3 leu no HML em 23/12
ok() { if [ "$2" = "$3" ]; then echo "✔ $1"; else echo "✖ $1: esperado '${3:0:200}', obtido '${2:0:400}'"; F=1; fi; }
q() { $PSQL -d "$1" -At -c "$2"; }
retrato() { q $1 "select n.nspname||'.'||p.oid::regprocedure||' '||md5(pg_get_functiondef(p.oid))||' '||coalesce(p.proacl::text,'-') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('pts_hml','public','estudio_joana') and p.prokind='f' order by 1"
  q $1 "select tgrelid::regclass||' '||tgname||' '||tgenabled::text||' '||md5(pg_get_triggerdef(oid)) from pg_trigger where not tgisinternal and tgrelid::regclass::text not like 'd4_guarda.%' order by 1"
  q $1 "select c.oid::regclass||' '||c.relrowsecurity||' '||coalesce(c.relacl::text,'-') from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('pts_hml','public','estudio_joana') order by 1"
  q $1 "select table_schema||'.'||table_name||'.'||column_name||' '||data_type||' '||coalesce(column_default,'-') from information_schema.columns where table_schema in ('pts_hml','public','estudio_joana') order by 1"
  q $1 "select conrelid::regclass||' '||conname||' '||pg_get_constraintdef(oid) from pg_constraint where conrelid::regclass::text not like 'd4_guarda.%' order by 1"; }
dados() { for t in ordens ordem_atividade eventos tarefas decisoes janelas acionamentos_central canais; do q $1 "select '$t '||count(*)||' '||md5(coalesce(string_agg(x::text,'|' order by x::text),'')) from pts_hml.$t x"; done; q $1 "select 'conversa '||md5(string_agg(x::text,'|' order by x::text)) from estudio_joana.eventos x"; }
TB="d4_co_propostas d4_co_assinaturas d4_co_suspensoes d4_co_itens d4_co_ordens d4_co_custos d4_co_avisos d4_co_motivos"
provas() { for t in $TB; do q $1 "select '$t '||count(*)||' '||md5(coalesce(string_agg(x::text,'|' order by x::text),'')) from $2.$t x"; done; }
passo() { [ "$1" = CHAVE ] && echo "$CD/chave-teste.sql" || echo "$1"; }
aplicar() { local de=${2:-.}; grep -v '^#' $O | cut -d'|' -f1 | tr -d ' ' | grep -E "$de" | while read -r f; do $PSQL -d $1 -q -v ON_ERROR_STOP=1 -f "$(passo $f)" >/dev/null 2>"$TMP/e" || { echo "RECUSADO $f: $(grep -m1 ERROR "$TMP/e" | cut -c1-250)"; break; }; done; }
voltar() { local de=${2:-.}; grep -v '^#' $O | cut -d'|' -f2 | tr -d ' ' | tac | grep -v '^-$' | grep -E "$de" | while read -r f; do $PSQL -d $1 -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>"$TMP/e" || { echo "RECUSADO $f: $(grep -m1 ERROR "$TMP/e" | cut -c1-250)"; break; }; done; }

# o ponto de partida: cadeia v5.10 + JANELA/2 + fila e Central do D4 em $H + canal do Estúdio + canal direto do D3; sem S20-1, S20-2, acionamento nem decisão segura
$PSQL -q -c "create database hml"; ap hml $AP/00_stubs_supabase.sql "$C/testes/apoio/01_stubs_storage.sql"
for f in $(grep -vE '^\s*(#|$)' supabase/ORDEM.txt); do sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "supabase/$f" > "$TMP/x.sql"; chmod a+r "$TMP/x.sql"; ap hml "$TMP/x.sql"; done; ap hml supabase/pts_hml_joana_v2.sql
$PSQL -d hml -q -f $AP/prova_eventos_p0.sql >/dev/null 2>&1; $PSQL -d hml -q -f $AP/05_fixtures.sql >/dev/null 2>&1; ap hml supabase/pts_hml_janela2_g1eb1t.sql "$C/testes/apoio/10_ficticios.sql" autonomia-d4/testes/apoio/20_estado_hml_20261220.sql
for f in d4_fila_classificada d4_central_seguro; do git show $H:autonomia-d4/sql/$f.sql > "$TMP/x.sql"; chmod a+r "$TMP/x.sql"; ap hml "$TMP/x.sql"; done
$PSQL -d hml -q -c "delete from pts_hml.config where chave = 'd3_direto'"; for f in d3-direto-tabelas d3-direto-edge; do sed 's/__PROJETO__/hmlprojetodescartav1/' coordenacao-d4/testes/apoio/d3-direto/$f.sql > "$TMP/x.sql"; ap hml "$TMP/x.sql"; done
$PSQL -d hml -q -c "update pts_hml.config set valor = valor || '{\"ativo\": true}' where chave = 'd3_direto'; create table if not exists public.operadores (email text primary key, nome text, ativo boolean not null default true)" 2>/dev/null
ap hml "$C/sql/d4_joana_estudio.sql" "$TMP/ch.sql"; node "$C/testes/apoio/acessos-ficticios.mjs" | $PSQL -d hml -q -v ON_ERROR_STOP=1 -f - >/dev/null
ok "ROT-01 a Central do D4 de partida é a que o D3 leu no HML" "$(q hml "select md5(pg_get_functiondef('public.pts_central_d4(text,jsonb)'::regprocedure))")" abae14823a6721d30fcddb624a63926d
ok "ROT-02 conferir-antes.sql: nada falta para começar" "$($PSQL -d hml -At -f coordenacao-d4/sql/conferir-antes.sql | grep '|f|')" ""
retrato hml > "$TMP/r0"; $PSQL -q -c "create database direto template hml"
ok "ROT-03 sem os quatro primeiros passos, a decisão segura é recusada (F-1)" "$(aplicar direto decisao-segura | grep -c 'RECUSADO.*aplique antes')" 1; retrato direto > "$TMP/r"; ok "ROT-04 a recusa não deixa nada pela metade" "$(diff "$TMP/r0" "$TMP/r")" ""
$PSQL -q -c "create database rot template hml"; ok "ROT-05 o roteiro inteiro, na ordem, entra sem recusa" "$(aplicar rot)" ""; retrato rot > "$TMP/r1"
ok "ROT-06 entra desligada" "$(q rot "select public.pts_d4_coordenacao('ligado')->>'ligado'")" false
$PSQL -q -c "create database rot2 template rot"; ok "ROT-07 a volta inteira, de baixo para cima, sem recusa (F-3)" "$(voltar rot2)" ""; retrato rot2 > "$TMP/r"; ok "ROT-08 e devolve o ponto de partida, idêntico" "$(diff "$TMP/r0" "$TMP/r")" ""
ok "ROT-08b sem uso, não fica guarda vazia" "$(q rot2 "select to_regnamespace('d4_guarda')")" ""
ok "ROT-09 volta das peças da coordenação repetida é inofensiva" "$(voltar rot2 '^coordenacao-d4/')" ""; retrato rot2 > "$TMP/r"; ok "ROT-10 e nada muda" "$(diff "$TMP/r0" "$TMP/r")" ""
ok "ROT-11 o roteiro entra de novo depois da volta" "$(aplicar rot2)" ""; retrato rot2 > "$TMP/r"; ok "ROT-12 e o instalado é o mesmo" "$(diff "$TMP/r1" "$TMP/r")" ""

# em uso: uma proposta concluída e outra na fila; volta e reaplicação (F-2)
cat > "$TMP/uso.mjs" <<'M'
import path from "node:path"; import assert from "node:assert/strict"; const { novo, item } = await import(path.resolve("coordenacao-d4/testes/lab.mjs"));
const l = await novo({ base: "rot" }), c = await l.pronto(); await l.rodar(); await l.janela(c.prp); await l.rodar(); await l.entrega(); await l.rodar(); await l.parecer("APROVADO"); await l.rodar(); const t = (await l.itens(c.prp))[0].tarefa; assert.equal(await l.run(`select estado from pts_hml.tarefas where id='${t}'`), "aguardando_aprovacao");
const c2 = await l.pedir("Outra coisa: preciso do texto do rodapé corrigido."); await l.responde(c2.prot); const p2 = await l.propor(c2, [item(7, "Corrigir o rodapé")]); assert.equal((await l.autorizar(c2.prot)).status, 201); await l.rodar();
console.log(l.db, c.prp, t, p2.proposta); await l.rot.fechar(); process.exit(0);
M
read -r DB PRP T PRP2 <<< "$(node --experimental-strip-types --no-warnings "$TMP/uso.mjs" 2>"$TMP/uso.err")"; [ -n "$PRP2" ] || { cat "$TMP/uso.err" | head -20; exit 1; }
cat > "$TMP/cust.mjs" <<'M'
import path from "node:path"; import { execSync } from "node:child_process"; const { conferirTodas } = await import(path.resolve("custodia/conferir.mjs")), { CHAVE_TESTE } = await import(process.env.D4_PECAS + "/joana-estudio-d4/testes/apoio/assinar.mjs");
const d = JSON.parse(execSync(`${process.env.D4_PSQL} -d ${process.argv[2]} -At -c "select public.pts_custodia('listar', '{\\"emissor\\":\\"d3-hml\\"}')"`, { maxBuffer: 1e8 })), r = conferirTodas({ ...CHAVE_TESTE, desde: null }, d.decisoes, null, d); console.log(r.integra ? "íntegra " + d.autorizacoes.length : r.linhas.filter((x) => !/✓/.test(x.situacao)).map((x) => x.situacao).join("; "));
M
# os .mjs acima rodam do diretório temporário, mas a partir da raiz
cust() { node --no-warnings "$TMP/cust.mjs" $1; }
ok "GUA-01 antes da volta a custódia fecha, com as duas autorizações" "$(cust $DB)" "íntegra 2"
SO='^(coordenacao-d4|custodia)/'; ok "GUA-02 com proposta em vigor a volta para na coordenação" "$(voltar $DB "$SO" | grep -c 'há proposta autorizada vigente')" 1; ok "GUA-03 e as assinaturas continuam no lugar" "$(q $DB "select count(*) from pts_hml.d4_co_assinaturas")" 2
q $DB "set session_replication_role=replica; update pts_hml.d4_co_propostas set autorizada_ate = now() - interval '1 minute'" >/dev/null
q $DB "insert into pts_hml.d4_co_suspensoes (proposta, ato, motivo, pessoa) values ('$PRP2', 2, 'volta', '00000000-0000-4000-a000-00000000a001')" >/dev/null
provas $DB pts_hml > "$TMP/p0"; dados $DB > "$TMP/d0"; fila="select md5(string_agg(x::text,'|' order by id)) from pts_hml.d4_ac_demandas x where id like 'PRP-%'"; f0=$(q $DB "$fila")
ok "GUA-04 volta da coordenação depois de usada, retomada do passo que parou" "$(voltar $DB '^coordenacao-d4/(proposta-d1|sql/d4_co|sql/d4_canal)')" ""; provas $DB d4_guarda > "$TMP/p1"; ok "GUA-05 as oito tabelas guardadas, linha por linha as mesmas" "$(diff "$TMP/p0" "$TMP/p1")" ""; ok "GUA-06 ordens, eventos, tarefas, decisões, janelas e conversa preservados" "$(dados $DB | diff "$TMP/d0" -)" ""
retrato $DB > "$TMP/r"; $PSQL -q -c "create database so_co template hml"; aplicar so_co '^(autonomia|acionamento|decisao)'; retrato so_co > "$TMP/rs"; ok "GUA-07 fora da guarda, a estrutura é a de antes da coordenação" "$(diff "$TMP/rs" "$TMP/r")" ""
ok "GUA-08 a guarda não se apaga nem se altera, nem pela chave de serviço nem por comando comum do administrador" "$(for s in "set role service_role; select count(*) from d4_guarda.d4_co_assinaturas" "delete from d4_guarda.d4_co_assinaturas" "update d4_guarda.d4_co_assinaturas set tipo = tipo" "delete from d4_guarda.d4_co_suspensoes"; do $PSQL -d $DB -q -v ON_ERROR_STOP=1 -c "$s" 2>&1 | grep -oE 'permission denied for schema d4_guarda|não se apaga|é só de inserção'; done | tr '\n' ';')" "permission denied for schema d4_guarda;não se apaga;é só de inserção;não se apaga;"
ok "GUA-09 volta repetida não toca na guarda" "$(voltar $DB '^coordenacao-d4/'; provas $DB d4_guarda | diff "$TMP/p0" -)" ""
$PSQL -q -c "create database fundo template $DB"
ok "GUA-10 reaplicar devolve tudo" "$(aplicar $DB "$SO|CHAVE")" ""; ok "GUA-11 as mesmas linhas, de volta ao lugar" "$(provas $DB pts_hml | diff "$TMP/p0" -)$(q $DB "select to_regnamespace('d4_guarda')")" ""; ok "GUA-12 a fila também" "$(q $DB "$fila")" "$f0"
ok "GUA-13 a custódia fecha, sem acusar ordem legítima" "$(cust $DB)" "íntegra 2"; retrato $DB > "$TMP/r"; ok "GUA-14 e o instalado é o mesmo" "$(diff "$TMP/r1" "$TMP/r")" ""
ok "GUA-15 reaplicada, volta desligada: a guarda não religa nada" "$(q $DB "select public.pts_d4_coordenacao('ligado')->>'ligado'")" false
# até o acionamento e a decisão segura, que apagam a fila do D4
ok "GUA-16 volta até o acionamento e de novo o roteiro inteiro" "$(voltar fundo '^(decisao|acionamento)'; aplicar fundo)" ""; ok "GUA-17 autorizações e fila voltam iguais" "$(provas fundo pts_hml | diff "$TMP/p0" -)$(q fundo "$fila")" "$f0"; ok "GUA-18 e a custódia fecha" "$(cust fundo)" "íntegra 2"
$PSQL -q -c "create database duas template $DB"; voltar duas "$SO"; $PSQL -d duas -q -c "create table pts_hml.d4_co_propostas (x int)"; ok "GUA-19 guarda e tabelas novas ao mesmo tempo: nada é aplicado e a guarda fica" "$(aplicar duas 'd4_coordenacao.sql' | grep -c 'nada foi aplicado')$(provas duas d4_guarda | diff "$TMP/p0" -)" 1
# IA-1 e a fila na custódia: depois da ida e volta, a ordem sem autorização, sem vínculo, sem custo e com o tipo trocado ainda é acusada; a da outra proposta não
adultera() { q $1 "set session_replication_role=replica; delete from pts_hml.d4_co_assinaturas where proposta='$PRP'; update pts_hml.ordens set tipo='controle' where ordem_id in (select codigo from pts_hml.d4_co_ordens where proposta='$PRP'); delete from pts_hml.d4_co_custos where proposta='$PRP'; delete from pts_hml.d4_co_ordens where proposta='$PRP'" >/dev/null; }
N=$(q $DB "select count(*) from pts_hml.d4_co_ordens where proposta='$PRP'"); for b in $DB fundo; do $PSQL -q -c "create database adult_$b template $b"; adultera adult_$b; done
ok "GUA-20 reaplicada: a custódia acusa a ordem adulterada, pela fila que voltou" "$(cust adult_$DB | grep -o 'ORDEM COORDENADA SEM AUTORIZAÇÃO VÁLIDA' | wc -l)" "$N"
ok "GUA-21 o mesmo depois da volta até o acionamento" "$(cust adult_fundo | grep -o 'ORDEM COORDENADA SEM AUTORIZAÇÃO VÁLIDA' | wc -l)" "$N"
exit $F
