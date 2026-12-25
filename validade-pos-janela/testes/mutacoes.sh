#!/bin/bash
# bash validade-pos-janela/testes/mutacoes.sh   Mutações: cada uma desfaz uma parte da v30.1 ou do SQL, em cópia própria (os originais não são tocados); a suíte tem que acusar todas. LOTE=3 por vez. SO=nome roda uma.
AQUI=$(cd "$(dirname "$0")" && pwd); RZ=$(cd "$AQUI/../.." && pwd); V=$RZ/protocolo/joana-integral/v18; LOTE=${LOTE:-3}; O=$(mktemp -d); trap 'rm -rf "$O" "$V"/.mut-$$-*' EXIT
M=(
 "edge-sem-prazo|index.ts|s/new Date(aposJanela(Date.parse(ab.fim)))/new Date(ab.fim)/"
 "edge-sem-limite-da-delegacao|validade.ts|s/max !== null \&\& expira - emitida > max/false/"
 "consulta-pelo-fim-da-janela|index.ts|s/finalidade: a.finalidade }, prazo))/finalidade: a.finalidade }, null))/"
 "consulta-so-no-saldo-da-janela|janela-leitura.ts|s/vigente \&\& util(t),/vigente \&\& fim! - t >= validadeMin * 60000,/"
 "consulta-promete-depois-do-fim|janela-leitura.ts|s/proximo >= fim || //"
 "sql-sem-recusa|SQL|s/raise exception 'central: ordem vencida/raise notice 'ordem vencida/"
 "sql-bloqueia-a-central|SQL|s/if new.por = 'central' or new.fase not in ('recebida', 'sessao_iniciada', 'execucao')/if new.fase not in ('recebida', 'sessao_iniciada', 'execucao', 'impedimento')/"
 "sql-volta-a-barrar-impedimento|SQL|s/not in ('recebida', 'sessao_iniciada', 'execucao')/not in ('recebida', 'sessao_iniciada', 'execucao', 'impedimento')/"
 "sql-volta-a-barrar-conclusao|SQL|s/not in ('recebida', 'sessao_iniciada', 'execucao')/not in ('recebida', 'sessao_iniciada', 'execucao', 'conclusao')/"
 "sql-esquece-a-execucao|SQL|s/not in ('recebida', 'sessao_iniciada', 'execucao')/not in ('recebida', 'sessao_iniciada')/"
 "sql-sem-exigir-a-p1|SQL|s/if not exists (select 1 from pg_trigger/if false and not exists (select 1 from pg_trigger/;s/is distinct from '5e40/is null and '1' = '5e40/"
 "sql-aceita-p1-desligada|SQL|s/ and tgenabled = 'O'//"
)
uma() { IFS='|' read -r n alvo e <<< "${M[$1]}"; local d=$O/$1 v=$V/.mut-$$-$1 f; mkdir -p "$d"; cp "$AQUI"/../sql/*.sql "$d"; cp -r "$V/mcp-estudio-v30" "$v"; f=$([ "$alvo" = SQL ] && echo "$d/validade.sql" || echo "$v/$alvo"); cp "$f" "$d/original"; sed -i "$e" "$f"
  cmp -s "$f" "$d/original" && { echo "$n: NÃO APLICADA" > "$O/r$1"; return; }
  if S=$d V30=$v SO_VP=1 PORTA=$((57500 + $1)) bash "$AQUI/rodar.sh" > "$d/out" 2>&1; then echo "$n: SOBREVIVEU" > "$O/r$1"; else p=$(grep -oE '^✖ (VP-[0-9]+|IN [a-z0-9_]+)' "$d/out" | sort -u | sed 's/✖ //' | tr '\n' ' '); [ -n "$p" ] && echo "$n: pega ($p)" > "$O/r$1" || { echo "$n: NÃO RODOU" > "$O/r$1"; cp "$d/out" "${TMPDIR:-/tmp}/mutacao-$n.txt"; grep -v "^✔\|^VP-" "$d/out" | tail -12 >&2; }; fi; rm -rf "$v"; }
[ -z "${SO:-}" ] || { mapfile -t M < <(printf "%s\n" "${M[@]}" | grep -F "$SO|"); }
for ((i = 0; i < ${#M[@]}; i += LOTE)); do for ((k = i; k < i + LOTE && k < ${#M[@]}; k++)); do uma $k & done; wait; done
for ((i = 0; i < ${#M[@]}; i++)); do cat "$O/r$i"; done | tee "$O/tudo"; p=$(grep -c ': pega' "$O/tudo"); echo "mutações pegas: $p/${#M[@]}"; [ "$p" = "${#M[@]}" ]
