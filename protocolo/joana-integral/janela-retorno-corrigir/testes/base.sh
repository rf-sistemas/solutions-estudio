#!/bin/bash
# LABORATÓRIO (PG16 descartável, só socket local; nada alcança o real). As duas peças REAIS juntas, lidas do git por SHA:
#   f47eb85 retorno nativo, com a bancada dele (nativa r9.1 919bde4, Central, PTS, canal do D3) · ecd1db1 janelas delegadas · 8712f73 passkey no banco · 3a314c8 passkey FICTÍCIA
# Bancos-molde: jr_antes (sem o delta) · jr (simulação da correção do D3 + delta) · jr_inv (delta antes da correção do D3) · jr_so (delta sem a correção do D3)
AQUI=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); export PECA=$(cd "$AQUI/.." && pwd); RG=$(git -C "$AQUI" rev-parse --show-toplevel)
for s in f47eb85 ecd1db1 8712f73 3a314c8 db48190; do git -C "$RG" cat-file -e $s^{commit} 2>/dev/null || { echo "FALTA o commit $s: git fetch origin (todos os ramos)"; exit 1; }; done
WT=$(mktemp -d)/rn; git -C "$RG" worktree add -q --detach "$WT" f47eb85 || exit 1; export PORTA=${PORTA:-55951} BASE=r91
source "$WT/protocolo/joana-integral/retorno-nativo/testes/base.sh"
trap 'parar_pg; rm -rf "$T" "$X" "$RC" "$BX"; git -C "$RG" worktree remove --force "$WT"' EXIT
mkdir -p "$X/jd"; git -C "$RG" archive ecd1db1 janelas-delegadas-d4 | tar -x -C "$X/jd"; JDP=$X/jd/janelas-delegadas-d4; cp "$JDP/nativa/janelas.mjs" "$FUNCAO_RN"
# só para a regressão das janelas: a nativa r9.1 com o encaixe das janelas (db48190), e o segredo fictício igual ao que a bancada do retorno usa. Nenhum teste muda
sed -i "s/segredo-de-teste/$(printf 5e%.0s {1..32})/g" "$JDP"/testes/*.mjs; export FUNCAO_JD=$BX/funcao-jd/; cp -r "$BASEV/funcao" "$FUNCAO_JD"; cp "$JDP/nativa/janelas.mjs" "$FUNCAO_JD"
git -C "$RG" show db48190:integracao-janelas-joana/nativa/nativa-r9-1.patch > "$X/r91.patch"; (cd "$FUNCAO_JD" && patch -s -p${NIVEL_PATCH:-5} < "$X/r91.patch") || { echo "FALHA: encaixe das janelas na r9.1"; exit 1; }
git -C "$RG" show 3a314c8:joana-estudio-d4/testes/apoio/assinar.mjs > "$X/assinar.mjs"; git -C "$RG" show 8712f73:custodia/sql/gerar-chave-banco.mjs > "$X/gerar.mjs"; git -C "$RG" show 8712f73:custodia/sql/d1_passkey_banco.sql > "$X/pk.sql"
node -e 'import(process.argv[1]).then((m) => process.stdout.write(JSON.stringify(m.CHAVE_TESTE)))' "$X/assinar.mjs" > "$X/chave.json"; node "$X/gerar.mjs" "$X/chave.json" > "$X/chave.sql"
cp "$PECA"/sql/*.sql "$AQUI/simulacao-d3.sql" "$X/"; [ -n "${DELTA_CORRIGIR:-}" ] && cp "$DELTA_CORRIGIR" "$X/janela_retorno_corrigir.sql"; chmod -R a+rX "$X"
$PSQL -q -c "create database jr_antes0 template rn"; for f in chave.sql pk.sql jd/janelas-delegadas-d4/sql/janelas_delegadas.sql jd/janelas-delegadas-d4/sql/retomada_nativa.sql jd/janelas-delegadas-d4/sql/ligar.sql; do ap2 jr_antes0 "$X/$f"; done
$PSQL -q -c "create database jr_so template jr_antes0"; ap2 jr_so "$X/janela_retorno_corrigir.sql"
$PSQL -q -c "create database jr_inv template jr_so"; ap2 jr_inv "$X/simulacao-d3.sql"
$PSQL -q -c "create database jr_antes template jr_antes0"; ap2 jr_antes "$X/simulacao-d3.sql"
$PSQL -q -c "create database jr template jr_antes"; ap2 jr "$X/janela_retorno_corrigir.sql"
export SQLJ="$JDP/sql" CLI="$JDP/cliente/delegacao.mjs" ASSINAR="$X/assinar.mjs" A183="$BASEV/testes/apoio183.mjs" FUNCAO="file://$FUNCAO_RN" JDP RNT="$WT/protocolo/joana-integral/retorno-nativo/testes" MD=jr
