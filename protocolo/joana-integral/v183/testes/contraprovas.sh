#!/bin/bash
# Cada proteção retirada tem de fazer o seu teste FALHAR. Cópias temporárias, um PG16 descartável por caso, 4 por vez.
set -uo pipefail; AQ=$(cd "$(dirname "$0")" && pwd); V=$(cd "$AQ/.." && pwd); W=$(mktemp -d); chmod 755 "$W"; trap 'rm -rf "$W"' EXIT; S=joana_integral_v1_8_3_encaminhar.sql; P=56100
caso() { local d=$W/$1; mkdir -p "$d"; cp -r "$V/funcao" "$V/$S" "$d/"; chmod -R a+rX "$d"
  A="$3" B="$4" node -e 'const fs=require("fs"),f=process.argv[1],t=fs.readFileSync(f,"utf8"),{A,B}=process.env;if(t.split(A).length!==2)process.exit(1);fs.writeFileSync(f,t.split(A).join(B))' "$d/$2" || { echo "✖ $1: a mutação não casa"; return; }
  PORTA=$6 SQL183="$d/$S" FUNCAO="file://$d/funcao/" FILTRO="^$5" bash "$AQ/rodar.sh" > "$d/saida" 2>&1; local f; f=$(grep -oE '^✖ (EN|SQ)-[0-9]+' "$d/saida" | cut -c5- | sort -u | paste -sd' ')
  grep -q '^total' "$d/saida" && [ -n "$f" ] && echo "✔ $1 → falha $f" || echo "✖ $1 → $(tail -1 "$d/saida")"; }
n=0; m() { P=$((P + 1)); caso "$@" $P & n=$((n + 1)); [ $((n % 4)) = 0 ] && wait; }
{
m sem-titular $S "if titular is null or pd.solicitante::text <> titular or" "if" EN-08
m sem-escopo $S "if j.escopo is not null and not (j.escopo ? p_tarefa) then" "if false then" "EN-10 escopo"
m sem-saldo-e-orcamento $S "if not (s->>'pode')::boolean then" "if false then" "EN-10 custo"
m sem-chave-unica $S "if i.tarefa is not null or i.estado = 'cancelada' then" "if false then" EN-04
m sem-reserva $S "if i.reserva_ate > clock_timestamp() then" "if false then" EN-21
m acionada-sem-aceite $S "where a.ordem = o.id and a.resultado = 'aceito')," "where a.ordem = o.id)," EN-07
m ordem-id-novo-a-cada-tentativa $S "novo := case when o.id is null then 'aguardando'" "novo := case when o.id is null then 'cancelada'" EN-06
m sem-interruptor funcao/encaminhar.mjs 'if (!s.ligado) e.resultado' 'if (false) e.resultado' EN-14
m consulta-oferece funcao/encaminhar.mjs 'if (classe !== "acao") return e;' '' EN-03
m sem-trava-de-promessa funcao/nucleo.mjs 'texto = cortarPromessas(texto, fatos());' '' EN-15
m sem-refazer-confirmacao funcao/nucleo.mjs 'if (enc?.oferecer && !resultado && !refezConf && RE_PEDE_CONFIRMACAO.test(texto))' 'if (false)' EN-16
m exclusiva-vira-acao funcao/encaminhar.mjs 'if (classe === "exclusiva")' 'if (false)' EN-13
wait; }
