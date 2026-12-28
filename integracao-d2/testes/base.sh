#!/bin/bash
# LABORATÓRIO (PG16 descartável, só socket local). Bancada do D1 para o ciclo nativo com as janelas (e9b3b6c), lida do git por SHA, mais o que só o HML tem (como-no-hml.sql)
# e a função EM USO no HML (solutions-tests 2bc9f2e: v24 do D1 + entrega única; SQL e testes da v24 em e0891ef), com o encaixe do D2. Bancos: d2_antes (como o HML) · d2 (com o delta, DESLIGADO)
AQ2=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); D2P=$(cd "$AQ2/.." && pwd); RG2=$(git -C "$AQ2" rev-parse --show-toplevel)
for s in e9b3b6c; do git -C "$RG2" cat-file -e $s^{commit} 2>/dev/null || { echo "FALTA o commit $s: git fetch origin (todos os ramos, histórico inteiro)"; exit 1; }; done
BD=$(mktemp -d); chmod 755 "$BD"; git -C "$RG2" worktree add -q --detach "$BD/jr" e9b3b6c || exit 1
source "$BD/jr/protocolo/joana-integral/janela-retorno-corrigir/testes/base.sh"
trap 'parar_pg; rm -rf "$T" "$X" "$RC" "$BX"; git -C "$RG2" worktree remove --force "$WT"; git -C "$RG2" worktree remove --force "$BD/jr"; rm -rf "$BD"' EXIT
ST=${SOLUTIONS_TESTS:-$RG2/../solutions-tests}; [ -d "$ST" ] || ST=/home/claude/solutions-tests; SHA_D8=b66906f
SHA_FUSO=2bc9f2e; for s in e0891ef $SHA_D8 $SHA_FUSO; do git -C "$ST" cat-file -e $s^{commit} 2>/dev/null || { echo "FALTA o commit $s em SOLUTIONS_TESTS=<clone de rf-sistemas/solutions-tests>"; exit 1; }; done
mkdir "$BD/v24" "$BD/d8"; MA=homologacao/od016/missao-autonoma-20261227; git -C "$ST" archive e0891ef $MA/v24/funcao $MA/sql $MA/testes $MA/limite-ciclo | tar -x -C "$BD/v24"
# 7N61AYDE: a base da função é a EM USO no HML (Edge v23 = v24 + entrega única), não mais a v24 auditada. CLASSIF=1: com a classificação 7N61AYDE encaixada antes
FUSO=homologacao/od016/funcao-em-uso-v23; git -C "$ST" archive $SHA_FUSO $FUSO | tar -x -C "$BD/v24"; rm -f "$BD/v24/$FUSO"/{SHA256SUMS,LEIA-ME.md,versao.json}; V24=$BD/v24/$FUSO
[ -n "${CLASSIF:-}" ] && { node "$RG2/joana-classificacao/encaixar.mjs" "$V24" "$BD/v23c" > /dev/null || exit 1; V24=$BD/v23c; }
git -C "$ST" archive $SHA_D8 | tar -x -C "$BD/d8" --wildcards '*canal-d8/sql/*' '*canal-d8/nativa/*'; D8P=$(dirname "$(find "$BD/d8" -path '*canal-d8/sql/1_executor_d8.sql' | head -1)"); cp "$BD/v24/$MA/sql/missao.sql" "$X/"; cp "$BD/v24/$MA/testes/missao.test.mjs" "$RNT/"; cp "$BD/v24/$MA/sql/missao_volta.sql" "$X/d2_missao_volta.sql"; cp "$D8P/1_executor_d8.sql" "$X/d2_d8.sql"
node "$D2P/funcao/encaixar.mjs" "$V24" "$BD/fn" > /dev/null || exit 1; ln -s "$FONTE" "$BD/fonte" 2>/dev/null
for f in d2_integracao d2_integracao_volta ligar desligar conferir; do cp "${SQLD2:-$D2P/sql}/$f.sql" "$X/d2_$f.sql" 2>/dev/null || cp "$D2P/sql/$f.sql" "$X/d2_$f.sql"; done; [ -n "${DELTA_D2:-}" ] && cp "$DELTA_D2" "$X/d2_d2_integracao.sql"
# a delegação fictícia da bancada passa a listar o D2, como a REAL já lista (custodia/chaves-ordens.json no main)
node -e 'const f=process.argv[1],fs=require("fs");let s=fs.readFileSync(f,"utf8");const n=s.replace(/(delegacoes:[\s\S]{0,300}?para: ?\[)/, "$1\"desenvolvedor-2\", ");if(n===s){console.error("FALHA: delegação da bancada");process.exit(1)}fs.writeFileSync(f,n)' "$X/apoio.mjs" || exit 1
cp "$AQ2"/{como-no-hml,hml-tarde}.sql "$X/"; cp "$BD/v24/$MA/limite-ciclo/limite-individual.sql" "$X/"; cp "$BD/v24/$MA/limite-ciclo/limite-individual_volta.sql" "$X/d2_limite_volta.sql"; chmod -R a+rX "$X" "$BD"
$PSQL -q -c "create database d2_antes template jr_so"; ap2 d2_antes "$X/missao.sql"; ap2 d2_antes "$X/como-no-hml.sql"; ap2 d2_antes "$X/limite-individual.sql"; ap2 d2_antes "$X/hml-tarde.sql"
$PSQL -q -c "create database d2 template d2_antes"; ap2 d2 "$X/d2_d2_integracao.sql"
export FUNCAO_V24="file://$V24/" FUNCAO_D2="file://$BD/fn/" JRT="$BD/jr/protocolo/joana-integral/janela-retorno-corrigir/testes" AQ2 D2P
[ "${COM:-d2}" = v24 ] && FN=$FUNCAO_V24 || FN=$FUNCAO_D2; export FUNCAO="$FN" FUNCAO_RN="$FN"
