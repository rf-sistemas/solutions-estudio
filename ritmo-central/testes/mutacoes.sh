#!/bin/bash
# Contraprova: cada regra retirada tem de derrubar o teste dela. M00 é o controle. PARALELO=4 por padrão.
source "$(dirname "${BASH_SOURCE[0]}")/base.sh"
S=$T/mut; mkdir "$S"
um() { IFS='~' read -r n arq ex te <<< "$1"; d=$S/$n; cp -r "$RITMO" "$d"; [ -z "$ex" ] || { sed -i -E "$ex" "$d/$arq"; ! cmp -s "$d/$arq" "$RITMO/$arq" || { echo "✖ $n: o defeito não entrou"; return; }; }
  db=$(echo "mut_$n" | tr 'A-Z' 'a-z'); $PSQL -q -c "create database $db template molde"; $PSQL -d "$db" -q -v ON_ERROR_STOP=1 -f "$d/ritmo.sql" >/dev/null 2>&1 || { echo "✖ $n: o SQL com defeito não instala"; return; }
  if RITMO=$d MOLDE_RITMO=$db node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$te" "$REPO/ritmo-central/testes/ritmo.test.mjs" > "$S/$n.txt" 2>&1; then r=passou; else r=falhou; fi
  grep -qE "^(✔|✖) RC" "$S/$n.txt" || { echo "✖ $n: nenhum teste rodou"; return; }
  if [ "$n" = M00 ]; then [ $r = passou ] && echo "✔ M00 controle: passa sem defeito" || echo "✖ M00 controle falhou"; else [ $r = falhou ] && echo "✔ $n pego por $te" || echo "✖ $n ESCAPOU ($te)"; fi; }
F=ritmo.sql; L=ligar.sql; D=desligar.sql; V=ritmo_volta.sql
lista=("M00~$F~~RC-(05|06|07|11|14|15|17|18|22)" "M01~$F~/ac.resultado <> 'aceito'/s/ or ac.resultado <> 'aceito'//~RC-06" "M02~$F~/foi reenvio/d~RC-07" "M03~$F~/em curso, impedida, cancelada/d; /a.id is null or a.em/d; /c.emissor = a.por/d; s/return coalesce\(\(public.pts_central_d4.*/return true;/~RC-05"
 "M04~$F~/agente ocupado/d~RC-22" "M05~$F~/c.emissor = a.por/d; s/return coalesce\(\(public.pts_central_d4.*/return true;/~RC-06" "M06~$F~s/return coalesce\(\(public.pts_central_d4.*/return true;/~RC-06" "M07~$F~/string_to_array\(a.detalhe/d~RC-11"
 "M08~$F~s/in \('\/' \|\| lower\(o.ordem_id\), '-' \|\| lower\(o.ordem_id\)\)/is not null/~RC-11" "M09~$F~s/\[0-9a-f\]\{40\}/[0-9a-z]+/~RC-11" "M10~$F~s/repo=\(rf-sistemas/repo=([a-z-]+/~RC-20"
 "M11~$F~/perform pg_advisory_xact_lock/d~RC-10" "M12~$F~s/language plpgsql volatile security/language plpgsql stable security/~RC-10" "M13~$F~s/, 'false'::jsonb\);/, 'true'::jsonb);/~RC-15" "M14~$F~s/then 0 else cc.intervalo_min/then cc.intervalo_min else cc.intervalo_min/~RC-18"
 "M15~$F~/há janela aberta/d~RC-14" "M16~$F~s/raise exception 'PARAR: % não tem o trecho/raise notice 'PARAR: % não tem o trecho/~RC-17" "M17~$F~/interval.*then return false; end if;/!s/return not pts_hml.d1_sessao_encerrada\(p_agente\)/return false/~RC-05"
 "M18~$L~/há janela aberta/d~RC-14" "M19~$L~/limite do canal/d~RC-17" "M20~$L~/fora do esperado/d~RC-17" "M21~$L~/guarda do piloto/d~RC-17" "M22~$L~s/max_janela\}', '6'/max_janela}', '12'/~RC-13" "M23~$L~s/^update pts_hml.config set valor = 'true'.*//~RC-03"
 "M24~$D~s/max_janela\}', '2'/max_janela}', '3'/~RC-15" "M25~$V~/ainda ligado/d~RC-15" "M26~$V~s/^delete from.*//~RC-15" "M27~$V~/há janela aberta/d~RC-14" "M28~conferir.sql~s/= 2 and \(d3->>'teto/= 3 and (d3->>'teto/~RC-19")
export -f um; export S PSQL RITMO REPO X; printf '%s\0' "${lista[@]}" | xargs -0 -P "${PARALELO:-4}" -I{} bash -c 'um "$1"' _ {} | sort -k2 | tee "$T/m"
echo "pegos $(grep -c '^✔ M' "$T/m" | awk '{print $1-1}') de $((${#lista[@]} - 1))"; ! grep -q '^✖' "$T/m"
