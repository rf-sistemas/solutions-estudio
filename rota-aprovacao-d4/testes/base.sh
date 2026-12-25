#!/bin/bash
# D4 · I-2: bancada. Banco: a do pacote 8712f73 (PostgreSQL descartável, HML relatado), com os 19 passos do ROTEIRO-CONJUNTO.txt como estão escritos.
# Função: montada por ../montar.sh, em Deno. Uso: DENO=<deno 2.9.10> [TESTS=<clone do solutions-tests>] source rota-aprovacao-d4/testes/base.sh
# Nada alcança o HML. A pasta com as funções montadas fica em /tmp.
#   hml = o HML relatado, sem o pacote · p07 e p08 = até o passo 07 e até o 08 · p19 = os 19 passos
exec </dev/null
I2=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd); R=$(git -C "$I2" rev-parse --show-toplevel)
export DENO=${DENO:-deno} PORTA=${PORTA:-55920} TESTS=${TESTS:-$R/../solutions-tests}
git -C "$R" diff --quiet 8712f73 -- integracao-comunicacao-d4 coordenacao-d4 decisao-segura-d4 custodia acionamento-d4 autonomia-d4 supabase || { echo "PARAR: o pacote 8712f73 foi alterado neste ramo"; exit 1; }
B=$(mktemp -d); chmod 755 "$B"; bash "$I2/montar.sh" "$R" "$TESTS" "$B/m" || exit 1
# as funções da bancada do pacote (base, ok, arq, passos, instalar, desfazer, retrato, igual), sem o resto do roteiro de provas dele
BANCADA="$R/integracao-comunicacao-d4/testes"; sed -n '4,14p' "$BANCADA/consolidado.sh" | sed "s#\$(dirname \"\${BASH_SOURCE\[0\]}\")#$BANCADA#" > "$B/bancada.sh"; source "$B/bancada.sh"
clone p07 hml; r=$(instalar p07 01 07); clone p08 p07; r=$r$(instalar p08 08 08); clone p19 p08; r=$r$(instalar p19 09 19)
[ -z "$r" ] || { echo "PARAR: $r"; exit 1; }
export D4_PSQL="$PSQL" MONTADAS=$B/m D4_PTS_INDEX=$I2/testes/ponte.mjs
IDX() { echo "$B/m/$1/supabase/functions/pts-hml/index.ts"; }
NODE_I2="node --import $I2/testes/antes.mjs --test --experimental-strip-types --no-warnings --test-reporter=spec"
# a bancada da decisão segura, numa cópia: com o passo 04 (P-1), concluir uma ordem exige o recebimento antes. É a única linha que muda.
S_="$B/suite/decisao-segura-d4"; mkdir -p "$S_" "$B/suite/rota-aprovacao-d4"; cp -r "$R/decisao-segura-d4/testes" "$R/decisao-segura-d4/cliente" "$S_/"; cp -r "$R/custodia" "$B/suite/"; cp -r "$I2/testes" "$I2/cliente" "$B/suite/rota-aprovacao-d4/"
sed -i "/^  const emitir = async/ s/ return id; };$/ const rec = await js(c.qConclui(id, 'recebida').replace(\"'fase','conclusao'\", \"'fase','recebida'\")); assert.equal(rec.status, 201, JSON.stringify(rec)); return id; };/" "$S_/testes/apoio/central.mjs"
[ "$(diff "$S_/testes/apoio/central.mjs" "$R/decisao-segura-d4/testes/apoio/central.mjs" | grep -c '^<')" = 1 ] || { echo "PARAR: a bancada da decisão segura mudou de forma"; exit 1; }
# dois testes importam os módulos que ficam ao lado do index.ts: aqui o "index.ts" é a ponte
mkdir -p "$B/suite/rota-aprovacao-d4/ligada"; cp "$B/m/completa/supabase/functions/pts-hml/"{decisao-maestro,decisao-tecnica}.ts "$B/suite/rota-aprovacao-d4/ligada/"; echo 'import "../testes/ponte.mjs";' > "$B/suite/rota-aprovacao-d4/ligada/index.ts"
chmod -R a+rX "$B"; SUITE="$S_/testes"; export D4_PTS_INDEX="$B/suite/rota-aprovacao-d4/ligada/index.ts" D4_CONFERIDOR="$R/custodia/conferir.mjs"
# os arquivos dos passos 08 a 19, para os testes que instalam e voltam no meio do caminho
lista() { local n i v; while IFS='|' read -r n i v; do [ "$n" -ge 08 ] || continue; [ "$1" = ida ] && arq "$i" || { [ "$v" = - ] || arq "$v"; }; done < <([ "$1" = ida ] && passos || passos | tac) | tr '\n' ' '; }
export PASSOS_IDA="$(lista ida)" PASSOS_VOLTA="$(lista volta)"
export D7_TELA="$B/d7/assinatura-maestro"; mkdir -p "$B/d7"; git -C "$R" archive f1644d3 assinatura-maestro | tar -x -C "$B/d7"; chmod -R a+rX "$B/d7"
# e a tela fictícia do D8 (e355cfe), com que o teste D1 compara a montagem do servidor
export D4_APP_D8="$B/app"; mkdir -p "$D4_APP_D8"; for f in index.html estilo.css; do git -C "$R" show "e355cfe:estudio-integrado/sol20-botao-01/app-ficticio/$f" > "$D4_APP_D8/$f"; done; chmod -R a+rX "$D4_APP_D8"
