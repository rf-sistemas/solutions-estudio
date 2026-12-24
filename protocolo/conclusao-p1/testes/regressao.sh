#!/bin/bash
# Suítes dos outros (D4, S20, canal, coordenação, continuação), sem mudar nenhuma, antes e depois da guarda. A guarda entra no fim da base que todas usam,
# numa worktree descartável do commit base. Uso: regressao.sh sem|com|adaptada <pasta de saída> [suíte...]   Até LOTE=2 de cada vez.
# adaptada = com a guarda + os atalhos de TESTE que concluíam sem receber passam a registrar 'recebida' antes (atalho_de_teste.sql; nada do produto muda).
set -uo pipefail; R=$(git -C "$(dirname "$0")" rev-parse --show-toplevel); MODO=$1; OUT=$2; shift 2; mkdir -p "$OUT"; W=$(mktemp -d); LOTE=${LOTE:-2}
git -C "$R" worktree add -q --detach "$W/r" "${BASE:-cdd24dedc80d3464d8ddbcd4b6887210ed81b00a}"; trap 'git -C "$R" worktree remove --force "$W/r"' EXIT; chmod 755 "$W"
if [ $MODO != sem ]; then cp "$R/protocolo/conclusao-p1/sql/p1_conclusao_guarda.sql" "$W/p1.sql"; [ $MODO != adaptada ] || cat "$R/protocolo/conclusao-p1/testes/atalho_de_teste.sql" >> "$W/p1.sql"; echo "\$PSQL -d jbase -q -v ON_ERROR_STOP=1 -f $W/p1.sql >/dev/null; echo '== guarda P-1 em jbase'" >> "$W/r/autonomia-d4/testes/base.sh"
  # coantes não nasce de jbase: instala-se nele logo depois da JANELA/2
  sed -i "s#^S=autonomia-d4/sql\$#ap coantes $W/p1.sql; S=autonomia-d4/sql#" "$W/r/coordenacao-d4/testes/base.sh"; grep -q "ap coantes $W/p1.sql" "$W/r/coordenacao-d4/testes/base.sh" || { echo "âncora da base mudou"; exit 1; }; fi
cd "$W/r"; n=0; todas="coordenacao limites acionamento s20 autonomia continuacao rt4 decisao"   # autonomia já inclui v16, quarta, final, ciclo e concorrência
for s in ${@:-$todas}; do n=$((n+1)); case $s in
  coordenacao) c="coordenacao-d4/testes/rodar.sh";; limites) c="env ARQ=limites bash coordenacao-d4/testes/rodar.sh";; acionamento) c="acionamento-d4/testes/rodar.sh";; s20) c="autonomia-d4/testes/s20.sh --sem-mutacoes";;
  autonomia) c="autonomia-d4/testes/rodar.sh";; continuacao) c="protocolo/continuacao-eventos/testes/rodar.sh";; rt4) c="custodia/testes/rodar-coordenacao-d1.sh";; decisao) c="decisao-segura-d4/testes/rodar.sh --sem-mutacoes";; esac
  [[ $c == env* ]] || c="bash $c"
  ( t=$SECONDS; PORTA=$((56200 + n)) timeout ${LIMITE:-900} $c > "$OUT/$s-$MODO.txt" 2>&1; echo "$s ($MODO): saída $? · $(sed '/failing tests/,$d' "$OUT/$s-$MODO.txt" | grep -cE '^\s*(✔|ok )') aprovados, $(sed '/failing tests/,$d' "$OUT/$s-$MODO.txt" | grep -cE '^\s*(✖|not ok )') reprovados · $((SECONDS - t)) s" ) &
  while [ "$(jobs -rp | wc -l)" -ge $LOTE ]; do wait -n; done; done; wait
