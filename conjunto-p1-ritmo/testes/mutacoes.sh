#!/bin/bash
# Contraprova: cada regra retirada tem de derrubar o teste dela. M00 é o controle. PARALELO=4 por padrão.
source "$(dirname "${BASH_SOURCE[0]}")/base.sh"
S=$T/mut; mkdir "$S"
um() { IFS='~' read -r n arq ex te <<< "$1"; d=$S/$n; cp -r "$CJ" "$d"; [ -z "$ex" ] || { sed -i -E "$ex" "$d/$arq"; ! cmp -s "$d/$arq" "$CJ/$arq" || { echo "✖ $n: o defeito não entrou"; return; }; }
  db=$(echo "mut_$n" | tr 'A-Z' 'a-z'); $PSQL -q -c "create database $db template antes"; $PSQL -d "$db" -q -v ON_ERROR_STOP=1 -f "$d/conjunto.sql" >/dev/null 2>&1 || { echo "✖ $n: o SQL com defeito não instala"; return; }
  if CJ=$d MOLDE_CJ=$db timeout 60 node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$te" "$RAIZ_CJ/conjunto-p1-ritmo/testes/conjunto.test.mjs" > "$S/$n.txt" 2>&1; then r=passou; else r=falhou; fi
  grep -qE "^(✔|✖) CP" "$S/$n.txt" || { echo "✖ $n: nenhum teste rodou"; return; }
  if [ "$n" = M00 ]; then [ $r = passou ] && echo "✔ M00 controle: passa sem defeito" || echo "✖ M00 controle falhou"; else [ $r = falhou ] && echo "✔ $n pego por $te" || echo "✖ $n ESCAPOU ($te)"; fi; }
F=conjunto.sql; V=conjunto_volta.sql
lista=("M00~$F~~CP-(02|03|05|06|09|10|14|15|17|18|19|20)" "M01~$F~s/x.para = 'dev1-claude' and x.tipo/x.tipo/~CP-05" "M02~$F~s/x.estado in \('recebida', 'em_execucao'\)$/x.estado in ('recebida', 'em_execucao', 'pendente', 'acionada')/~CP-05"
 "M03~$F~s/<= now\(\) - make_interval\(mins => espera\)/<= now()/~CP-03" "M04~$F~s/least\(x.expira_em, \(x.ord->>'expira_em'\)::timestamptz\)/x.expira_em/~CP-05" "M05~$F~s/order by x.id for update of x skip locked loop/order by x.id loop/~CP-06"
 "M06~$F~s/x.id for update of x skip locked loop/x.id for update of x loop/~CP-06" "M07~$F~s/'impedimento', 'central: ' \|\| det, null, 'central'\);/'conclusao', 'central: ' || det, null, 'central');/~CP-02" "M08~$F~/values \('d1vencida:/d~CP-02"
 "M09~$F~/perform 1 from pts_hml.tarefas t/d; 0,/    continue when not found;/{/    continue when not found;/d}~CP-09" "M10~$F~s/for key share skip locked/for key share/~CP-10" "M11~$F~s/ and x.atualizada_em < now\(\) - make_interval\(mins => prazo\) and exists/ and exists/; s/ and x.atualizada_em < now\(\) - make_interval\(mins => prazo\) for update/ for update/~CP-12"
 "M12~$F~s/if exists \(select 1 from ordem_atividade x where x.ordem = o.id and x.fase = ''impedimento''\)/if false and exists (select 1 from ordem_atividade x where x.ordem = o.id)/~CP-14" "M13~$F~s/if o.estado = 'impedida' then raise/if false then raise/~CP-15" "M14~$F~s/for no key update;   -- impedimento/;   -- impedimento/~CP-17"
 "M15~$F~s/'sessao_iniciada', 'execucao'\)\) execute/'sessao_iniciada')) execute/~CP-15" "M16~$F~s/exige_reabertura', 'false'/exige_reabertura', 'true'/~CP-14" "M17~$F~/há janela aberta/d~CP-18" "M18~$F~/falta a P-1/d~CP-18" "M19~$F~/não é a conferida/d~CP-18" "M20~$F~s/ from public, anon, authenticated, service_role;/ from anon;/~CP-20"
 "M21~$V~/cron.unschedule/d~CP-19" "M22~$V~/^delete from/d~CP-19" "M23~conferir.sql~s/where jobname = 'pts-hml-d1-vencida'/where jobname = 'x'/g~CP-20" "M24~$F~/^select cron.schedule/d~CP-20")
export -f um; export S PSQL RITMO X; printf '%s\0' "${lista[@]}" | xargs -0 -P "${PARALELO:-4}" -I{} bash -c 'um "$1"' _ {} | sort -k2 | tee "$T/m"
echo "pegos $(grep -c '^✔ M' "$T/m" | awk '{print $1-1}') de $((${#lista[@]} - 1))"; ! grep -q '^✖' "$T/m"
