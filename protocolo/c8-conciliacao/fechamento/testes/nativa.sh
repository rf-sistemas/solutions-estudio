#!/bin/bash
# Escreve o SQL da nativa para a bancada: tabelas, gatilhos e funções REAIS, extraídos do git sem mudança (r9.1 919bde4 e retorno nativo f47eb85).
# FICTÍCIOS: estudio_joana.pedidos/eventos (só as colunas que essas funções leem) e pts_central_d4 (a conferência Ed25519; responde por lab.assinado).
set -euo pipefail
R=$(git -C "$(dirname "$0")" rev-parse --show-toplevel); N=919bde4a6349c7ec7c2e479f27a70697f833266e; RN=f47eb85dc691c174434641e59630c63e202024a2
for c in $N $RN; do git -C "$R" cat-file -e "$c^{commit}" 2>/dev/null || git -C "$R" fetch -q origin "$c"; done
enc=$(git -C "$R" show $N:protocolo/joana-integral/v183/joana_integral_v1_8_3_encaminhar.sql); ret=$(git -C "$R" show $RN:protocolo/joana-integral/retorno-nativo/sql/retorno_nativo.sql)
bloco() { awk -v ini="$2" 'index($0, ini)==1{p=1} p{print} p&&(ini ~ /^create function/ ? /\$f\$;[ \t]*(--.*)?$/ : /\);[ \t]*(--.*)?$/){exit}' <<<"$1"; }
cat <<'S'
create schema estudio_joana; create schema joana_memoria;
create table estudio_joana.pedidos (protocolo text primary key);
create table estudio_joana.eventos (protocolo text not null, seq bigint not null, autor text not null, tipo text not null, texto text not null, primary key (protocolo, seq));
create function joana_memoria._so_insercao() returns trigger language plpgsql as $f$ begin raise exception 'só acréscimo'; end $f$;
create table lab.assinado (codigo text primary key);
create function public.pts_central_d4(op text, p jsonb) returns jsonb language sql stable as $f$ select jsonb_build_object('autenticado', op = 'parecer_autenticado' and exists (select 1 from lab.assinado where codigo = p->>'codigo')) $f$;
S
bloco "$enc" 'create table joana_memoria.intencoes ('; bloco "$enc" 'create table joana_memoria.intencao_leituras ('
for f in _intencao_protegida _enc_norm _enc_nao_lida; do bloco "$enc" "create function joana_memoria.$f("; done; grep '^create trigger intencoes_protegidas' <<<"$enc"
bloco "$ret" 'create table joana_memoria.retornos ('; bloco "$ret" 'create table joana_memoria.retorno_ordens ('
for f in _ret_protegido _ret_consulta _ret_veto; do bloco "$ret" "create function joana_memoria.$f("; done; grep '^create trigger retornos_protegidos' <<<"$ret"
