#!/bin/bash
# LABORATÓRIO (PostgreSQL 16 descartável, só socket local; sem rede e sem repositório privado). Usa o consolidado instalado (d1496651), lido do git por SHA: Central, PTS, canal, encaminhamento, retorno e missão da bancada dele,
# com os três pacotes instalados (molde "cheio"), a missão LIGADA e a porta real dos registros por tarefa (07229c8). Função: v21 pública + âncoras da v28 + encaixes do D2 e da missão (a v29 real não está aqui) + este encaixe.
# SEM=1 = a mesma bancada SEM este encaixe (contraprova). MODULO=<arquivo> / ENCAIXE=<arquivo> trocam contexto.mjs / encaixar.mjs (defeitos plantados)
CT=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); export CT CP=$(cd "$CT/.." && pwd); CG=$(git -C "$CT" rev-parse --show-toplevel); CONS=d1496651e13d9ce50ee94f8ac57ffbf8a7b3c788 REG=07229c8b2f695e1927cb3688e51c920e7ae6c04c
for c in $CONS $REG; do git -C "$CG" cat-file -e $c^{commit} 2>/dev/null || { echo "FALTA o commit $c: git fetch origin '+refs/heads/*:refs/remotes/origin/*'"; exit 1; }; done
CW=$(mktemp -d); chmod 755 "$CW"; git -C "$CG" worktree add -q --detach "$CW/cons" $CONS || exit 1
mkdir "$CW/enc"; cp "$CP"/funcao/*.mjs "$CW/enc/"; [ -n "${MODULO:-}" ] && cp "$MODULO" "$CW/enc/contexto.mjs"; [ -n "${ENCAIXE:-}" ] && cp "$ENCAIXE" "$CW/enc/encaixar.mjs"
export PORTA=${PORTA:-58231}; source "$CW/cons/integridade-missao-d2/testes/base.sh"; trap 'parar_pg; rm -rf "$T" "$X" "$RC" "$BX"; git -C "$RG" worktree remove --force "$WT"; git -C "$LR" worktree remove --force "$LD/jr"; git -C "$CG" worktree remove --force "$CW/cons"; rm -rf "$LD" "$CW"' EXIT
source "$CW/cons/consolidacao-v28/testes/montar.sh"; git -C "$CG" show $REG:protocolo/joana-integral/registros-reais/sql/registros_reais.sql > "$LD/cv/registros.sql"; chmod a+r "$LD/cv/registros.sql"
$PSQL -q -c "create database ctx template cheio"; cv ctx registros; aim ctx ligar.sql
export FN_ANTES="$LD/fn-im"; node "$CW/enc/encaixar.mjs" "$FN_ANTES" "$LD/fn-ctx" > "$LD/ctx.log" 2>&1 || { cat "$LD/ctx.log"; exit 1; }; chmod -R a+rX "$LD"
[ -n "${SEM:-}" ] || export FUNCAO="file://$LD/fn-ctx/" FUNCAO_RN="file://$LD/fn-ctx/"; export FN_CTX="$LD/fn-ctx"
