#!/bin/bash
# bash protocolo/joana-integral/v182/testes/contraprovas.sh <worktree com ritmo-central/> <clone com e8b99c1 e 6eaef1c>
# Os testes novos têm de FALHAR com o código de antes (6eaef1c) e com cada proteção retirada. Cópias temporárias; bancos descartáveis, um por caso, em portas próprias.
set -uo pipefail; V=$(cd "$(dirname "$0")/.." && pwd); GS=$(cd "$1" && pwd); EST=$(cd "$2" && pwd); W=$(mktemp -d); chmod 755 "$W"; trap 'rm -rf "$W"' EXIT
SQL=joana_integral_v1_8_2_estado.sql; N=funcao/nucleo.mjs; porta=55900
caso() { # nome | arquivo | texto a trocar | novo texto | testes que têm de falhar (regex) ; texto vazio = arquivo de 6eaef1c
  local d=$W/$1; mkdir -p "$d"; cp -r "$V/." "$d/"
  if [ -z "$3" ]; then git -C "$EST" show "6eaef1c:protocolo/joana-integral/v182/$2" > "$d/$2"; [ "$2" = $N ] && echo 'export const validade = () => null;' >> "$d/$2"
  else A="$3" B="$4" node -e 'const fs=require("fs"),f=process.argv[1],t=fs.readFileSync(f,"utf8"),{A,B}=process.env;if(t.split(A).length!==2){console.error("mutação não casa: "+A);process.exit(1)}fs.writeFileSync(f,t.split(A).join(B))' "$d/$2" || { echo "✖ $1: mutação não aplicada"; return; }; fi
  if [ "$2" = $SQL ]; then PORTA=$6 bash "$d/testes/sql.sh" "$GS" "$EST" > "$d/saida" 2>&1; else node --test --test-reporter=spec "$d/testes/v182.test.mjs" > "$d/saida" 2>&1; fi
  local f; f=$(sed '/failing tests:/,$d' "$d/saida" | grep -oE '^✖ (SQ|JN)-[0-9]+' | cut -c5- | sort -u | paste -sd' ')
  local ok=1 t; grep -qE '^ℹ pass [1-9]' "$d/saida" || ok=; for t in $5; do grep -qw -- "$t" <<< "$f" || ok=; done; echo "$([ $ok ] && echo ✔ || echo ✖) $1 → falham: ${f:-nenhum} (esperado: $5)"
}
{
caso antes-sql-6eaef1c $SQL "" "" "SQ-06 SQ-07 SQ-08" 55901 &
caso antes-nucleo-6eaef1c $N "" "" "JN-10 JN-11 JN-12 JN-13 JN-14" &
caso sql-antigas-na-frente $SQL "pg as (select r.*, row_number() over (order by r.vencida, r.criada_em desc, r.id desc) n from r order by r.vencida, r.criada_em desc, r.id desc limit 40)" "pg as (select r.*, row_number() over (order by r.id) n from r order by r.id limit 40)" "SQ-07" 55902 &
caso sql-total-da-pagina $SQL "'total', (select count(*) from r)," "'total', (select count(*) from pg)," "SQ-07" 55903 &
wait
caso sql-sem-vencida $SQL "'vencida', coalesce(o.expira_em <= agora, false),   --" "'vencida', false, --" "SQ-08" 55904 &
caso sql-sem-titular $SQL "or pd.solicitante::text <> titular then" "then" "SQ-02 SQ-09" 55905 &
caso nucleo-sem-aviso $N "else if (total > mostradas)" "else if (false)" "JN-13 JN-14" &
caso nucleo-sem-ordenar $N "vencA(x) - vencA(y) || (Date.parse(y.criada_em) || 0) - (Date.parse(x.criada_em) || 0)" "0" "JN-13" &
caso nucleo-vencida-como-atual $N 'const venc = (o) => validade(o, e.lido_em) === "vencida";' 'const venc = (o) => false;' "JN-10 JN-11 JN-12" &
wait
}
