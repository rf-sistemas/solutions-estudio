#!/bin/bash
# D7 · o canal direto do D3 com a pts-hml do pacote. Roda a prova de ponta a ponta do PRÓPRIO canal (solutions-tests c14d419, testes sem alteração) três vezes:
#   no ar  = a v2.14-d3, como está (bf70796)          pacote = a mesma, com a peça "edge" e a "janela" deste pacote
#   conjunto = o pacote mais as propostas do D4 para as janelas delegadas (prontidão e capacidade, 8c498ab)
# A prova já compara, byte a byte, a resposta dos outros emissores com a função sem o canal. Uso (raiz): DENO=... bash adaptadores-d4-d8/testes/canal-d3.sh
# A prova do D1 pede Deno 2.9 ou mais novo (endereço da função por variável de ambiente).
set -eu; cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"; TES=${D7_TESTS:-/home/user/solutions-tests}; F=0; export DENO_DIR=${DENO_DIR:-/tmp/deno-d7}
SC=bf707969e898e29ebed4d33517ceaf5859424d32 FC=homologacao/od016/fonte-central-v2.14-d3-20261225 P=homologacao/od016/canal-direto-ed25519-20261219/d1
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; git -C "$TES" archive $SC $FC | tar -x -C "$W"; (cd "$W/$FC/funcao" && sha256sum -c --quiet ../SHA256SUMS)
mkdir -p "$W/noar" "$W/pacote"; cp -r "$W/$FC/funcao/." "$W/noar/"; cp -r "$W/$FC/funcao/." "$W/pacote/"; python3 adaptadores-d4-d8/propostas/aplicar.py "$W/pacote" edge janela >/dev/null
JD=${D7_JANELAS:-8c498ab}; cp -r "$W/pacote" "$W/conjunto"; mkdir "$W/jd"; git archive $JD janelas-delegadas-d4/painel | tar -x -C "$W/jd"; JP=$W/jd/janelas-delegadas-d4/painel
python3 -c 'import re,sys; print("".join(p for p in re.split(r"(?m)^(?=--- a/)", open(sys.argv[1]).read()) if not p.startswith("--- a/atividade")), end="")' "$JP/capacidade-painel.patch" > "$W/cap.patch"
(cd "$W/conjunto" && patch -s -p1 --no-backup-if-mismatch < "$JP/prontidao-edge.patch" && patch -s -p1 --no-backup-if-mismatch < "$W/cap.patch" && cp "$JP/prontidao.mjs" supabase/functions/pts-hml/)
"$DENO" cache "$W/pacote/supabase/functions/pts-hml/index.ts" >/dev/null 2>&1   # os testes sobem a função sem rede externa
for v in noar pacote conjunto; do mkdir "$W/p-$v"; git -C "$TES" archive c14d419 $P | tar -x -C "$W/p-$v"
  printf '#!/bin/bash\n[ ! -e "$2" ] || exit 2; cp -r "%s" "$2"\n' "$W/$v" > "$W/p-$v/$P/edge/montar-funcao.sh"   # só troca de onde vem a função
  # e renova a validade do emissor fictício do D3: na bancada de 19/12 ela já passou, e a prova pararia em "token inválido" nas duas versões
  sed -i 's|^parar_base() |renovar() { psql -X -U postgres -q -d base -c "update pts_hml.emissores set expira_em = now() + interval '"'7 days'"' where id = '"'d3-hml'"'"; }\n&|; s|/pts_hml_janela2_g1eb1t.sql" .*$|&\n  renovar|' "$W/p-$v/$P/teste/base-real.sh"
  s=$(PORTA=${PORTA:-55478} bash "$W/p-$v/$P/teste/rodar-e2e.sh" . 2>&1) || F=1; echo "$s" | sed "s/^/$v · /" | grep -E '· (ok|not ok|#|  )'; done
# o pacote só acrescenta: sem as linhas dele, o arquivo é o que está no ar
I=supabase/functions/pts-hml/index.ts; r=$(diff "$W/noar/$I" "$W/pacote/$I" | grep -c '^<' || true); n=$(diff "$W/noar/$I" "$W/pacote/$I" | grep -c '^>'); [ "$r" = 0 ] || F=1
o=$(diff -rq "$W/noar" "$W/pacote" | sed "s#$W/##g" | sort | tr '\n' ';'); echo "index.ts: $r linhas retiradas, $n acrescentadas · diferem: $o"; [ $F = 0 ] && echo "canal do D3: igual nas três" || echo "canal do D3: COM FALHA"; exit $F
