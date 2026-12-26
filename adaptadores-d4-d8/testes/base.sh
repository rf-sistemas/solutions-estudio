#!/bin/bash
# D7 · laboratório dos adaptadores: PG16 descartável (só socket local) com o conjunto D1+D4 JÁ PRONTO (coordenacao-d4/testes/conjunto/base.sh,
# sem alteração), mais o despertar da Joana que está no HML e o cadastro gerado aqui. Rede só em 127.0.0.1. DENO=caminho do deno 2.1+.
export DENO=${DENO:-$(command -v deno || true)}; [ -x "$DENO" ] || { echo "falta o Deno (npm i deno@2.1.4 serve): DENO=/caminho/deno"; exit 2; }
export PORTA=${PORTA:-56171} D7=adaptadores-d4-d8
source "$(dirname "${BASH_SOURCE[0]}")/../../coordenacao-d4/testes/conjunto/base.sh"
SV=3ff0307; git cat-file -e $SV^{commit} 2>/dev/null || git fetch -q origin claude/d1-despertar-joana; SE=$(git rev-parse e085645)
git archive $SV supabase/prova | tar -x -C "$Q"; git archive $SE protocolo/despertar-joana/sql | tar -x -C "$Q"; git archive b53edd6 registro-agentes custodia | tar -x -C "$Q"; chmod -R a+rX "$Q"
# peças onde os adaptadores entram, cada uma na versão em uso: ponte e custódia do main; pts-hml v2.14-d3 (a do HML, com o canal direto do D3).
# A fonte da v2.14-d3 está só no solutions-tests, que é privado: é lida do git na hora, conferida por hash e nunca copiada para este repositório.
export D7_CODIGO=$TMP/codigo D7_EDGE=$TMP/edge D7_SAIDA=$TMP/saida D7_NOAR=$TMP/noar; mkdir -p "$D7_CODIGO" "$D7_EDGE" "$D7_SAIDA" "$D7_NOAR"
# D7_SO_BANCO=1: sem o solutions-tests (rotina pública), prepara só a parte de banco; nada da função é conferido
if [ -z "${D7_SO_BANCO:-}" ]; then
SC=bf707969e898e29ebed4d33517ceaf5859424d32 FC=homologacao/od016/fonte-central-v2.14-d3-20261225; export D7_TESTS=${D7_TESTS:-/home/user/solutions-tests}
git -C "$D7_TESTS" cat-file -e $SC 2>/dev/null || { echo "falta o clone do solutions-tests com $SC: D7_TESTS=/caminho"; exit 2; }
git -C "$D7_TESTS" archive $SC $FC | tar -x -C "$TMP"; (cd "$TMP/$FC/funcao" && sha256sum -c --quiet ../SHA256SUMS) || { echo "a fonte da Central não confere"; exit 1; }
cp -r "$TMP/$FC/funcao/." "$D7_NOAR/"; cp -r "$TMP/$FC/funcao/." "$D7_EDGE/"
fi
git archive 916b55f supabase/functions/mcp-estudio-v21 | tar -x -C "$D7_EDGE"
git archive ${D7_MAIN:-origin/main} ponte custodia .github atividade.html credencial.html docs/acionamento | tar -x -C "$D7_CODIGO"
python3 $D7/propostas/aplicar.py "$D7_CODIGO" ponte janela tela credencial >/dev/null || exit 1
[ -n "${D7_SO_BANCO:-}" ] || python3 $D7/propostas/aplicar.py "$D7_EDGE" edge janela conector-modulos >/dev/null || exit 1
cp $D7/cliente/central.mjs "$D7_CODIGO/ponte/v2/"; cp $D7/rotina/d4-d8-rotina.md "$D7_CODIGO/docs/acionamento/"
node $D7/cadastro/gerar.mjs "$Q/registro-agentes" "$D7_CODIGO/custodia/chaves-ordens.json" "$D7_SAIDA" >/dev/null || exit 1; chmod -R a+rX "$TMP/saida"
export DENO_DIR=${DENO_DIR:-/tmp/deno-d7}; [ -n "${D7_SO_BANCO:-}" ] || (cd "$D7_EDGE/supabase/functions/pts-hml" && NO_COLOR=1 "$DENO" check index.ts >"$TMP/check" 2>&1) || { cat "$TMP/check"; exit 1; }
$PSQL -q -c "create database d7antes template junto"; ap d7antes "$Q/supabase/prova/prova_eventos_v02.sql" "$Q/protocolo/despertar-joana/sql/despertar_joana_v03.sql"
grep -q 'D7: dia inteiro' acionamento-d4/sql/d4_acionamento.sql || ap d7antes $D7/operacao/dia_inteiro.sql   # do 71467be em diante a regra já vem no arquivo do D4
$PSQL -q -c "create database d7base template d7antes"; ap d7base "$D7_SAIDA/cadastro.sql"
# janelas delegadas do D4 (4c13164: B-1, R-1 e L-1), lidas do git sem alteração, com a passkey conferida no banco (D1 8712f73) e a chave de TESTE:
#   d7jd0 = d7antes + passkey (sem a peça)   d7jd = d7base + passkey + peça do D4, LIGADA e sem delegação nenhuma
SJ=${D7_JANELAS:-4c13164}; git cat-file -e $SJ^{commit} 2>/dev/null || git fetch -q origin claude/d4-janelas-delegadas
export D7_JD=$TMP/jd; mkdir -p "$D7_JD"; git archive $SJ janelas-delegadas-d4 | tar -x -C "$D7_JD"; JQ=$D7_JD/janelas-delegadas-d4/sql
[ -z "${D7_JANELAS_PATCH:-}" ] || patch -s -d "$D7_JD" -p1 < "$D7_JANELAS_PATCH" || { echo "a proposta não entra nas janelas do D4"; exit 1; }   # ensaio de uma correção proposta, só na cópia
git archive 8712f73 custodia/sql | tar -x -C "$D7_JD"; node "$D7_JD/custodia/sql/gerar-chave-banco.mjs" "$D4_PECAS/chave-teste.json" > "$D7_JD/chave.sql"; chmod -R a+rX "$D7_JD"
passkey() { um "$1" "$D7_JD/chave.sql" >/dev/null || true; um "$1" "$D7_JD/custodia/sql/d1_passkey_banco.sql" >/dev/null || true; }   # já presentes no conjunto do D4: a segunda vez é recusada
$PSQL -q -c "create database d7jd0 template d7antes"; passkey d7jd0; $PSQL -q -c "create database d7jd template d7base"; passkey d7jd
ap d7jd "$JQ/janelas_delegadas.sql" "$JQ/ligar.sql"
# a pts-hml com as duas propostas do D4 (prontidão e capacidade) JUNTO com as peças deste pacote. Só delegadas.sh a usa; os outros testes ficam com o pacote sozinho
JP=$D7_JD/janelas-delegadas-d4/painel; export D7_EDGE_JD=$TMP/edge-jd
parte() { python3 - "$JP/capacidade-painel.patch" "$@" <<'P'
import re, sys
print("".join(p for p in re.split(r"(?m)^(?=--- a/)", open(sys.argv[1], encoding="utf-8").read()) if any(p.startswith("--- a/" + n) for n in sys.argv[2:])), end="")
P
}
propostas_d4() { parte custodia supabase > "$TMP/cap.patch" && (cd "$1" && patch -s -p1 --no-backup-if-mismatch < "$JP/prontidao-edge.patch" && patch -s -p1 --no-backup-if-mismatch < "$TMP/cap.patch" && cp "$JP/prontidao.mjs" supabase/functions/pts-hml/); }
if [ -n "${D7_SO_BANCO:-}" ]; then :; elif [ -d "$JP" ]; then cp -r "$D7_EDGE" "$D7_EDGE_JD" && propostas_d4 "$D7_EDGE_JD" && (cd "$D7_EDGE_JD/supabase/functions/pts-hml" && NO_COLOR=1 "$DENO" check index.ts >"$TMP/check" 2>&1) || { cat "$TMP/check"; echo "as propostas do D4 não entram junto com o pacote"; exit 1; }; else D7_EDGE_JD=$D7_EDGE; fi
