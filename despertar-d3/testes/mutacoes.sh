#!/bin/bash
# Contraprova: cada regra retirada tem de derrubar o teste dela. M00 é o controle (sem defeito, tudo passa).
source "$(dirname "${BASH_SOURCE[0]}")/base.sh"
S=$T/mut; mkdir "$S"
um() { # nome | arquivo | sed | teste
  IFS='~' read -r n arq ex te <<< "$1"; d=$S/$n; cp -r "$DELTA" "$d"; [ -z "$ex" ] || { sed -i -E "$ex" "$d/$arq"; ! cmp -s "$d/$arq" "$DELTA/$arq" || { echo "✖ $n: o defeito não entrou no arquivo"; return; }; }
  db=$(echo "molde_$n" | tr 'A-Z' 'a-z'); $PSQL -q -c "create database $db template jbase"; $PSQL -d "$db" -q -v ON_ERROR_STOP=1 -f "$d/d3_despertar.sql" >/dev/null 2>&1 || { echo "✖ $n: SQL com defeito não instala"; return; }
  if DELTA=$d MOLDE=$db node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$te" "$RAIZ/despertar-d3/testes/despertar.test.mjs" > "$S/$n.txt" 2>&1; then r=passou; else r=falhou; fi
  grep -qE "^(✔|✖) DD" "$S/$n.txt" || { echo "✖ $n: nenhum teste rodou"; return; }
  if [ "$n" = M00 ]; then [ $r = passou ] && echo "✔ M00 controle: passa sem defeito" || echo "✖ M00 controle falhou"; else [ $r = falhou ] && echo "✔ $n pego por $te" || echo "✖ $n ESCAPOU ($te)"; fi
}
F=d3_despertar.sql; L=d3_despertar_ligar.sql; V=d3_despertar_volta.sql
lista=("M00~$F~~DD-(01|05|11)" "M01~$F~/interruptor d3_despertar desligado/d~DD-03" "M02~$F~/só ordem do tipo auditar/d~DD-05" "M03~$F~/ordem sem assinatura guardada/d~DD-06"
 "M04~$F~s/is distinct from \(o.ordem_id, o.para, o.tipo, o.tarefa, o.texto, o.emissor_ord, o.expira_em\)/is null/~DD-06" "M05~$F~/não desperta o auditor/d~DD-07" "M06~$F~/fora dos projetos liberados/d~DD-08"
 "M07~$F~/escopo \* não vale/d~DD-08" "M08~$F~/sem validade ou vencida/d~DD-09" "M09~$F~s/ or \(d->'ativo'\) is distinct from 'true'::jsonb//~DD-10" "M10~$F~s/ or \(pts_hml.d3_chave_ativa\(em\)\).seq is null then/ then/~DD-10"
 "M11~$F~s/ and \(e.expira_em is null or e.expira_em > now\(\)\)//~DD-10" "M12~$F~/já despertou o D3 neste ciclo/d~DD-11" "M13~$F~s/if n > r then/if n > 0 then/~DD-15" "M14~$F~s/when \(new.agente = 'desenvolvedor-3'\) //~DD-18"
 "M15~$F~s/'central: despertar/'despertar/~DD-05" "M16~$L~s/\"max_janela\": 2/\"max_janela\": 6/~DD-13" "M17~$V~/há janela aberta com o D3/d~DD-19" "M18~$V~s/c \? 'politica_anterior'/false/~DD-19" "M19~$F~s/\"ativo\": false, \"projetos\"/\"ativo\": true, \"projetos\"/~DD-02")
export -f um; export S PSQL DELTA RAIZ; N=${PARALELO:-4}
printf '%s\0' "${lista[@]}" | xargs -0 -P "$N" -I{} bash -c 'um "$1"' _ {} | sort -k2 | tee "$T/m"; echo "pegos $(grep -c '^✔ M[^0]\|^✔ M0[1-9]' "$T/m") de $((${#lista[@]} - 1))"; ! grep -q '^✖' "$T/m"
