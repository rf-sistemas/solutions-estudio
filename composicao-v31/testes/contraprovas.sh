#!/bin/bash
# bash composicao-v31/testes/contraprovas.sh   Cada defeito desfaz UMA das partes da soma, em cópia própria (os originais não são tocados); o caso indicado tem de cair. LOTE=3 por vez. SO=nome roda um.
AQUI=$(cd "$(dirname "$0")" && pwd); RZ=$(cd "$AQUI/../.." && pwd); V=$RZ/protocolo/joana-integral/v18; LOTE=${LOTE:-3}; O=$(mktemp -d); trap 'rm -rf "$O" "$V"/.mut-$$-*' EXIT
# nome | alvo | troca | casos rodados | caso que tem de cair
M=(
 "v31-sem-o-encaixe-do-d8|index.ts|s#correcao-operacao/mcp/operacao.ts#identificacao-operacao/mcp/operacao.ts#|^(CX-01|OI-)|CX-01"
 "v31-perde-as-2h|index.ts|s/new Date(aposJanela(Date.parse(ab.fim)))/new Date(ab.fim)/|^CX-0[12]|CX-01"
 "consulta-com-a-conta-antiga|index.ts|s/finalidade: a.finalidade }, prazo))/finalidade: a.finalidade }, null))/|^CX-05|CX-05"
 "sql-volta-a-barrar-impedimento|SV|s/not in ('recebida', 'sessao_iniciada', 'execucao')/not in ('recebida', 'sessao_iniciada', 'execucao', 'impedimento')/|^CX-04|CX-04"
 "sql-tira-da-p1-a-conclusao|SV|s/not in ('recebida', 'sessao_iniciada', 'execucao')/not in ('recebida', 'sessao_iniciada', 'execucao', 'conclusao')/|^CX-04|CX-04"
 "sql-aceita-receber-vencida|SV|s/not in ('recebida', 'sessao_iniciada', 'execucao')/not in ('sessao_iniciada', 'execucao')/|^CX-03|CX-03"
 "d8-promete-acionar-vencida|SC|s/ and coalesce(o.expira_em > now(), true))/)/|^CX-03|CX-03"
 "trava-de-antes-35d7eb0|SC|git:35d7eb005558ca1775da57de6057361a7e376b04|^(OI-10|CX-06)|OI-10"
 "trava-de-antes-na-gravacao-tardia|SC|git:35d7eb005558ca1775da57de6057361a7e376b04|^CX-06|CX-06"
 "trava-de-antes-nos-casos-do-d8|SC|git:35d7eb005558ca1775da57de6057361a7e376b04|^CO-1[78]|CO-17"
 "trava-basta-ter-o-codigo|SC|s/(parecida or perdida or not codigo/(parecida or not codigo/|^OI-10|OI-10"
 "trava-segura-trabalho-legitimo|SC|s/ and not coalesce(resultado, '{}') ? 'acionamento' and not coalesce(resultado->'ordem', '{}') ? 'acionamento' and/ and/|^CO-19|CO-19"
 "lista-volta-a-dizer-sem-efeito|SC|s/case when estado = 'falhou' and joana_op.conferir_em(ferramenta) is not null then/case when false then/|^OI-11|OI-11"
 "d8-nunca-aciona-a-gravada|SC|s/'acionar_pendente', o.estado = 'pendente' and/'acionar_pendente', false and/|^CX-02|CX-02"
)
[ -z "${SO:-}" ] || mapfile -t M < <(printf "%s\n" "${M[@]}" | grep -F "$SO|")
um() { IFS='|' read -r n alvo e resto <<< "${M[$1]}"; local casos=${resto%|*} cai=${resto##*|} d=$O/$1 v=$V/.mut-$$-$1 f; mkdir "$d"; cp -r "$V/mcp-estudio-v31" "$v"; cp "$RZ/validade-pos-janela/sql/validade.sql" "$d/SV"; cp "$RZ/correcao-operacao/sql/correcao.sql" "$d/SC"
  case $alvo in SV|SC) f=$d/$alvo;; *) f=$v/$alvo;; esac; cp "$f" "$d/orig"; case $e in git:*) git -C "$RZ" show "${e#git:}:correcao-operacao/sql/correcao.sql" > "$f";; *) sed -i "$e" "$f";; esac; chmod -R a+rX "$O"
  if cmp -s "$f" "$d/orig"; then echo "✖ $n: não entrou" > "$O/r$1"; else V31=$v SV=$d/SV SC=$d/SC PARTES=$([[ $cai = CO-* ]] && echo co || echo cx) CASOS=$casos PORTA=$((57700 + $1)) bash "$AQUI/rodar.sh" > "$d/s" 2>&1
    grep -qE "^✖ $cai" "$d/s" && echo "✔ $n: pego ($(grep -oE '^✖ (CX|OI|CO)-[0-9]+' "$d/s" | sort -u | sed 's/✖ //' | xargs))" > "$O/r$1" || { echo "✖ $n: ESCAPOU de $cai"; tail -8 "$d/s" | cut -c1-300; } > "$O/r$1"; fi; rm -rf "$v"; }
for ((i = 0; i < ${#M[@]}; i += LOTE)); do for ((k = i; k < i + LOTE && k < ${#M[@]}; k++)); do um $k & done; wait; done
cat "$O"/r* | tee "$O/tudo"; p=$(grep -c '^✔' "$O/tudo"); echo "pegos: $p de ${#M[@]}"; [ "$p" = "${#M[@]}" ]
