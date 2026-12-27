#!/bin/bash
# LABORATÓRIO (PostgreSQL 16 descartável, só socket local; nenhuma rede). Só usa o que está NESTE repositório: a bancada do D1 (e9b3b6c), lida do git por SHA,
# mais as 15 funções lidas do HML que o pacote do D2 guarda em sql/base. Não precisa do solutions-tests (a missão e a função v24 da Joana Nativa ficam de fora).
# Bancos-molde: lab_antes (sem o D2) · lab (com o D2 instalado, DESLIGADO)
LQ=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); LP=$(cd "$LQ/.." && pwd); LR=$(git -C "$LQ" rev-parse --show-toplevel); SHA_BANCADA=e9b3b6c SHA_FUNCAO=916b55f
for s in $SHA_BANCADA $SHA_FUNCAO; do git -C "$LR" cat-file -e $s^{commit} 2>/dev/null || { echo "FALTA o commit $s: git fetch --unshallow origin '+refs/heads/*:refs/remotes/origin/*'"; exit 1; }; done
LD=$(mktemp -d); chmod 755 "$LD"; git -C "$LR" worktree add -q --detach "$LD/jr" $SHA_BANCADA || exit 1
export PORTA=${PORTA:-56733}; source "$LD/jr/protocolo/joana-integral/janela-retorno-corrigir/testes/base.sh" > "$LD/base.log" 2>&1 || { tail -5 "$LD/base.log"; exit 1; }
trap 'parar_pg; rm -rf "$T" "$X" "$RC" "$BX"; git -C "$RG" worktree remove --force "$WT"; git -C "$LR" worktree remove --force "$LD/jr"; rm -rf "$LD"' EXIT
mkdir "$LD/fn"; git -C "$LR" archive $SHA_FUNCAO supabase/functions/pts-hml custodia/ordens-core.mjs | tar -x -C "$LD/fn"; export LAB_FN="$LD/fn/supabase/functions/pts-hml" LAB_SQL="$LD/sql"; mkdir "$LAB_SQL"
cp "$LP"/sql/*.sql "$LP/testes/como-no-hml.sql" "$LAB_SQL/"
# as 15 funções como estão no HML; sem conferir o corpo, porque duas citam tabelas da missão, que não está neste repositório
python3 -I -c 'import json,sys; print("set check_function_bodies = off;"); [print(v["def"].rstrip() + ";") for v in json.load(open(sys.argv[1])).values()]' "$LP/sql/base/funcoes-hml.json" > "$LAB_SQL/base15.sql"
chmod -R a+rX "$LD"; ap() { $PSQL -d "$1" -q -v ON_ERROR_STOP=1 -f "$LAB_SQL/$2" > "$LD/ap.log" 2>&1 || { echo "FALHA $1 $2: $(grep -m2 ERROR "$LD/ap.log")"; exit 1; }; }
$PSQL -q -c "create database lab_antes template jr_so"; ap lab_antes como-no-hml.sql; ap lab_antes base15.sql
$PSQL -q -c "create database lab template lab_antes"; ap lab d2_integracao.sql
