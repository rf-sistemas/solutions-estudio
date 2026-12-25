#!/bin/bash
# D7 · os passos 20 a 25 por cima dos 19 do D4, na ordem de ROTEIRO-UNICO.txt, e a volta de baixo para cima. Só a soma: o que cada autor já provou não é repetido.
# Banco DESCARTÁVEL (só socket local) pela bancada do D4 (8712f73), sem mudá-la. Uso: TESTS=<clone do solutions-tests> DENO=<deno> [PGBIN=<bin do PG17>] bash publicacao-unica-d7/testes/banco.sh
exec </dev/null; U=$(cd "$(dirname "$0")/.." && pwd); RAIZ_U=$(git -C "$U" rev-parse --show-toplevel); B=$(mktemp -d); chmod 755 "$B"; git -C "$RAIZ_U" worktree add -q --detach "$B/d4" 8712f73 || exit 1
eval "$(sed -n '4,14p' "$B/d4/integracao-comunicacao-d4/testes/consolidado.sh" | sed "s#\$(dirname \"\${BASH_SOURCE\[0\]}\")#$B/d4/integracao-comunicacao-d4/testes#")"   # base, ok, arq, passos, instalar, desfazer, retrato, igual
trap 'fim_lab; git -C "$RAIZ_U" worktree remove --force "$B/d4"' EXIT   # a bancada do D4 desmonta primeiro
F=0; novos() { grep -E '^[0-9]{2} \|' "$U/ROTEIRO-UNICO.txt" | tr -d ' '; }
subir_n() { local n i v; while IFS='|' read -r n i v; do [ "$n" -ge "${2:-20}" ] && [ "$n" -le "${3:-25}" ] || continue; r=$(um $1 "$(arq $i)"); [ -z "$r" ] || { echo "passo $n: $r"; return; }; done < <(novos); }
descer_n() { local n i v; while IFS='|' read -r n i v; do [ "$n" -ge "${2:-20}" ] && [ "$n" -le "${3:-25}" ] || continue; r=$(um $1 "$(arq $v)"); [ -z "$r" ] || { echo "volta $n: $r"; return; }; done < <(novos | tac); }
agenda() { q $1 "select coalesce(string_agg(jobname||' '||schedule, ', ' order by jobname), '-') from cron.job"; }
extra() { q $1 "select nspname from pg_namespace where nspname !~ '^pg_' order by 1"; agenda $1; }
echo "PostgreSQL $(q postgres 'show server_version')"
clone u19 hml; ok "BU-01 os 19 passos do D4 entram, na ordem dele" "$(instalar u19)" ""
clone u25 u19; ok "BU-02 os passos 20 a 25 entram por cima, na ordem escrita" "$(subir_n u25)" ""
ok "BU-03 as conferências do D4 continuam: nenhuma função do conjunto dele foi trocada (só a linha da chave de teste não dá t)" "$($PSQL -d u25 -At -f "$P/sql/conferir_conjunto.sql" | grep -vc '|t$') $(l13 u25)" "1 t"
ok "BU-04 os limites do painel são lidos com o conjunto inteiro no banco: nenhuma linha em f" "$($PSQL -d u25 -At -f "$(arq 1e59dea:painel-operacional/sql/conferir.sql)" | awk -F'|' '$NF == "f"')" ""
ok "BU-05 a leitura do painel sai com documento e limites" "$(q u25 "select (d->>'v') || ' ' || (d->'limites'->>'v') from public.painel_operacional('{}'::jsonb) d")" "JOANA-OPERACIONAL/2 CENTRAL-LIMITES/1"
ok "BU-06 a conferência da correção de operação (v31) dá t em tudo" "$($PSQL -d u25 -At -f "$(arq 2e536f5:correcao-operacao/sql/conferir.sql)" | grep -c '|f')" 0
ok "BU-07 vigia e alertas nascem desligados: a agenda é a mesma dos 19 passos" "$(agenda u25)" "$(agenda u19)"
clone v1 u25; ok "BU-08 volta de 25 a 20: o banco dos 19 passos, idêntico" "$(descer_n v1; igual v1 u19; diff <(extra v1) <(extra u19))" ""
ok "BU-09 e de 19 a 01: o HML relatado, idêntico" "$(desfazer v1; igual v1 hml; diff <(extra v1) <(extra hml))" ""
clone v2 u25; ok "BU-10 volta só dos alertas, da vigia e do painel (25 a 23): o conector v31 fica" "$(descer_n v2 23 25; clone x22 u19; subir_n x22 20 22; igual v2 x22)" ""
k=0; solta() { k=$((k+1)); clone w$k u25; um w$k "$(arq $1)" | head -1 | cut -c1-90; }
ok "BU-11 ATENÇÃO, o banco NÃO barra a volta fora de ordem: P-1 com a v31, vigia com os alertas e leitura da Joana com o painel são aceitas (só a ordem do roteiro protege)" "$(for x in 96d00c1:protocolo/conclusao-p1/sql/p1_conclusao_guarda_volta.sql 00b87bf:adaptadores-d4-d8/operacao/vigia_volta.sql 167d0592:operacional-joana/sql/joana_operacional_volta.sql; do solta $x; done)" ""
echo "== hashes"; { echo "# SHA-256 dos passos 20 a 25 de ROTEIRO-UNICO.txt e do roteiro dos 19 (D4 8712f73). Conferir um: git show <commit>:<caminho> | sha256sum"
  for x in 8712f73:integracao-comunicacao-d4/ROTEIRO-CONJUNTO.txt 8712f73:integracao-comunicacao-d4/HASHES-CONJUNTO.txt $(novos | cut -d'|' -f2,3 | tr '|' ' ') 1e59dea:painel-operacional/sql/conferir.sql 2e536f5:correcao-operacao/sql/conferir.sql 00b87bf:adaptadores-d4-d8/operacao/vigia_ligar.sql 00b87bf:adaptadores-d4-d8/operacao/vigia_desligar.sql 00b87bf:adaptadores-d4-d8/operacao/vigia_orcamento.sql 33580e0:alertas-vigia-d8/sql/avisos_vigia_ligar.sql 33580e0:alertas-vigia-d8/sql/avisos_vigia_desligar.sql; do echo "$(git -C "$RAIZ_U" show "$x" | sha256sum | cut -c1-64)  $x"; done; } > "$B/hashes"
[ -z "${GERAR:-}" ] || cp "$B/hashes" "$U/HASHES.txt"; ok "BU-12 HASHES.txt corresponde ao git" "$(diff "$B/hashes" "$U/HASHES.txt" | head -3)" ""
[ $F = 0 ] && echo "RESULTADO: tudo certo" || echo "RESULTADO: HÁ FALHA"; exit $F
