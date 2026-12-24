#!/bin/bash
# Defeitos plantados numa CÓPIA; cada um tem de derrubar o caso indicado. Uso (raiz): bash protocolo/continuacao-eventos/testes/mutacoes.sh   LOTE=3 de cada vez.
set -uo pipefail; cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"; CE=protocolo/continuacao-eventos; T=$(mktemp -d); trap 'rm -rf "$T" $CE/nucleo/.mut-*.mjs' EXIT; n=0; LOTE=${LOTE:-3}
mut() { # nome | sql ou mjs | caso | texto a trocar | troca
  n=$((n+1)); local k=$n nome=$1 tipo=$2 caso=$3 de=$4 por=$5 f
  if [ $tipo = sql ]; then f=$T/$k.sql; cp $CE/sql/continuacao_eventos.sql $f; else f=$CE/nucleo/.mut-$k.mjs; cp $CE/nucleo/continuar.mjs $f; fi   # o mjs fica ao lado do original por causa dos imports
  DE="$de" POR="$por" node -e 'const fs=require("fs"),f=process.argv[1],s=fs.readFileSync(f,"utf8"),{DE,POR}=process.env;if(s.split(DE).length!==2){console.error("âncora não única: "+DE);process.exit(1)}fs.writeFileSync(f,s.replace(DE,()=>POR))' $f || { echo "✖ $nome: âncora" > "$T/r$k"; return; }
  chmod -R a+rX "$T"; ( if [ $tipo = sql ]; then export CE_SQL=$f; else export CE_NUCLEO=$f; fi; PORTA=$((55900+k)) PARTES=1 bash $CE/testes/rodar.sh "$caso " > "$T/s$k" 2>&1
    if grep -q "^✖ $caso " "$T/s$k"; then echo "✔ pego por $caso: $nome"; else echo "✖ NÃO pego por $caso: $nome"; tail -3 "$T/s$k"; fi > "$T/r$k" ) &
  [ $((n % LOTE)) = 0 ] && wait; }
mut "ordem cancelada ou em curso libera" sql CE-18 "if o.estado <> 'concluida' then return false; end if;" ""
mut "outra sessão em curso não segura" sql CE-18 "if exists (select 1 from ordens x where x.para = p_agente and x.estado in ('acionada', 'recebida', 'em_execucao')) then return false; end if;" ""
mut "acionamento que falhou libera o intervalo" sql CE-18 "ac.id is null or ac.resultado <> 'aceito'" "ac.id is null"
mut "conclusão de antes do acionamento libera" sql CE-18 "or a.em < ac.em" ""
mut "conclusão gravada por qualquer um libera" sql CE-18 " and c.emissor = a.por" ""
mut "ENTREGA sem conferir o ramo libera" sql CE-13 "m is null or right(m[2], length(o.ordem_id) + 1) not in ('/' || lower(o.ordem_id), '-' || lower(o.ordem_id))" "m is null"
mut "parecer sem Ed25519 libera o D3" sql CE-14 "return coalesce((pts_hml.d4_co_parecer(o.ordem_id)->>'valido')::boolean, false);" "return true;"
mut "nasce com o intervalo solto" sql CE-01 "if pts_hml.cfg('d1_intervalo_por_conclusao') is distinct from 'true'::jsonb then return false; end if;" ""
mut "linha forjada na fila é aceita" sql CE-16 "on a.id = f.atividade and a.ordem = f.ordem and a.fase = f.fase and a.agente = f.agente" "on a.ordem = f.ordem and a.agente = f.agente"
mut "quem perdeu a reserva conclui" sql CE-07 "e.atividade = x.key::bigint and e.dono = p->>'dono' and e.situacao = 'em_rodada'" "e.atividade = x.key::bigint"
mut "sem limite de tentativas" sql CE-08 "where tentativas >= lim and" "where false and"
mut "campainha derruba a Central" sql CE-20 "exception when others then return null; end" "end"
mut "campainha para qualquer endereço" sql CE-20 "u ~ '^https://[a-z0-9]{20}\\.supabase\\.co/functions/v1/[a-z0-9-]+\$'" "u is not null"
mut "evento anda sem janela" mjs CE-10 "a?.vigente && a.tarefas.includes(e.tarefa)" "true"
mut "vez ocupada conta como tratada" mjs CE-06 "const parou = !r.executou ? r.motivo : " "const parou = !r.executou ? null : "
mut "queda perde o evento" mjs CE-07 "await voltar(eventos.length ? eventos : todos, m);" ""
wait; cat $(ls "$T"/r* | sort -V); p=$(cat "$T"/r* | grep -c "^✔ pego por"); echo "defeitos pegos: $p de $n"; [ "$p" = "$n" ]
