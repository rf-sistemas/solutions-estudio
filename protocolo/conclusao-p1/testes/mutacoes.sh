#!/bin/bash
# Defeitos plantados numa CÓPIA da guarda; cada um tem de derrubar o caso indicado. Um servidor só, um banco por defeito. Uso (raiz): bash protocolo/conclusao-p1/testes/mutacoes.sh
source "$(dirname "$0")/base.sh"; set +e; n=0; M=$TMP/mut; mkdir $M; LOTE=${LOTE:-4}
mut() { # nome | caso | texto a trocar | troca
  n=$((n+1)); local k=$n nome=$1 caso=$2; DE="$3" POR="$4" node -e 'const fs=require("fs"),s=fs.readFileSync(process.argv[1],"utf8"),{DE,POR}=process.env;if(s.split(DE).length!==2){console.error("âncora: "+DE);process.exit(1)}fs.writeFileSync(process.argv[2],s.replace(DE,()=>POR))' "$TMP/p1.sql" $M/$k.sql || { echo "✖ $nome: âncora" > $M/r$k; return; }
  chmod -R a+rX $M; ( $PSQL -q -c "create database p1_m$k template p1_antes"; $PSQL -d p1_m$k -q -v ON_ERROR_STOP=1 -f $M/$k.sql > $M/a$k 2>&1 || { echo "✖ $nome: não aplica" > $M/r$k; exit; }
    P1_MOLDE=p1_m$k P1_SQL=$M/$k.sql timeout 90 node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$caso " $P1/testes/p1.test.mjs > $M/s$k 2>&1
    if grep -q "^✖ $caso " $M/s$k; then echo "✔ pego por $caso: $nome"; else echo "✖ NÃO pego por $caso: $nome"; fi > $M/r$k ) &
  while [ "$(jobs -rp | wc -l)" -ge $LOTE ]; do wait -n; done; }
mut "não confere recebimento" P1-01 "or not exists (select 1 from pts_hml.ordem_atividade a where" "or false and not exists (select 1 from pts_hml.ordem_atividade a where"
mut "'execucao' vale como recebimento" P1-01 "a.fase in ('recebida','sessao_iniciada') and a.por" "a.fase in ('recebida','sessao_iniciada','execucao') and a.por"
mut "não confere a validade" P1-02 "if clock_timestamp() >= vale then" "if false then"
mut "só a coluna expira_em" P1-02 "least(o.expira_em, (o.ord->>'expira_em')::timestamptz)" "o.expira_em"
mut "ordem sem validade passa" P1-02 "if vale is null then" "if false then"
mut "recebimento de qualquer emissor serve" P1-03 " and a.por = new.por" ""
mut "quem conclui não precisa ser o dono do canal" P1-03 "c.agente = o.para and c.emissor = new.por" "c.agente = o.para"
mut "conclusão em nome de outro agente" P1-03 " or new.agente is distinct from o.para" ""
mut "retomada não zera o recebimento" P1-04 "a.fase in ('retomada','impedimento')" "a.fase in ('impedimento')"
mut "impedimento não zera o recebimento" P1-04 "a.fase in ('retomada','impedimento')" "a.fase in ('retomada')"
mut "só 'recebida' vale (quebra fluxo lícito)" P1-05 "a.fase in ('recebida','sessao_iniciada') and a.por" "a.fase in ('recebida') and a.por"
mut "encerrada aceita de novo" P1-06 "if o.estado in ('concluida','cancelada','recusada') then" "if false then"
mut "sem travar a ordem" P1-19 "where id = new.ordem for no key update;" "where id = new.ordem;"
mut "sem travar a tarefa antes da ordem" P1-08 "perform 1 from pts_hml.tarefas where id = o.tarefa for update;" ""
mut "hora do início da transação" P1-09 "clock_timestamp()" "now()"
mut "credencial sem a exceção" P1-11 "if new.por = 'central' and o.classe is not distinct from 'credencial' then return new; end if;" ""
mut "exceção para tudo que a Central grava" P1-11 "new.por = 'central' and o.classe is not distinct from 'credencial'" "new.por = 'central'"
mut "exceção para toda ordem de credencial" P1-11 "new.por = 'central' and o.classe is not distinct from 'credencial'" "o.classe is not distinct from 'credencial'"
mut "julga todas as fases" P1-14 "for each row when (new.fase = 'conclusao')" "for each row"
mut "instala sobre base desconhecida" P1-16 "raise exception 'P-1 NÃO INSTALADO" "raise notice 'P-1 NÃO INSTALADO"
wait; cat $(ls $M/r* | sort -V); p=$(cat $M/r* | grep -c "^✔ pego"); echo "defeitos pegos: $p de $n"; [ "$p" = "$n" ]
