#!/bin/bash
# LABORATÓRIO (PG16 descartável, só socket local). Peças reais lidas do git por SHA; nada privado é copiado para este repositório.
#   solutions-estudio: e9b3b6c (retorno nativo + janelas delegadas), ec71f3f (como o HML: trava por tarefa, saldo individual) · solutions-tests: e0891ef (missão autônoma, função v24)
# Bancos: antes (como o HML) · depois (com o pacote instalado)
A6=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); P6=$(cd "$A6/.." && pwd); G6=$(git -C "$A6" rev-parse --show-toplevel); ST=${SOLUTIONS_TESTS:-$G6/../solutions-tests}
for s in e9b3b6c ec71f3f; do git -C "$G6" cat-file -e $s^{commit} || { echo "FALTA $s: git fetch origin '+refs/heads/*:refs/remotes/origin/*'"; exit 1; }; done
git -C "$ST" cat-file -e e0891ef^{commit} || { echo "FALTA e0891ef em SOLUTIONS_TESTS=<clone de solutions-tests>"; exit 1; }
BD=$(mktemp -d); chmod 755 "$BD"; git -C "$G6" worktree add -q --detach "$BD/jr" e9b3b6c || exit 1
source "$BD/jr/protocolo/joana-integral/janela-retorno-corrigir/testes/base.sh"
trap 'parar_pg; rm -rf "$T" "$X" "$RC" "$BX"; git -C "$G6" worktree remove --force "$WT"; git -C "$G6" worktree remove --force "$BD/jr"; rm -rf "$BD"' EXIT
MA=homologacao/od016/missao-autonoma-20261227; mkdir "$BD/v24"; git -C "$ST" archive e0891ef $MA | tar -x -C "$BD/v24"; V24=$BD/v24/$MA/v24/funcao; ln -s "$FONTE" "$BD/fonte" 2>/dev/null
cp "$BD/v24/$MA/sql/missao.sql" "$BD/v24/$MA/limite-ciclo/limite-individual.sql" "$X/"; cp "$BD/v24/$MA/testes/missao.test.mjs" "$RNT/"
for f in como-no-hml hml-tarde; do git -C "$G6" show ec71f3f:integracao-d2/testes/$f.sql > "$X/$f.sql"; done
cp "${INSTALAR:-$P6/sql/instalar.sql}" "$X/d6_instalar.sql"; cp "$P6/sql/reverter.sql" "$X/d6_reverter.sql"; chmod -R a+rX "$X" "$BD"
$PSQL -q -c "create database antes template jr_so"; for f in missao como-no-hml limite-individual hml-tarde; do ap2 antes "$X/$f.sql"; done
$PSQL -q -c "create database depois template antes"; ap2 depois "$X/d6_instalar.sql"
export FUNCAO="file://$V24/" JRT="$BD/jr/protocolo/joana-integral/janela-retorno-corrigir/testes" A6; export FUNCAO_RN="$FUNCAO"
