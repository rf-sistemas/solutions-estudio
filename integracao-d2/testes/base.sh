#!/bin/bash
# LABORATÓRIO (PG16 descartável, só socket local). Bancada do D1 para o ciclo nativo com as janelas (e9b3b6c), lida do git por SHA, mais o que só o HML tem (como-no-hml.sql)
# e a função que está no HML (v21, guardada pelo D4 em 81fa5a4), com o encaixe do D2. Bancos: d2_antes (como o HML) · d2 (com o delta, DESLIGADO)
AQ2=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); D2P=$(cd "$AQ2/.." && pwd); RG2=$(git -C "$AQ2" rev-parse --show-toplevel)
for s in e9b3b6c 81fa5a4; do git -C "$RG2" cat-file -e $s^{commit} 2>/dev/null || { echo "FALTA o commit $s: git fetch origin (todos os ramos, histórico inteiro)"; exit 1; }; done
BD=$(mktemp -d); chmod 755 "$BD"; git -C "$RG2" worktree add -q --detach "$BD/jr" e9b3b6c || exit 1
source "$BD/jr/protocolo/joana-integral/janela-retorno-corrigir/testes/base.sh"
trap 'parar_pg; rm -rf "$T" "$X" "$RC" "$BX"; git -C "$RG2" worktree remove --force "$WT"; git -C "$RG2" worktree remove --force "$BD/jr"; rm -rf "$BD"' EXIT
mkdir "$BD/v21"; git -C "$RG2" archive 81fa5a4 continuidade-d4/evidencias/funcao-v21 | tar -x -C "$BD/v21"; V21=$BD/v21/continuidade-d4/evidencias/funcao-v21
node "$D2P/funcao/encaixar.mjs" "$V21" "$BD/fn" > /dev/null || exit 1; ln -s "$FONTE" "$BD/fonte" 2>/dev/null
for f in d2_integracao d2_integracao_volta ligar desligar conferir; do cp "${SQLD2:-$D2P/sql}/$f.sql" "$X/d2_$f.sql" 2>/dev/null || cp "$D2P/sql/$f.sql" "$X/d2_$f.sql"; done; [ -n "${DELTA_D2:-}" ] && cp "$DELTA_D2" "$X/d2_d2_integracao.sql"
# a delegação fictícia da bancada passa a listar o D2, como a REAL já lista (custodia/chaves-ordens.json no main)
node -e 'const f=process.argv[1],fs=require("fs");let s=fs.readFileSync(f,"utf8");const n=s.replace(/(delegacoes:[\s\S]{0,300}?para: ?\[)/, "$1\"desenvolvedor-2\", ");if(n===s){console.error("FALHA: delegação da bancada");process.exit(1)}fs.writeFileSync(f,n)' "$X/apoio.mjs" || exit 1
cp "$AQ2/como-no-hml.sql" "$X/"; chmod -R a+rX "$X" "$BD"
$PSQL -q -c "create database d2_antes template jr_so"; ap2 d2_antes "$X/como-no-hml.sql"
$PSQL -q -c "create database d2 template d2_antes"; ap2 d2 "$X/d2_d2_integracao.sql"
export FUNCAO_V21="file://$V21/" FUNCAO_D2="file://$BD/fn/" JRT="$BD/jr/protocolo/joana-integral/janela-retorno-corrigir/testes" AQ2 D2P
[ "${COM:-d2}" = v21 ] && FN=$FUNCAO_V21 || FN=$FUNCAO_D2; export FUNCAO="$FN" FUNCAO_RN="$FN"
