#!/bin/bash
# Defeitos plantados nas correções CX-1 a CX-4: cada um tira a correção numa cópia e o caso indicado tem de reprovar. Uso (raiz): bash coordenacao-d4/testes/conjunto/mutacoes.sh
source "$(dirname "$0")/base.sh"; set +e; n=0; pegos=0; K=coordenacao-d4/sql/d4_coordenacao.sql A=acionamento-d4/sql/d4_acionamento.sql
prova() { local r; r=$(node --test --experimental-strip-types --no-warnings --test-reporter=tap --test-name-pattern="^$1 " coordenacao-d4/testes/conjunto/conjunto.test.mjs); grep -qE "^ok [0-9]+ - $1 " <<< "$r"; }
planta() { # nome, arquivo, trecho, troca, caso
  n=$((n + 1)); A_="$3" B_="$4" node -e 'const f=require("fs"),t=f.readFileSync(process.argv[1],"utf8");if(t.split(process.env.A_).length!==2)process.exit(3);f.writeFileSync(process.argv[2],t.replace(process.env.A_,()=>process.env.B_))' "$2" "$TMP/m$n.sql" || { echo "✖ $1: trecho não encontrado uma vez"; return; }
  chmod a+r "$TMP/m$n.sql"; $PSQL -q -c "create database mu$n template junto"; ap mu$n "$TMP/m$n.sql"; if JC_BASE=mu$n prova $5; then echo "✖ $1: SOBREVIVE ($5)"; else echo "✔ $1: pega ($5)"; pegos=$((pegos + 1)); fi; }
for x in JC-03 JC-04 JC-07 JC-08; do prova $x && echo "✔ CONTROLE $x sem defeito passa" || { echo "✖ CONTROLE $x"; exit 1; }; done
planta "CX-2 a conclusão trava a ordem antes da tarefa" $K "  if new.fase = 'conclusao' then" "  if false then" JC-03
planta "CX-2 o mesmo no concluir de D4 a D8" $A "    if op = 'concluir' then   -- CX-2" "    if false then   -- CX-2" JC-04
planta "CX-3 auditoria sai sem validade para o despertar" $K "if pr.autorizada_ate < now() + make_interval(mins => minimo)" "if false" JC-08
planta "CX-4 a conversa não diz que a auditoria parou" $K "in ('conclusao','impedimento') and e1.tipo" "in ('conclusao') and e1.tipo" JC-07
sed '/^-- CX-1/,/^  raise exception .PARAR: o ritmo/d' autonomia-d4/sql/d4_central_seguro.sql > "$TMP/s20.sql"; chmod a+r "$TMP/s20.sql"; $PSQL -q -c "create database mus template junto"; n=$((n + 1))
um mus "$TMP/s20.sql"; [ "$(q mus "select prosrc like '%d1_no_intervalo%' from pg_proc where oid = 'public.pts_central_d4(text,jsonb)'::regprocedure")" = f ] && { echo "✔ CX-1 sem a guarda, o S20 repetido apaga o ritmo: pega (JI-03)"; pegos=$((pegos + 1)); } || echo "✖ CX-1"
echo "defeitos pegos: $pegos de $n"; [ $pegos = $n ]
