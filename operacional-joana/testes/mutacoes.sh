#!/bin/bash
# Contraprova: cada regra retirada de propósito tem de derrubar o teste dela. M00 = controle (todos os casos usados passam). Uso: bash operacional-joana/testes/mutacoes.sh   (cerca de 40 s)
# Uma bancada só; cada defeito ganha a própria cópia desta pasta e o próprio banco-molde.
set -uo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); PORTA=${PORTA:-56200}; source "$AQUI/../../ritmo-central/testes/base.sh" > /dev/null; set +e; S=$(mktemp -d); trap 'parar_pg; rm -rf "$T" "$X" "$S"' EXIT; export AQUI S
um() { IFS='#' read -r n arq ex te <<< "$1"; d=$S/$n; mkdir "$d"; cp -r "$AQUI/.." "$d/operacional-joana"; f=$d/operacional-joana/$arq
  [ -z "$ex" ] || { sed -i -E "$ex" "$f"; ! cmp -s "$f" "$AQUI/../$arq" || { echo "✖ $n: o defeito não entrou"; return; }; }
  db=$(echo "$n" | tr M m); $PSQL -q -c "create database $db template ritmo" || return; $PSQL -d "$db" -q -v ON_ERROR_STOP=1 -f "$d/operacional-joana/sql/joana_operacional.sql" > "$d/sql" 2>&1 || { echo "✖ $n: o SQL não instala: $(grep -m1 ERROR "$d/sql")"; return; }
  case $te in MC*) t=mcp;; *) t=operacional;; esac; [ "$n" = M00 ] && t="mcp operacional"; : > "$d/saida"
  for x in $t; do MOLDE_OP=$db node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="^($te)" "$d/operacional-joana/testes/$x.test.mjs" 2>&1 | sed '/failing tests/,$d' | grep -E '^(✔|✖) (OP|MC|LT)' >> "$d/saida"; done
  ruins=$(grep -oE '^✖ [A-Z]+-[0-9]+' "$d/saida" | cut -c5- | sort -u | tr '\n' ' '); [ -s "$d/saida" ] || { echo "✖ $n: nenhum teste rodou"; return; }
  if [ "$n" = M00 ]; then [ -z "$ruins" ] && echo "✔ M00 controle passa ($(grep -c '^✔' "$d/saida") casos)" || echo "✖ M00 controle falhou: $ruins"; else [ -n "$ruins" ] && echo "✔ $n pego por $ruins" || echo "✖ $n ESCAPOU de $te"; fi; }
Q=sql/joana_operacional.sql; L=mcp/limite.ts
lista=("M00###OP-(01|03|05|09|11|12|14|15|16)|LT-01|MC-(0[1236789]|1[12])"
 "M01#$Q#s/^revoke all on function public\.joana_operacional\(jsonb\) from public, anon, authenticated;//#OP-05"
 "M02#$Q#s/language plpgsql stable security definer/language plpgsql volatile security definer/#OP-05"
 "M03#$Q#s/^        when g\.curso is not null then .*$//#OP-03"
 "M04#$Q#s/ and not g\.conclusao_ok$//#OP-01"
 "M05#$Q#s/^        when not coalesce\(\(g\.sal->>'pode'\)::boolean, false\) then .*$//#OP-03"
 "M06#$Q#s/pts_hml\._joana_limpar\(q\.detalhe, 300\)/left(q.detalhe, 300)/#OP-09"
 "M07#$Q#s/pts_hml\._joana_limpar\(coalesce\(q\.dados->>'texto', q\.dados->>'obs'\), 300\)/left(q.dados->>'texto', 300)/#OP-09"
 "M08#$Q#s/pts_hml\._joana_limpar\(t\.bloqueio, 120\)/t.bloqueio/#OP-09"
 "M09#$Q#s/pts_hml\._joana_limpar\(g\.sal->>'detalhe', 300\)/g.sal->>'detalhe'/#OP-09"
 "M10#$Q#s/pts_hml\._joana_limpar\(d\.detalhe, 200\)/left(d.detalhe, 200)/#OP-09"
 "M11#$Q#s/else pts_hml\._joana_nome\(m\[2\]\) end/else m[2] end/#OP-09"
 "M12#$Q#s/fd := nf = 0;/fd := true;/#OP-11"
 "M13#$Q#s/ed := ne = 0;/ed := true;/#OP-11"
 "M14#$Q#s/hn := pg_snapshot_xmin\(foto\)/hn := pg_snapshot_xmax(foto)/#OP-12"
 "M15#$Q#s/order by a\.id limit lf\)/order by a.id desc limit lf)/#OP-11"
 "M16#$Q#s/\(e\.gravado_em, e\.tarefa collate \"C\", e\.seq\) > \((.*), e_tar collate \"C\", e_seq\)/e.gravado_em > \1/#OP-11"
 "M17#$Q#s/if greatest\(h, hn, x\) > ux or .* then/if false then/#OP-14"
 "M18#$Q#s/elsif d < now\(\) - interval '48 hours' then/elsif false then/#OP-14"
 "M19#$Q#s/'em_execucao', 'impedida'\)$/'em_execucao', 'impedida') and o.criada_em > now() - interval '7 days'/#OP-15"
 "M20#$Q#s/\(b\.vencida, b\.id\) > \(ab_v, ab_id\)/b.id > ab_id/#OP-15"
 "M21#$Q#s/j\.escopo is null or j\.escopo \? t\.id/true/#OP-16"
 "M22#$Q#s/^  foreach r in array pats loop if .*$//#LT-01"
 "M23#mcp/operacional.ts#s/ : limpar\(v, 600\);/ : v;/#OP-09"
 "M24#$L#s/n: ger, menos/n: 1, menos/; s/Math\.max\(N\.length - cons, 1\)/1/#MC-02"
 "M25#$L#s/range\(sobra - 1, sobra - 1\)/range(0, 0)/#MC-06"
 "M26#$L#s/p\.escritas - p\.reserva_ordens/p.escritas/#MC-07"
 "M27#$L#s/ \|\| o\[k\] > 600//#MC-08"
 "M28#$L#s/\.eq\(\"ok\", true\)//#MC-09"
 "M29#$L#s/menos: \[LEITURA_CONSOLIDADA, CONEXAO\]/menos: [CONEXAO]/#MC-01"
 "M30#mcp/operacional.ts#s/CAMPOS\.filter\(\(k\) => k in r\)/Object.keys(r)/#MC-03"
 "M31#$L#s/r\.minuto \? MINUTO : HORA/HORA/#MC-07"
 "M32#$L#s/^  if \(conexoes\) R\.push.*$//#MC-07"
 "M33#$L#s/if \(o\.proposta \&\& conexoes\) \{ const l/if (false) { const l/#MC-11"
 "M34#$L#s/return L\.length \? L\.filter\(.*\)\.length : 1;/return 1;/#MC-11"
 "M35#$L#s/ \|\| o\.conexao_por_minuto < 120//#MC-08"
 "M36#$L#s/\"estudio_recebimento\", \"estudio_tratar\", //#MC-07"
 "M37#$L#s/ \+ \(r\.minuto \? antes : 0\)//#MC-12")
export -f um; printf '%s\0' "${lista[@]}" | xargs -0 -P "${PARALELO:-4}" -I{} bash -c 'um "$1"' _ {} | sort -k2 | tee "$S/m"
echo "pegos $(grep -cE '^✔ M(0[1-9]|[1-9])' "$S/m") de $((${#lista[@]} - 1))"; ! grep -q '^✖' "$S/m"
