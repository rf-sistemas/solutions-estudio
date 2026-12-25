#!/bin/bash
# D4 · I-2: todos os testes, em banco descartável e sem rede. Uso (raiz): DENO=<deno 2.9.10> TESTS=<clone do solutions-tests> bash rota-aprovacao-d4/testes/rodar.sh [focais|aprovada|volta|defeitos]...
# Sem argumento roda tudo. Cada parte pode ser repetida sozinha.
QUAIS=${*:-focais aprovada volta defeitos}; source "$(dirname "${BASH_SOURCE[0]}")/base.sh"; cd "$R"; F=0; quer() { [[ " $QUAIS " == *" $1 "* ]]; }
limpo() { sed '/failing tests/,$d' "$1" | grep -E '^(✔|✖|#)' | sed -E 's/ \([0-9.]+ms\)$//'; }; conta() { grep -hE "^ℹ $1 " "${@:2}" | awk '{s+=$3} END {print s+0}'; }
export D4_ROTA_TESTE="$B/suite/rota-aprovacao-d4/testes/rota.test.mjs" D4_ANTES="$I2/testes/antes.mjs"
if quer focais; then echo "== testes focais da nova rota"; MOLDE=p19 $NODE_I2 "$D4_ROTA_TESTE" > "$B/focais.txt" 2>&1 || F=1; limpo "$B/focais.txt"; grep -A25 'failing tests' "$B/focais.txt"
  I=$(IDX rota); for x in "ausente|s/^function erroBanco(e: any).*/function outra() {/" "repetido|/^function erroBanco(e: any)/,/const code/{p}"; do cp "$B/m/volta/supabase/functions/pts-hml/index.ts" "$B/x.ts"; [ "${x%%|*}" = ausente ] && sed -i "${x#*|}" "$B/x.ts" || python3 -I -c 'import sys; p=sys.argv[1]; s=open(p).read(); i=s.index("function erroBanco("); j=s.index("\n", s.index("const code", i))+1; open(p,"w").write(s[:j]+s[i:j]+s[j:])' "$B/x.ts"
    h0=$(sha256sum < "$B/x.ts"); m=$(python3 -I "$I2/encaixar.py" "$B/x.ts" "$B/m/pecas/pts-hml-rota.patch" "$I2/edge/ligacao.patch" 2>&1); ok "RA-13 trecho ${x%%|*} no index.ts: para e nada é gravado" "$(grep -c '^PARAR' <<< "$m") $(sha256sum < "$B/x.ts")" "1 $h0"; done
  [ -f "$I2/HASHES-MONTADAS.txt" ] && ok "RA-14 as funções montadas têm os hashes publicados" "$(diff "$I2/HASHES-MONTADAS.txt" "$B/m/SHA256SUMS")" ""; fi
if quer aprovada; then echo "== bancada aprovada (8712f73) contra a função inteira, com os 19 passos"
  # tarefas decididas antes do pacote, na v2.14-d3 que está no ar, e depois os 19 passos
  MOLDE=hml LAB_INDEX=$(IDX volta) $NODE_I2 "$SUITE/antes.test.mjs" > "$B/antes.txt" 2>&1; limpo "$B/antes.txt"; clone ds_antigo ds_antes_aprovada; clone ds_antiga_publicada ds_antes_publicada; ok "RA-15 os 19 passos entram com aprovações e publicações antigas" "$(instalar ds_antigo; instalar ds_antiga_publicada)" ""
  for v in ${VERSOES:-completa rota}; do ps=(); for x in decisao estados retirada correcoes tecnica tela-d7; do MOLDE=p19 SUFIXO=_$v LAB_INDEX=$(IDX $v) $NODE_I2 "$SUITE/$x.test.mjs" > "$B/a_${v}_$x.txt" 2>&1 & ps+=($!); [ ${#ps[@]} -lt 3 ] || { wait "${ps[@]}"; ps=(); }; done; [ ${#ps[@]} = 0 ] || wait "${ps[@]}"
    for x in decisao estados retirada correcoes tecnica tela-d7; do echo "$v · $x: $(conta pass "$B/a_${v}_$x.txt") passaram, $(conta fail "$B/a_${v}_$x.txt") falharam"; limpo "$B/a_${v}_$x.txt" | grep ✖; grep -A14 'failing tests' "$B/a_${v}_$x.txt"; done
    n=$(cat "$SUITE"/{decisao,estados,retirada,correcoes,tecnica,tela-d7}.test.mjs | grep -c '^test('); ok "RA-16 $v: todos os $n testes" "$(conta pass "$B"/a_${v}_*.txt) $(conta fail "$B"/a_${v}_*.txt)" "$n 0"; done; fi
if quer volta; then echo "== volta do banco"
  clone v1 p19; ok "RA-17 a volta dos passos 19 a 01 devolve o banco do HML relatado, idêntico" "$(desfazer v1; igual v1 hml)" ""
  clone v2 p19; ok "RA-18 só os passos 19 a 08: aprovar volta ao caminho de hoje e o resto fica como no passo 07" "$(desfazer v2 08 19; igual v2 p07)" ""; fi
if quer defeitos; then echo "== defeitos plantados"; export B2="$B/defeitos"; mkdir -p "$B2"; node "$I2/testes/defeitos.mjs" || F=1; fi
[ $F = 0 ] && echo "RESULTADO: tudo passou" || echo "RESULTADO: há falhas"; exit $F
