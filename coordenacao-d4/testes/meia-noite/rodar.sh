#!/bin/bash
# Uso (raiz do repositório): bash coordenacao-d4/testes/meia-noite/rodar.sh   Só laboratório. Meia-noite, reaplicação, reversão e preservação do R1-A.
source "$(dirname "$0")/../conjunto/base.sh"; set +e; F=0; N=0; A=acionamento-d4/sql/d4_acionamento.sql V=acionamento-d4/sql/dia_inteiro_volta.sql R=acionamento-d4/sql/r1a_credencial_volta.sql
ok() { N=$((N + 1)); if [ "$2" = "$3" ]; then echo "✔ $1"; else echo "✖ $1: esperado '${3:0:200}', obtido '${2:0:500}'"; F=1; fi; }; novo() { $PSQL -q -c "create database $1 template $2"; }
funcoes() { q $1 "select p.oid::regprocedure||' '||md5(pg_get_functiondef(p.oid))||' '||coalesce(p.proacl::text,'-') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('pts_hml','public','estudio_joana') and p.prokind='f' order by 1"; }
mudou() { diff <(funcoes $1) <(funcoes $2) | sed -nE 's/^< ([a-z0-9_.]+\.)?([a-z0-9_]+)\(.*/\2/p' | sort -u | paste -sd,; }
# base anterior: o mesmo banco com o d4_acionamento.sql da 3e2fb8c
git show 3e2fb8c:$A > "$TMP/antes.sql"; chmod a+r "$TMP/antes.sql"; novo antes junto; ap antes "$TMP/antes.sql"
soma() { q $1 "select md5(prosrc) from pg_proc where oid = 'pts_hml.d4_ac_janela(pts_hml.d4_ac_perfis,timestamptz)'::regprocedure"; }
ok "DI-01 a função é a do D7, letra por letra (soma que ele fixou), e é a única que muda" "$(soma junto) $(mudou junto antes)" "993a8487788e52655a7e4de694243e7b d4_ac_janela"
PF="insert into pts_hml.d4_ac_perfis (agente, apelido, papel, tipos, dias, hora_ini, hora_fim, ativo, registro_commit) values ('desenvolvedor-6','D6','executor','{executar}','{1,2,3,4,5,6,7}','00:00','24:00',true,'teste') on conflict (agente) do update set dias=excluded.dias, hora_ini=excluded.hora_ini, hora_fim=excluded.hora_fim"
novo p1 junto; q p1 "$PF" >/dev/null; novo p0 antes; q p0 "$PF" >/dev/null
parados() { q $1 "select count(*) from pts_hml.d4_ac_perfis x, generate_series(0,2880) m, lateral (select timestamptz '2026-12-25 12:00 America/Bahia' + m*interval '1 minute' t) z where agente='desenvolvedor-6' and coalesce(pts_hml.d4_ac_janela(x, t) < t + interval '25 minutes', true)"; }
ok "DI-02 duas meias-noites, minuto a minuto: nenhum parado; na 3e2fb8c, 24 por noite" "$(parados p1) $(parados p0)" "0 48"
J() { q p1 "select coalesce(to_char(pts_hml.d4_ac_janela(jsonb_populate_record(x, '{\"dias\":[1,2,3,4,5]}'), '$1 America/Bahia') at time zone 'America/Bahia','DD HH24:MI'),'fechada') from pts_hml.d4_ac_perfis x where agente='desenvolvedor-6'"; }
ok "DI-03 com o fim de semana fora: fecha na meia-noite de sexta e reabre na de segunda" "$(J '2026-12-25 23:59')|$(J '2026-12-26 00:00')|$(J '2026-12-27 23:59')|$(J '2026-12-28 00:00')" "26 00:00|fechada|fechada|02 00:00"
um p1 $A; ok "DI-04 reaplicar d4_acionamento.sql mantém tudo igual, inclusive o perfil" "$(diff <(funcoes p1) <(funcoes junto)) $(parados p1)" " 0"
novo r1 junto; ok "DI-05 a volta da regra devolve a função da 3e2fb8c, e só ela" "$(um r1 $V; diff <(funcoes r1) <(funcoes antes))" ""; ok "DI-06 repetir a volta é recusado" "$(um r1 $V | grep -c 'nada a desfazer')" 1
um r1 $A; ok "DI-07 reaplicar d4_acionamento.sql religa a regra" "$(diff <(funcoes r1) <(funcoes junto))" ""
novo r2 junto; um r2 $R; ok "DI-08 voltar o R1-A não mexe no dia inteiro" "$(soma r2) $(mudou r2 junto)" "993a8487788e52655a7e4de694243e7b d4_ac_credencial"; um r2 $A; ok "DI-09 religar o R1-A não apaga o dia inteiro (era o risco)" "$(diff <(funcoes r2) <(funcoes junto))" ""
novo r3 junto; um r3 $V; ok "DI-10 voltar o dia inteiro não mexe no R1-A" "$(mudou r3 junto) $(q r3 "update pts_hml.emissores set expira_em = now() where id = 'd3-hml'" >/dev/null; q r3 "select left(pts_hml.d4_ac_credencial('desenvolvedor-3'), 34)")" "d4_ac_janela credencial: emissor do D3 vencido."
novo r4 d1_d4; ok "DI-11 a volta inteira do roteiro continua deixando só as peças do D1" "$(voltar r4 "$NOVOS"; novo r5 hoje; varios r5 $D1_IDA; diff <(funcoes r4) <(funcoes r5))" ""
I=43364dd33e46bdc988cf82df3c249ec861a1836c; for f in ajuste_coordenacao ajuste_coordenacao_volta; do git show $I:integracao-comunicacao-d4/sql/$f.sql > "$TMP/$f.sql"; chmod a+r "$TMP/$f.sql"; done
novo r6 junto; ok "DI-12 o ajuste da integração da comunicação (43364dd) entra e volta sobre este commit" "$(um r6 "$TMP/ajuste_coordenacao.sql"; mudou r6 junto; um r6 "$TMP/ajuste_coordenacao_volta.sql"; diff <(funcoes r6) <(funcoes junto))" "pts_d4_coordenacao"
node --test --experimental-strip-types --no-warnings --test-reporter=spec coordenacao-d4/testes/meia-noite/meia-noite.test.mjs > "$TMP/mn" 2>&1 || F=1; sed '/failing tests/,$d' "$TMP/mn" | grep -E '^(✔|✖) MN-' | sed 's/ ([0-9.]*ms)//'; sed -n '/failing tests/,$p' "$TMP/mn"
[ $F = 0 ] && echo "tudo aprovado: $N conferências no banco e $(grep -c '^✔ MN-' "$TMP/mn") casos com acionamento" || echo "HÁ REPROVADOS"; exit $F
