#!/bin/bash
# Contraprova: cada regra retirada tem de derrubar o teste dela. M00 é o controle (sem defeito, tudo passa).
source "$(dirname "${BASH_SOURCE[0]}")/base.sh"
S=$T/mut; mkdir "$S"
um() { # nome | arquivo | sed | teste
  IFS='~' read -r n arq ex te <<< "$1"; d=$S/$n; cp -r "$DELTA" "$d"; [ -z "$ex" ] || { sed -i -E "$ex" "$d/$arq"; ! cmp -s "$d/$arq" "$DELTA/$arq" || { echo "✖ $n: o defeito não entrou no arquivo"; return; }; }
  db=$(echo "molde_$n" | tr 'A-Z' 'a-z'); $PSQL -q -c "create database $db template jbase"; $PSQL -d "$db" -q -v ON_ERROR_STOP=1 -f "$d/d3_sessao_unica.sql" -f "$d/d3_despertar.sql" >/dev/null 2>&1 || { echo "✖ $n: SQL com defeito não instala"; return; }
  if DELTA=$d MOLDE=$db node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$te" "$RAIZ/despertar-d3/testes/despertar.test.mjs" > "$S/$n.txt" 2>&1; then r=passou; else r=falhou; fi
  grep -qE "^(✔|✖) DD" "$S/$n.txt" || { echo "✖ $n: nenhum teste rodou"; return; }
  if [ "$n" = M00 ]; then [ $r = passou ] && echo "✔ M00 controle: passa sem defeito" || echo "✖ M00 controle falhou"; else [ $r = falhou ] && echo "✔ $n pego por $te" || echo "✖ $n ESCAPOU ($te)"; fi
}
F=d3_despertar.sql; L=d3_despertar_ligar.sql; V=d3_despertar_volta.sql; U=d3_sessao_unica.sql; W=d3_sessao_unica_volta.sql
lista=("M00~$F~~DD-(01|05|11)" "M01~$F~/interruptor d3_despertar desligado/d~DD-03" "M02~$F~/só ordem do tipo auditar/d~DD-05" "M03~$F~/ordem sem assinatura guardada/d~DD-06"
 "M04~$F~s/is distinct from \(o.ordem_id, o.para, o.tipo, o.tarefa, o.texto, o.emissor_ord, o.expira_em\)/is null/~DD-06" "M05~$F~/não desperta o auditor/d~DD-07" "M06~$F~/fora dos projetos liberados/d~DD-08"
 "M07~$F~/escopo \* não vale/d~DD-08" "M08~$F~/sem validade ou vencida/d~DD-09" "M09~$F~s/ or \(d->'ativo'\) is distinct from 'true'::jsonb//~DD-10" "M10~$F~s/ or \(pts_hml.d3_chave_ativa\(em\)\).seq is null then/ then/~DD-10"
 "M11~$F~s/ and \(e.expira_em is null or e.expira_em > now\(\)\)//~DD-10" "M12~$F~/já despertou o D3 neste ciclo/d~DD-11" "M13~$F~s/if n > r then/if n > 0 then/~DD-15" "M14~$F~s/when \(new.agente = 'desenvolvedor-3'\) //~DD-18"
 "M15~$F~s/'central: despertar/'despertar/~DD-05" "M16~$L~s/\"max_janela\": 2/\"max_janela\": 6/~DD-13" "M17~$V~/há janela aberta com o D3/d~DD-19" "M18~$V~s/c \? 'politica_anterior'/false/~DD-19" "M19~$F~s/\"ativo\": false, \"projetos\"/\"ativo\": true, \"projetos\"/~DD-02"
 "M20~$F~/validade insuficiente/d~DD-28" "M21~$F~/a sessão leria as duas/d~DD-27" "M22~$L~/falta a barreira de sessão única/s/raise exception/raise notice/~DD-29"
 "M23~$U~s/if dona <> p->>'sessao' then/if false then/~DD-21" "M24~$U~s/if dona <> p->>'sessao' then/if dona <> p->>'sessao' and p->>'op' = 'fase' and not p ? 'recusa' then/~DD-22" "M25~$U~s/< 12 then/< 999 then/~DD-22"
 "M26~$U~s/when \(new.agente = 'desenvolvedor-3'\)/when (false)/~DD-23" "M27~$U~s/ and pts_hml._d3_sessao_dona\(em, \(select o.ordem_id from pts_hml.ordens o where o.id = new.ordem\)\) is not null//~DD-23"
 "M28~$U~s/, 45\); det text/, 30); det text/; s/'d3_parada_min', '45'/'d3_parada_min', '30'/~DD-25" "M29~$U~s/ and exists \(select 1 from pts_hml.acionamentos_central a where a.ordem = x.id\)//~DD-26"
 "M30~$U~s/ or \(x.estado = 'pendente' and not x.reacionar\)//~DD-26" "M31~$U~s/'acionamento', 'retomada'\)/'acionamento_x')/~DD-25" "M32~$U~s/205b7b651752a0f32b6e8261601cfa90/&/; s/raise exception 'PARAR: d3_executar ou/raise notice 'PARAR: d3_executar ou/~DD-29"
 "M33~$W~/aplique antes d3_despertar_volta/s/raise exception/raise notice/~DD-29" "M34~$W~s/if not exists \(select 1 from pts_hml.d3_concorrentes\) then/if true then/~DD-29" "M35~$U~/values \('d3parada:/,+0d; /insert into pts_hml.alertas .*d3parada/d~DD-25")
export -f um; export S PSQL DELTA RAIZ; N=${PARALELO:-4}
printf '%s\0' "${lista[@]}" | xargs -0 -P "$N" -I{} bash -c 'um "$1"' _ {} | sort -k2 | tee "$T/m"; echo "pegos $(grep -c '^✔ M[^0]\|^✔ M0[1-9]' "$T/m") de $((${#lista[@]} - 1))"; ! grep -q '^✖' "$T/m"
