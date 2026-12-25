#!/bin/bash
# D8 · instalar e voltar com as quatro versões juntas. Uso (raiz): DENO=... DENO29=... DEPS=... bash alertas-vigia-d8-validacao-v31/testes/instalacao.sh
source "$(dirname "$0")/base.sh"; LIGA=$A/sql/avisos_vigia_ligar.sql DESL=$A/sql/avisos_vigia_desligar.sql VOLTA=$A/sql/avisos_vigia_volta.sql
CONF=$(tira $R4/sql/conferir_conjunto.sql); conta4() { $PSQL -d $1 -At -f "$CONF" | grep -v '^passo 13' | cut -d'|' -f2 | sort | uniq -c | tr -s ' \n' ' '; }
conta31() { $PSQL -d $1 -At -f "$V31/correcao-operacao/sql/conferir.sql" | grep -c '|t$'; }; bd() { $PSQL -q -c "create database $1 template $2"; }
ok "IR-01 o banco montado é o do pacote D4 8712f73 (112 funções), sem os alertas e com eles e a v31" "$(conta4 semd8)/$(conta4 soma)" " 112 t / 112 t "
ok "IR-02 conferência do D1 para a v31 com os alertas instalados: 6 de 6" "$(conta31 soma)" 6
bd so31 semd8; instala31 so31; antes=$(retrato so31); bd av semd8; ap av $A/sql/avisos_vigia.sql; instala31 av; ok "IR-03 alertas antes ou depois da v31: o mesmo banco" "$([ "$(retrato av)" = "$(retrato soma)" ] && echo igual)" igual
bd c4 vigia; ap c4 $A/sql/avisos_vigia.sql; instala4 c4; instala31 c4; ok "IR-04 alertas antes do pacote do D4: o mesmo banco" "$([ "$(retrato c4)" = "$(retrato soma)" ] && echo igual)" igual
bd r1 soma; r=$(aplica r1 $LIGA chave_push=Babc; aplica r1 $DESL; aplica r1 $VOLTA); ok "IR-05 ligar, desligar e remover os alertas: o banco com D7, D4 e v31 fica idêntico ao de antes" "$r$([ "$(retrato r1)" = "$antes" ] && echo igual)" igual
bd r2 soma; aplica r2 $LIGA chave_push=Babc; bd ref semd8; ap ref $A/sql/avisos_vigia.sql; aplica ref $LIGA chave_push=Babc
r=$(aplica r2 "$V31/correcao-operacao/sql/volta.sql"; aplica r2 "$V31/validade-pos-janela/sql/validade_volta.sql"; aplica r2 "$V31/identificacao-operacao/sql/volta.sql"); ok "IR-06 voltar o SQL da v31 com os alertas ligados: aceito, e o resto fica idêntico" "$r$([ "$(retrato r2)" = "$(retrato ref)" ] && echo igual)" igual
bd ref4 vigia; ap ref4 $A/sql/avisos_vigia.sql; aplica ref4 $LIGA chave_push=Babc; r=$(for n in 19 18 03 02 01; do aplica r2 "$(tira "$(passo4 $n 3)")"; done); ok "IR-07 voltar em seguida os passos 19, 18, 03 (CN-1), 02 e 01 do D4 com os alertas ligados: aceito, e o resto fica idêntico" "$r$([ "$(retrato r2)" = "$(retrato ref4)" ] && echo igual)" igual
r=$(q r2 "insert into prova_eventos.assinaturas (id, user_id, nome, url, host, segredo, verificada_em, refresh_before) values ('lab', gen_random_uuid(), 'solutions.estudio.vigia', 'https://x.invalid', 'x.invalid', 'x', now(), now() + interval '1 hour')"; q r2 "insert into pts_hml.alertas (chave, tipo, detalhe) values ('d7:futuro:1', 'x', 'x')"; q r2 "select r->>'erros', (select count(*) from vigia_d8.envios where canal = 'joana') from vigia_d8.ciclo() r"; q r2 "select count(*) from vigia_d8.envios where canal = 'joana'")
ok "IR-08 … e, depois das duas voltas, um alerta novo ainda sai para a Joana, sem erro" "$(echo $r)" "INSERT 0 1 INSERT 0 1 {}|0 1"
aplica r2 $DESL; aplica r2 $VOLTA; ok "IR-09 tirados também os alertas, sobra só o laboratório do D7, idêntico" "$([ "$(retrato r2)" = "$(retrato vigia)" ] && echo igual)" igual
ok "IR-10 nada de outro desenvolvedor mudou: as árvores usadas são as dos commits" "$(git diff --name-only $D7C -- adaptadores-d4-d8 | head -2)$(git diff --name-only $D4C -- integracao-comunicacao-d4 coordenacao-d4 acionamento-d4 | head -2)$(mkdir "$W/d8" && git -C "$RAIZ" archive $D8C $A | tar -x -C "$W/d8" && diff -rq "$W/d8/$A" $A | head -2)$(git -C "$V31" status --porcelain | head -2)" ""
exit $F
