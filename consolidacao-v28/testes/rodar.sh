#!/bin/bash
# bash consolidacao-v28/testes/rodar.sh [convivencia|contraprova|orcamento|missao|material]   (Node 22.15+, PostgreSQL 16, histórico inteiro do git; sem rede). CRU=1 mostra as falhas
# convivencia: CV-01 a 06. contraprova: o pacote reprovado (02a8018) tem de falhar em CV-05. Os outros três: a suíte ORIGINAL de cada pacote no banco com os três instalados (cheio).
CVD=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); CVR=$(git -C "$CVD" rev-parse --show-toplevel); CVQ=${1:-convivencia}
case $CVQ in convivencia) export PORTA=${PORTA:-57411};; contraprova) export PORTA=${PORTA:-57412};; orcamento) export PORTA=${PORTA:-57413};; missao) export PORTA=${PORTA:-57414};; material) export PORTA=${PORTA:-57415};; *) echo "alvo desconhecido"; exit 2;; esac
if [ $CVQ = contraprova ]; then SQLORC=$(mktemp); chmod 644 "$SQLORC"; git -C "$CVR" show 02a80184e1ee34d0b37f629b9ba3f5e07af39cd0:joana-orcamento/sql/instalar.sql > "$SQLORC" || exit 1; fi
if [ $CVQ = material ]; then source "$CVR/material-d4/integracao/base.sh"; else source "$CVR/integridade-missao-d2/testes/base.sh"; fi; set +e
source "$CVD/montar.sh"; mkdir -p "$LD/s"
t() { node --test --test-timeout=${T:-120000} --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$2" "$1" > "$LD/s/$(echo "$2" | tr -c 'A-Za-z0-9\n' _)" 2>&1; }; export -f t
case $CVQ in
  convivencia) F=$CVD/convivencia.test.mjs; P=$(seq -f '^CV-%02g' 1 6);;
  contraprova) F=$CVD/convivencia.test.mjs; P=$(seq -f '^CV-%02g' 3 6);;
  orcamento) $PSQL -q -c "create database orc_antes template sem_orc"; export MOLDE_ORC=cheio; F=$CVR/joana-orcamento/testes/orcamento.test.mjs; P=$(seq -f '^OR-%02g' 1 15);;
  missao) export MOLDE_IM=cheio; F=$CVR/integridade-missao-d2/testes/missao.test.mjs; P=$(printf '^IM-%s_\n' $(seq -f %02g 1 30) 02b 12b | tr _ ' ' | sed 's/ $/\\s/');;
  material) export MOLDE=cheio; F=$MT/material.test.mjs; P=$(printf '^MT-%s\n' 02 03 07 08 04a 04b 05 06 11 13 18 01 09 10 12 14 15 16 17);;
esac; export F
printf '%s\n' ${FILTRO:-$P} | xargs -P "${JOBS:-4}" -d '\n' -I{} bash -c 't "$F" "$1"' _ {}
for s in "$LD"/s/*; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done | grep -E '^(✔|✖) (CV|OR|IM|MT)-' | sort -u -k2,2 | tee "$LD/tudo"
n=$(grep -c '^✔' "$LD/tudo"); f=$(grep -c '^✖' "$LD/tudo"); q=$(printf '%s\n' ${FILTRO:-$P} | wc -l); echo "$CVQ: $n ok, $f falhas, de $q"
[ -n "${CRU:-}" ] && for s in "$LD"/s/*; do grep -q '^✖' "$s" && { echo "--- $s"; sed -n '/failing tests:/,$p' "$s" | cut -c1-900 | head -${LINHAS:-40}; }; done
if [ $CVQ = contraprova ]; then rm -f "$SQLORC"; [ "$n" = 3 ] && grep -q '^✖ CV-05' "$LD/tudo"; else [ "$n" = "$q" ] && [ "$f" = 0 ]; fi
