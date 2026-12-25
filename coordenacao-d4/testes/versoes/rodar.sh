#!/bin/bash
# D4 · CD-A (parecer D3 778992e): versões incompatíveis da coordenação e do acionamento são recusadas. Uso (raiz): bash coordenacao-d4/testes/versoes/rodar.sh   Só laboratório.
source "$(dirname "$0")/../conjunto/base.sh"; set +e; F=0; N=0; A=acionamento-d4/sql/d4_acionamento.sql K=coordenacao-d4/sql/d4_coordenacao.sql VA=acionamento-d4/sql/d4_acionamento_volta.sql VK=coordenacao-d4/sql/d4_coordenacao_volta.sql
ok() { N=$((N + 1)); if [ "$2" = "$3" ]; then echo "✔ $1"; else echo "✖ $1: esperado '${3:0:200}', obtido '${2:0:500}'"; F=1; fi; }; novo() { $PSQL -q -c "create database $1 template $2"; }
retrato() { q $1 "select n.nspname||'.'||p.oid::regprocedure||' '||md5(pg_get_functiondef(p.oid))||' '||coalesce(p.proacl::text,'-') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('pts_hml','public','estudio_joana') and p.prokind='f' order by 1"
  q $1 "select tgrelid::regclass||' '||tgname||' '||tgenabled::text||' '||md5(pg_get_triggerdef(oid)) from pg_trigger where not tgisinternal order by 1"; q $1 "select c.oid::regclass||' '||c.relrowsecurity||' '||coalesce(c.relacl::text,'-') from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('pts_hml','public','estudio_joana') order by 1"
  q $1 "select conrelid::regclass||' '||conname||' '||pg_get_constraintdef(oid) from pg_constraint order by 1"; q $1 "select chave||' '||valor from pts_hml.config order by 1"; }
igual() { diff <(retrato $1) <(retrato $2) | head -5; }; linha13() { q $1 "$(cat coordenacao-d4/sql/conferir-antes.sql)" | sed -nE 's/^13\|[^|]*\|([tf])\|.*/\1/p'; }
de() { git show $1:$2 > "$TMP/$1-$(basename $2)"; chmod a+r "$TMP/$1-$(basename $2)"; echo "$TMP/$1-$(basename $2)"; }; recusa() { um $1 "$2" | grep -oE "INCOMPATÍVEL: [^.]*"; }
ANTIGO='INCOMPATÍVEL: o acionamento instalado é anterior ao R1-A' COANT='INCOMPATÍVEL: a coordenação instalada é anterior ao R1-A'
MEIO='^(decisao|coordenacao-d4/proposta|coordenacao-d4/sql/d4_canal)'; novo so1 hoje; varios so1 $D1_IDA; retrato so1 > "$TMP/so1"   # HML relatado + peças do D1, sem nada do D4 novo
# ---- instalação incompatível
novo a0 so1; ok "VC-01 coordenação sem acionamento: recusada, com o nome do que falta, e o banco não muda" "$(recusa a0 $K)$(linha13 a0) $(igual a0 so1)" "INCOMPATÍVEL: falta o acionamentot "
for s in 25bf7d2 ffbd1d7; do novo v$s so1; um v$s "$(de $s $A)"; aplicar v$s "$MEIO"; novo w$s v$s; ok "VC-02 coordenação nova sobre o acionamento da $s: recusada, e o banco não muda" "$(recusa w$s $K) $(igual w$s v$s)" "$ANTIGO "; ok "VC-03 a conferência acusa a $s (linha 13)" "$(linha13 w$s)" f
  um w$s $A; um w$s $K; [ $s = 25bf7d2 ] && { novo certo so1; um certo $A; aplicar certo "$MEIO"; um certo $K; }; ok "VC-04 recusada, o caminho indicado resolve: acionamento novo, depois coordenação" "$(igual w$s certo)$(linha13 w$s)" t
  novo x$s v$s; um x$s "$(de $s $K)"; novo y$s x$s; ok "VC-05 acionamento novo sobre a coordenação da $s: recusado, e o banco não muda" "$(recusa y$s $A) $(igual y$s x$s)" "$COANT "
  um y$s $VK; um y$s $A; um y$s $K; ok "VC-06 o caminho indicado resolve: volta da coordenação e os dois novos" "$(igual y$s certo)" ""; done
novo m1 certo; um m1 "$(de ffbd1d7 $A)"; ok "VC-07 acionamento antigo rodado por cima do par certo: o arquivo antigo não sabe recusar, mas a conferência acusa e a coordenação não reaplica" "$(linha13 m1) $(recusa m1 $K)" "f $ANTIGO"
novo m2 v25bf7d2; um m2 $A; um m2 "$(de 25bf7d2 $K)"; ok "VC-08 coordenação antiga rodada sobre o acionamento novo: a conferência acusa e o acionamento não reaplica" "$(linha13 m2) $(recusa m2 $A)" "f $COANT"
# ---- instalação correta
ok "VC-09 roteiro inteiro com as peças do D1: entra sem recusa (feito na montagem) e a conferência aprova" "$(linha13 d1_d4)" t
novo r71 so1; um r71 "$(de 71467be $A)"; aplicar r71 "$MEIO"; um r71 "$(de 71467be $K)"; ok "VC-10 o resultado é idêntico ao da 71467be: as correções aprovadas não mudaram" "$(igual certo r71)" ""
novo c1 certo; ok "VC-11 reaplicar os dois, em qualquer ordem, é aceito e não muda nada" "$(um c1 $A; um c1 $K; um c1 $K; um c1 $A; igual c1 certo)" ""
novo c2 r71; ok "VC-12 sobre a 71467be já instalada também" "$(um c2 $A; um c2 $K; igual c2 certo)" ""; novo c3 so1; um c3 "$(de 3e2fb8c $A)"; aplicar c3 "$MEIO"; ok "VC-13 acionamento da 3e2fb8c, que já tem o R1-A, é compatível" "$(um c3 $K; linha13 c3)" t
# ---- reversão
novo d1 certo; um d1 acionamento-d4/sql/r1a_credencial_volta.sql; um d1 acionamento-d4/sql/dia_inteiro_volta.sql; novo d2 d1; ok "VC-14 com o R1-A e o dia inteiro desfeitos de propósito, reaplicar a coordenação é aceito e não os religa" "$(um d2 $K; igual d2 d1)$(linha13 d2)" t
novo e1 d1_d4; ok "VC-15 volta inteira do roteiro: só as peças do D1" "$(voltar e1 "$NOVOS"; diff <(retrato e1) "$TMP/so1")" ""; ok "VC-16 e instalar de novo depois da volta dá o mesmo banco" "$(aplicar e1 "$NOVOS"; igual e1 d1_d4)" ""
# ---- defeitos plantados: sem cada trava, a mistura entra
sed '/^-- CD-A/,/^end \$\$;/d' $K > "$TMP/k.sql"; sed '/^-- CD-A/,/^end \$\$;/d' $A > "$TMP/a.sql"; chmod a+r "$TMP"/[ka].sql; novo f1 vffbd1d7; ok "VC-17 contraprova: sem a trava, a coordenação entra pela metade (o CD-A)" "$(um f1 "$TMP/k.sql"; linha13 f1)" f
novo f2 xffbd1d7; ok "VC-18 contraprova: sem a trava, o acionamento entra sobre a coordenação antiga" "$(um f2 "$TMP/a.sql"; linha13 f2)" f
I=43364dd33e46bdc988cf82df3c249ec861a1836c; novo g1 d1_d4; ok "VC-19 o ajuste da integração da comunicação (43364dd) entra e volta" "$(um g1 "$(de $I integracao-comunicacao-d4/sql/ajuste_coordenacao.sql)"; um g1 $A; um g1 "$(de $I integracao-comunicacao-d4/sql/ajuste_coordenacao_volta.sql)"; igual g1 d1_d4)" ""
[ $F = 0 ] && echo "tudo aprovado: $N conferências" || echo "HÁ REPROVADOS"; exit $F
