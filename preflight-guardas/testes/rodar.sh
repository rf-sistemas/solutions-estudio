#!/bin/bash
# bash preflight-guardas/testes/rodar.sh   Node 22 e PostgreSQL 16; PGBIN=<pasta bin do PG17> repete no 17. PORTA separa execuções. ~1 min. CASOS='PF-(05|07)' roda só esses.
set -uo pipefail; export PORTA=${PORTA:-56100}; source "$(dirname "${BASH_SOURCE[0]}")/base.sh"; set +e
echo "== PostgreSQL $($PSQL -d s0 -At -c 'show server_version')"
# manifesto: uma peça com outro sha256 faz a extração parar
mkdir "$Y/adulterado"; cp "$PF/extrair.sh" "$Y/adulterado/"; sed '2s/\t[0-9a-f]\{64\}\t/\t'$(printf 'f%.0s' $(seq 64))'\t/' "$PF/fontes.tsv" > "$Y/adulterado/fontes.tsv"; sed -i "s|^AQUI=[^;]*;|AQUI=$Y/adulterado;|; s|REPO=[^;]*;|REPO=$RAIZ_PF;|" "$Y/adulterado/extrair.sh"
man=0; bash "$Y/adulterado/extrair.sh" "$Y/z" > "$T/man" 2>&1 && man=1; grep -q 'PARAR: ida/1_pn05b.sql não confere' "$T/man" && [ $man = 0 ] && echo "✔ manifesto: peça com outro sha256 para a extração" || { echo "✖ manifesto adulterado passou"; man=1; }
partes=('PF-(01|06|10)' 'PF-(02|03|04|13)' 'PF-(05|08|09)' 'PF-(07|11|12|14|15)'); [ -z "${CASOS:-}" ] || partes=("$CASOS"); pids=(); ok=$man
for i in "${!partes[@]}"; do node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="${partes[$i]}" "$PF/testes/composicao.test.mjs" > "$T/p$i" 2>&1 & pids+=($!); done
for p in "${pids[@]}"; do wait "$p" || ok=1; done
for i in "${!partes[@]}"; do sed '/failing tests/,$d' "$T/p$i"; done | grep -E '^(✔|✖) PF|^PF-' | sed -E 's/ \([0-9.]+ms\)//' | sort -k2 -s | tee "$T/res"
for i in "${!partes[@]}"; do sed -n '/failing tests/,$p' "$T/p$i"; grep -q '^ℹ pass' "$T/p$i" || tail -5 "$T/p$i"; done | grep -E '^✖ PF|rror|^ +[-+] ' | cut -c1-600 | head -${LINHAS:-80}
echo "passam $(grep -c '^✔' "$T/res"); falham $(grep -c '^✖' "$T/res")"; exit $ok
