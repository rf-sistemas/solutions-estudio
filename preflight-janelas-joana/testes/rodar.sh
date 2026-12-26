#!/bin/bash
# Preflight das janelas da Joana (ORD-20261226-1FSWN2FC). Laboratório: PostgreSQL 16 descartável, só socket local. Uso: bash preflight-janelas-joana/testes/rodar.sh [saida]   (~1 min e meio; precisa dos ramos do repositório: git fetch origin)
# Monta a bancada já aceita (0671bb0, preparar.sh, nativa r7 só lida do git) numa pasta temporária e roda SÓ os testes novos: B-1 no SQL atual e com a proposta, lacunas, e as suítes do D4 que tocam o que a proposta muda
set -uo pipefail; AQ=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); PJ=$(cd "$AQ/.." && pwd); RG=$(git -C "$AQ" rev-parse --show-toplevel); SHA=0671bb0f035cf4423d12aa9e44674614138e4f27; S=${1:-$(mktemp -d)}; mkdir -p "$S"
T=$(mktemp -d); trap 'git -C "$RG" worktree remove --force "$T/fonte" 2>/dev/null; rm -rf "$T" "${JJD:+$(dirname "$JJD")}"' EXIT
git -C "$RG" worktree add -q --detach "$T/fonte" $SHA || exit 1; (cd "$T/fonte/janelas-delegadas-d4" && sha256sum -c --quiet SHA256SUMS) && (cd "$T/fonte/integracao-janelas-joana" && sha256sum -c --quiet SHA256SUMS) || { echo "PARAR: a fonte não confere"; exit 2; }
JJD=$(bash "$T/fonte/integracao-janelas-joana/testes/preparar.sh") || exit 1; cp "$AQ"/*.test.mjs "$JJD/testes/"; mkdir "$T/p"; cp -r "$JJD/sql" "$T/p/sql"; (cd "$T/p" && patch -s -p1 < "$PJ/proposta/b1-limitar.patch") || { echo "PARAR: a proposta não entra no 0671bb0"; exit 3; }
um() {   # nome porta modo arquivo...
  local n=$1 p=$2 m=$3; shift 3; (cd "$JJD/testes"; export PORTA=$p MODO=$m NATIVA_V=r7 FONTE_JJ="$T/fonte"; [ $m = proposta ] && export SQLJD="$T/p/sql"; source ./base.sh; set +e; node --test --test-concurrency=2 --experimental-strip-types --no-warnings --test-reporter=spec "$@") > "$S/$n.cru" 2>&1
  sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$S/$n.cru" | grep -E '^(✔|✖)' > "$S/$n.txt"; echo "total: $(grep -c '^✔' "$S/$n.txt") ok, $(grep -c '^✖' "$S/$n.txt") falhas" >> "$S/$n.txt"; echo "$n: $(tail -1 "$S/$n.txt")"; }
um b1-atual 55981 atual b1.test.mjs & um b1-proposta 55982 proposta b1.test.mjs & um lacunas 55983 atual lacunas.test.mjs & wait
um d4-proposta-1 55984 proposta janelas.test.mjs delegacao.test.mjs instalacao.test.mjs prontidao.test.mjs & um d4-proposta-2 55985 proposta capacidade.test.mjs concorrencia.test.mjs continuidade.test.mjs & um d4-proposta-3 55986 proposta nativa.test.mjs janelas-r7.test.mjs & wait
f=0; for n in b1-atual b1-proposta lacunas d4-proposta-1 d4-proposta-2 d4-proposta-3; do grep -qE '^total: [1-9][0-9]* ok, 0 falhas' "$S/$n.txt" || f=1; done; echo "saídas em $S"; exit $f
