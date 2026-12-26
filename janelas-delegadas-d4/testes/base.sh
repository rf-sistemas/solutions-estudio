#!/bin/bash
# LABORATÓRIO (PG16 descartável, só socket local; nada alcança o real). Monta por SHA, sem copiar para o ramo:
#   Joana nativa v1.8.3 do D1 (NATIVA_V=r5: ee03e69, o padrão; NATIVA_V=r4: 7049125), com a bancada dela (Central, PTS e canal do Estúdio reais) · 8712f73 passkey conferida no banco (D1) · 3a314c8 passkey FICTÍCIA
# Deixa: $MD_OFF (instalado, desligado), $MD (instalado e ligado), jn183 (sem a peça), $FUNCAO (nativa com o encaixe), $PSQL, $X.
JD=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); PK=$(cd "$JD/.." && pwd); RG=$(git -C "$JD" rev-parse --show-toplevel); SQLJD=${SQLJD:-$PK/sql}
NATIVA_V=${NATIVA_V:-r5}; case $NATIVA_V in r4) REV=7049125;; r5) REV=ee03e69;; *) echo "NATIVA_V: r4 ou r5"; exit 1;; esac; export NATIVA_V
for s in 3a314c8 8712f73 8c5430d 167d059 a9b6654 88d94fd; do git -C "$RG" cat-file -e $s^{commit} 2>/dev/null || { echo "FALTA o commit $s: rode git fetch origin (todos os ramos)"; exit 1; }; done; REV=$(git -C "$RG" rev-parse $REV^{commit}) || exit 1; WT=$(mktemp -d)/nativa; git -C "$RG" worktree add -q --detach "$WT" $REV || exit 1
export PORTA=${PORTA:-55821}; source "$WT/protocolo/joana-integral/v183/testes/base.sh"
trap 'parar_pg; rm -rf "$T" "$X" "$RC"; git -C "$RG" worktree remove --force "$WT"' EXIT
git -C "$RG" show 3a314c8:joana-estudio-d4/testes/apoio/assinar.mjs > "$X/assinar.mjs"; git -C "$RG" show 8712f73:custodia/sql/gerar-chave-banco.mjs > "$X/gerar.mjs"; git -C "$RG" show 8712f73:custodia/sql/d1_passkey_banco.sql > "$X/pk.sql"
node -e 'import(process.argv[1]).then((m) => process.stdout.write(JSON.stringify(m.CHAVE_TESTE)))' "$X/assinar.mjs" > "$X/chave.json"; node "$X/gerar.mjs" "$X/chave.json" > "$X/chave.sql"
mkdir -p "$X/jd"; cp "$SQLJD"/*.sql "$X/jd/"; git -C "$RG" show 8712f73:custodia/sql/d1_janela_passkey.sql > "$X/jd/d1_janela_passkey.sql"; chmod -R a+rX "$X"
cp -r "$WT/protocolo/joana-integral/v183/funcao" "$X/funcao-jd"; (cd "$X/funcao-jd" && patch -s -p5 < "${NATIVA:-$PK/nativa}/nativa-$NATIVA_V.patch") || { echo "FALHA: encaixe da nativa"; exit 1; }
cp "${NATIVA:-$PK/nativa}/janelas.mjs" "$X/funcao-jd/"; cp -r "$PK/cliente" "$X/"; chmod -R a+rX "$X"
$PSQL -q -c "create database jd_pre template jn183"; ap2 jd_pre "$X/chave.sql"; ap2 jd_pre "$X/pk.sql"
$PSQL -q -c "create database jd_off template jd_pre"; ap2 jd_off "$X/jd/janelas_delegadas.sql"; ap2 jd_off "$X/jd/retomada_nativa.sql"
$PSQL -q -c "create database jd_on template jd_off"; ap2 jd_on "$X/jd/ligar.sql"
export FUNCAO="file://$X/funcao-jd/" MD=jd_on MD_OFF=jd_off MD_PRE=jd_pre SQLJ="$X/jd" CLI="$X/cliente/delegacao.mjs" ASSINAR="$X/assinar.mjs" A183="$WT/protocolo/joana-integral/v183/testes/apoio183.mjs" T183="$WT/protocolo/joana-integral/v183/testes"
# painel do D1 e do D7 com as propostas de capacidade e de prontidão (painel/*.patch): antes e depois, sem tocar nos arquivos deles
export PAINEL="$X/painel" PAINEL_ANTES="$X/painel-antes"; mkdir -p "$PAINEL_ANTES"; git -C "$RG" archive 8712f73 custodia/ordens-core.mjs atividade.html supabase/functions/pts-hml supabase/testes/janela2/janela2.test.mjs | tar -x -C "$PAINEL_ANTES"; cp -r "$PAINEL_ANTES" "$PAINEL"; (cd "$PAINEL" && patch -s -p1 < "$PK/painel/capacidade-painel.patch" && patch -s -p1 < "$PK/painel/prontidao-edge.patch" && cp "$PK/painel/prontidao.mjs" supabase/functions/pts-hml/) || { echo "FALHA: proposta do painel"; exit 1; }
# conector v28 do D1, antes e depois da linha nova da saúde; a v2.14-d3 (ramo claude/d4-rota-aprovacao-v214) tem de aceitar as duas propostas
mkdir -p "$X/con-antes" "$X/con" "$X/v214"; git -C "$RG" show 167d059:protocolo/joana-integral/v18/mcp-estudio-v28/index.ts | tee "$X/con-antes/index.ts" > "$X/con/index.ts"; (cd "$X/con" && patch -s -p1 < "$PK/painel/conector-saude.patch") || { echo "FALHA: proposta do conector"; exit 1; }
git -C "$RG" archive 8c5430d custodia/ordens-core.mjs atividade.html supabase/functions/pts-hml | tar -x -C "$X/v214"; (cd "$X/v214" && patch -s -p1 < "$PK/painel/capacidade-painel.patch" && patch -s -p1 < "$PK/painel/prontidao-edge.patch") || { echo "FALHA: propostas sobre a v2.14-d3"; exit 1; }
for f in a9b6654:adaptadores-d4-d8/cadastro/saida/identidades/d6-rotina.json:d6.json 88d94fd:ponte/v2/chaves/dev1-rotina.json:d1.json 88d94fd:custodia/chaves-ordens.json:chaves.json 88d94fd:custodia/renato-passkey.json:passkey.json; do git -C "$RG" show "${f%:*}" > "$X/real-${f##*:}"; done; chmod -R a+rX "$X"
