#!/bin/bash
# LABORATÓRIO (PG16 descartável, só socket local; nada alcança o real). Monta por SHA, sem copiar para o ramo:
#   7049125 Joana nativa v1.8.3-r4 do D1, com a bancada dela (Central, PTS e canal do Estúdio reais) · 8712f73 passkey conferida no banco (D1) · 3a314c8 passkey FICTÍCIA
# Deixa: $MD_OFF (instalado, desligado), $MD (instalado e ligado), jn183 (sem a peça), $FUNCAO (nativa com o encaixe), $PSQL, $X.
JD=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); PK=$(cd "$JD/.." && pwd); RG=$(git -C "$JD" rev-parse --show-toplevel); SQLJD=${SQLJD:-$PK/sql}
R4=70491252; R4=$(git -C "$RG" rev-parse 7049125^{commit}); WT=$(mktemp -d)/r4; git -C "$RG" worktree add -q --detach "$WT" $R4 || exit 1
export PORTA=${PORTA:-55821}; source "$WT/protocolo/joana-integral/v183/testes/base.sh"
trap 'parar_pg; rm -rf "$T" "$X" "$RC"; git -C "$RG" worktree remove --force "$WT"' EXIT
git -C "$RG" show 3a314c8:joana-estudio-d4/testes/apoio/assinar.mjs > "$X/assinar.mjs"; git -C "$RG" show 8712f73:custodia/sql/gerar-chave-banco.mjs > "$X/gerar.mjs"; git -C "$RG" show 8712f73:custodia/sql/d1_passkey_banco.sql > "$X/pk.sql"
node -e 'import(process.argv[1]).then((m) => process.stdout.write(JSON.stringify(m.CHAVE_TESTE)))' "$X/assinar.mjs" > "$X/chave.json"; node "$X/gerar.mjs" "$X/chave.json" > "$X/chave.sql"
mkdir -p "$X/jd"; cp "$SQLJD"/*.sql "$X/jd/"; chmod -R a+rX "$X"
cp -r "$WT/protocolo/joana-integral/v183/funcao" "$X/funcao-jd"; (cd "$X/funcao-jd" && patch -s -p5 < "${NATIVA:-$PK/nativa}/nativa-r4.patch") || { echo "FALHA: encaixe da nativa"; exit 1; }
cp "${NATIVA:-$PK/nativa}/janelas.mjs" "$X/funcao-jd/"; cp -r "$PK/cliente" "$X/"; chmod -R a+rX "$X"
$PSQL -q -c "create database jd_pre template jn183"; ap2 jd_pre "$X/chave.sql"; ap2 jd_pre "$X/pk.sql"
$PSQL -q -c "create database jd_off template jd_pre"; ap2 jd_off "$X/jd/janelas_delegadas.sql"; ap2 jd_off "$X/jd/retomada_nativa.sql"
$PSQL -q -c "create database jd_on template jd_off"; ap2 jd_on "$X/jd/ligar.sql"
export FUNCAO="file://$X/funcao-jd/" MD=jd_on MD_OFF=jd_off MD_PRE=jd_pre SQLJ="$X/jd" CLI="$X/cliente/delegacao.mjs" ASSINAR="$X/assinar.mjs" A183="$WT/protocolo/joana-integral/v183/testes/apoio183.mjs" T183="$WT/protocolo/joana-integral/v183/testes"
