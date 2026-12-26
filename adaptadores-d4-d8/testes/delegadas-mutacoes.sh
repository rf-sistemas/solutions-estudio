#!/bin/bash
# D7 · contraprova da vigia com as janelas delegadas: cada defeito é posto numa CÓPIA de vigia.sql e o caso indicado tem de reprovar.
# Uso (raiz): DENO=... D7_TESTS=... bash adaptadores-d4-d8/testes/sobre.sh delegadas-mutacoes.sh
source "$(dirname "$0")/base.sh"; set +e; F=0; export D7_CONTINUO=1 D7_EDGE=$D7_EDGE_JD
cat > "$TMP/mut.py" <<'P'
import sys, pathlib
M = [("JN-06", "a vigia não pede janela para a demanda parada", "begin abertas := d7_abrir_para_demandas();", "begin abertas := 0;"),
     ("JN-06", "a mesma demanda reabre janela ociosa sem parar", "    continue when ja;\n", ""),
     ("JN-10", "sem janela por falta de trabalho vira aviso de operação parada", "  elsif dl is not null then\n    -- com", "  elsif false then\n    -- com"),
     ("JN-10", "o aviso não diz que as janelas estão pausadas", "case when g.pausado_em is not null then 'pausado' else g.recusa end", "g.recusa"),
     ("JN-11", "janela assinada só com gente da delegação pede assinatura à toa", "if j.id is not null and dl is not null and not exists", "if false and not exists")]
if len(sys.argv) == 1: print(len(M)); sys.exit()
c, nome, a, b = M[int(sys.argv[1])]; t = pathlib.Path("adaptadores-d4-d8/operacao/vigia.sql").read_text(); assert t.count(a) == 1, nome
pathlib.Path(sys.argv[2]).write_text(t.replace(a, b)); print(c + "|" + nome)
P
um() { local r c; r=$(python3 "$TMP/mut.py" $1 "$TMP/v$1.sql") || { echo "✖ defeito $1 não entrou"; return; }; c=${r%%|*}
  D7_VIGIA=$TMP/v$1.sql node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$c" $D7/testes/delegadas.test.mjs > "$TMP/s$1" 2>&1
  if grep -q "^✖ $c" "$TMP/s$1" && grep -q AssertionError "$TMP/s$1"; then echo "✔ reprovado por $c: ${r#*|}"; else echo "✖ PASSOU em $c: ${r#*|}"; fi; }
n=$(python3 "$TMP/mut.py"); for i in $(seq 0 $((n - 1))); do um $i > "$TMP/r$i" & [ $(jobs -rp | wc -l) -ge ${PARTES:-3} ] && wait -n; done; wait
cat "$TMP"/r[0-9]*; k=$(cat "$TMP"/r[0-9]* | grep -c '^✔'); echo "defeitos reprovados: $k de $n"; [ "$k" = "$n" ]
