#!/bin/bash
# LABORATÓRIO: ensaia conferir.sql e roteiro.sh num PG16 descartável montado pela bancada auditada da r9. Nada alcança o HML.
#   R9=<checkout de a034ff0> bash testes/ensaio.sh
AQP=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd); : "${R9:?informe o checkout de a034ff0}"
source "$R9/protocolo/joana-integral/v183/testes/base.sh"; set +e +o pipefail; BASE=$PSQL; ok=0; ruim=0; O=$(mktemp -d)
novo() { $BASE -q -c "create database $1 template ${2:-jn182}"; }
R() { local b=$1; shift; PSQL="$BASE -d $b" bash "$AQP/roteiro.sh" "$@" > "$O/$b" 2>&1; }
v() { if [ "$2" = "$3" ]; then ok=$((ok+1)); echo "ok    $1"; else ruim=$((ruim+1)); echo "FALHA $1: esperado '$3', veio '$2'"; tail -n 4 "$O"/* | cut -c1-300; fi; }
foto() { pg_dump ${BASE#psql -X} -d "$1" --no-comments ${2:-} | grep -vE '^(--|\\(un)?restrict|SELECT pg_catalog.setval)' | md5sum | cut -c1-32; }
est() { $BASE -d "$1" -qtA -F ' | ' -f "$AQP/conferir.sql" | sed -n 's/^0 | ESTADO | [A-Z]* | //p'; }
q() { $BASE -d "$1" -qtA -c "$2"; }

novo e1; a=$(foto e1); R e1 conferir; v "PF-01 base do laboratório: conferir passa" $? 0; cp "$O/e1" "$O/conferir-antes"
v "PF-02 conferir não grava nada" "$(foto e1)" "$a"
R e1 instalar; v "PF-03 instalar sem CONFIRMO para" $? 1; v "PF-03 e nada muda" "$(foto e1)" "$a"
CONFIRMO=instalar-desligada R e1 instalar; v "PF-04 instala" $? 0; v "PF-04 fica desligada" "$(est e1)" instalada_desligada; b=$(foto e1); R e1 conferir; v "PF-04 conferir passa depois" $? 0; cp "$O/e1" "$O/conferir-depois"
CONFIRMO=instalar-desligada R e1 instalar; v "PF-05 instalar de novo: nada a fazer" "$?$(grep -c 'nada a fazer' "$O/e1")" 01; v "PF-05 e nada muda" "$(foto e1)" "$b"
CONFIRMO=voltar R e1 volta; v "PF-06 volta" $? 0; v "PF-06 esquema e dados iguais aos de antes (pg_dump)" "$(foto e1)" "$a"
CONFIRMO=voltar R e1 volta; v "PF-07 volta de novo: nada a fazer" "$?$(grep -c 'nada a fazer' "$O/e1")" 01
CONFIRMO=instalar-desligada R e1 instalar; v "PF-08 reinstala depois da volta limpa, igual à primeira" "$?$(foto e1 -s)" "0$(novo e1b; CONFIRMO=instalar-desligada R e1b instalar; foto e1b -s)"

# cada guarda do SQL auditado, sem o roteiro: retirada a peça, PARA e não deixa nada
n=0; while IFS='|' read -r tira diz; do n=$((n+1)); novo g$n; q g$n "$tira" > /dev/null 2>&1; x=$(foto g$n)
  $BASE -d g$n -q -v ON_ERROR_STOP=1 -f "$X/joana_integral_v1_8_3_encaminhar.sql" 2>&1 | grep -q "PARAR: $diz"; v "PF-09.$n guarda '$diz' para" $? 0; v "PF-09.$n e nada fica" "$(foto g$n)" "$x"
  R g$n conferir; v "PF-09.$n conferir aponta FALTA" $? 1
done <<'G'
drop function public.joana_integral_estado(jsonb)|falta a v1.8.2
drop function public.joana_operacional(jsonb) cascade|falta public.joana_operacional
alter table estudio_joana.reservas_encaminhamento rename to z|falta o canal do Estúdio
drop function public.pts_central_d4(text,jsonb) cascade|faltam as travas da Central
drop function public.pts_hml_joana(text,jsonb) cascade|falta a Central
G
# com uso: intenção gravada. A volta preserva a trilha e a reinstalação é recusada
novo u1 jn183; q u1 "insert into public.demandas (projeto, titulo) values ('teste', 'fictício'); insert into estudio_joana.pedidos (protocolo, pedido_id, demanda, projeto, solicitante, solicitante_nome, texto_sha256) select 'DEM-20261226-LAB00001', 'ped-000000000000000000000001', max(id), 'teste', '00000000-0000-4000-a000-00000000a001', 'Fictício', repeat('0', 64) from public.demandas;
  insert into joana_memoria.intencoes (protocolo, seq, finalidade, solicitante, projeto, titulo, objetivo, texto_sha256, autorizada_seq, autorizada_sha256, autorizada_por) values ('DEM-20261226-LAB00001', 1, 'desenvolvimento', '00000000-0000-4000-a000-00000000a001', 'teste', 't', 'o', 'x', 1, 'x', 'comando')" > "$O/u1" 2>&1
v "PF-10 intenção de laboratório gravada" "$(q u1 'select count(*) from joana_memoria.intencoes')" 1
q u1 "update joana_memoria.config set valor = 'true' where chave = 'encaminhar'"; v "PF-10 estado ligada é reconhecido" "$(est u1)" instalada_LIGADA
CONFIRMO=instalar-desligada R u1 instalar; v "PF-10 instalar com a chave ligada para" $? 1
CONFIRMO=voltar R u1 volta; v "PF-11 volta com uso" "$?$(est u1)" 0trilha_sem_porta; v "PF-11 a trilha fica" "$(q u1 'select count(*) from joana_memoria.intencoes')" 1
CONFIRMO=voltar R u1 volta; v "PF-11 volta repetida: nada a fazer" $? 0; CONFIRMO=instalar-desligada R u1 instalar; v "PF-12 reinstalar sobre a trilha para" $? 1
# texto diferente do auditado
novo d1 jn183; q d1 "create or replace function joana_memoria._enc_norm(t text) returns text language sql immutable as 'select t'"; CONFIRMO=voltar R d1 volta; v "PF-13 função alterada: divergente, a volta para" "$?$(est d1)" 1divergente
novo d2; q d2 "create or replace function estudio_joana._login_joana(p_uid text) returns boolean language sql as 'select false'"; CONFIRMO=instalar-desligada R d2 instalar; v "PF-14 dependência com outro texto: instalar para" "$?$(est d2)" 1ausente
# permissões padrão do Supabase: funções e tabelas novas de public nascem abertas; a porta tem de fechar
novo s1; q s1 "alter default privileges in schema public grant all on functions to anon, authenticated, service_role; alter default privileges in schema joana_memoria grant all on functions to anon, authenticated; alter default privileges in schema joana_memoria grant all on tables to anon, authenticated"
CONFIRMO=instalar-desligada R s1 instalar; v "PF-15 com as permissões padrão do Supabase, instala e a porta fica fechada" "$?$(grep -c FALTA "$O/s1")" 00
v "PF-15 tabelas novas fechadas" "$(q s1 "select count(*) from unnest(array['anon','authenticated']) r, unnest(array['intencoes','intencao_passos','intencao_leituras']) t where has_table_privilege(r, 'joana_memoria.' || t, 'select, insert, update, delete')")" 0
echo "total: $ok ok, $ruim falhas"; [ -n "${SAIDAS:-}" ] && cp "$O/conferir-antes" "$SAIDAS/conferir-antes.txt" && cp "$O/conferir-depois" "$SAIDAS/conferir-depois.txt"
rm -rf "$O"; [ $ruim = 0 ]
