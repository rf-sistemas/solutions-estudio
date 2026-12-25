# D8 · chamado por rodar.sh (NOVAS=1 CONJUNTO=1): instalação do adaptador junto da comunicação consolidada (D4 39df072) e da vigia nova (D7 a9b6654).
git show $R39/sql/conferir_conjunto.sql > "$TMP/conferir.sql"; chmod a+r "$TMP/conferir.sql"; O7=$D7/operacao
conta() { $PSQL -d $1 -At -f "$TMP/conferir.sql" | cut -d'|' -f2 | sort | uniq -c | tr -s ' \n' ' '; }
ok "CJ-01 o banco montado aqui tem as 112 funções do conjunto do D4" "$(conta d8vigia)" " 112 t "
$PSQL -q -c "create database c1 template d8vigia" -c "create database c2 template semcom"; antes=$(retrato c1)
ok "CJ-02 o adaptador instala por cima do conjunto" "$(aplica c1 $SQL)" ""; aplica c1 $A/sql/avisos_vigia_ligar.sql chave_push=Babc; ok "CJ-03 instalado e ligado, as 112 funções seguem iguais" "$(conta c1)" " 112 t "
ok "CJ-04 adaptador antes, comunicação depois: aceito, o mesmo banco" "$(aplica c2 $SQL; comunicacao c2; aplica c2 $A/sql/avisos_vigia_ligar.sql chave_push=Babc; [ "$(retrato c2)" = "$(retrato c1)" ] && echo igual)" igual
# trocar a vigia de 9f98387 pela a9b6654 com o adaptador no ar: volta da antiga, instala a nova
$PSQL -q -c "create database c3 template semcom"; for f in vigia vigia_volta; do git show 9f98387:$O7/$f.sql > "$TMP/$f.antiga.sql"; done; chmod a+r "$TMP"/*.antiga.sql
aplica c3 $O7/vigia_volta.sql; aplica c3 "$TMP/vigia.antiga.sql"; r=$(aplica c3 $SQL; aplica c3 $A/sql/avisos_vigia_ligar.sql chave_push=Babc; q c3 "insert into pts_hml.config (chave, valor) values ('d7_vigia', '{\"ligado\": true}')" >/dev/null
  aplica c3 "$TMP/vigia_volta.antiga.sql"; q c3 "select vigia_d8.ciclo()->'erros' ? 'situacao'"; aplica c3 $O7/vigia.sql; q c3 "select pts_hml.d7_vigia() ? 'avisos_novos'"; q c3 "select coalesce(vigia_d8.ciclo()->>'erros', '{}')")
ok "CJ-05 vigia antiga trocada pela nova com o adaptador ligado: no intervalo ele registra que não leu, e volta sem reinstalar" "$(echo $r)" "t t {}"
aplica c1 $A/sql/avisos_vigia_desligar.sql; aplica c1 $A/sql/avisos_vigia_volta.sql; ok "CJ-06 desligar e remover: o conjunto fica idêntico ao de antes" "$([ "$(retrato c1)" = "$antes" ] && echo igual)" igual
ok "CJ-07 a borda de eventos do D1 em que a proposta encaixa é a que o conjunto mantém (v0.3)" "$(git show 39df072:integracao-comunicacao-d4/testes/base.sh | grep -o 'V03=[0-9a-f]\{7\}')" V03=e085645
