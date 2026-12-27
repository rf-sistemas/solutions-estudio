#!/bin/bash
# ORD-20261227-YEB1XTEH · bash joana-classificacao/testes/rodar-sem-privado.sh   (Node 22+, PostgreSQL 16; sem o solutions-tests)
# Prova só a CLASSIFICAÇÃO, com o que está no histórico deste repositório:
#  - intencao.mjs e veto.mjs EXATOS da função em uso (sha256 conferido); os outros arquivos são os da v21 (o encaminhar.mjs NÃO é o em uso);
#  - _enc_norm/_enc_condicao/_enc_comando do SQL v1.8.3, com o md5 de _enc_condicao conferido pelo próprio enc_neutro.sql.
# 339, 373 e 520 são TEXTOS FICTÍCIOS montados com os trechos citados no LEIA-ME. O texto real só é provado por rodar.sh.
# Ficam de fora: L-01 (limite) e T-01/T-02 (tela).
AQ=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd); RG=$(git -C "$AQ" rev-parse --show-toplevel)
V21=8a165acf788677416eda75256d35f75d66584540; BLOBSQL=035f66c4e
git -C "$RG" cat-file -e $V21^{commit} 2>/dev/null && git -C "$RG" cat-file -e $BLOBSQL 2>/dev/null || { echo "FALTA histórico: git fetch origin (todos os ramos, histórico inteiro)"; exit 1; }
T=$(mktemp -d); chmod 755 "$T"; PGB=$(ls -d /usr/lib/postgresql/16/bin 2>/dev/null || dirname "$(command -v initdb)"); export PATH=$PGB:$PATH; U=postgres
git -C "$RG" archive $V21 continuidade-d4/evidencias/funcao-v21 | tar -x -C "$T"; V=$T/continuidade-d4/evidencias/funcao-v21; mkdir "$T/lei"
for f in intencao.mjs veto.mjs; do grep -q "^$(sha256sum < "$V/$f" | cut -d' ' -f1)  $f$" "$AQ/base-hml-v23.SHA256SUMS" || { echo "PARAR: $f não é o da função em uso"; exit 1; }; done
# cópia de laboratório do pacote: a base passa a ser esta pasta e só a troca do intencao.mjs é aplicada (o encaixar.mjs do pacote não muda)
cp -r "$AQ" "$T/p"; (cd "$V" && sha256sum *) > "$T/p/base-hml-v23.SHA256SUMS"
node -e 'const fs=require("fs"),f=process.argv[1],s=fs.readFileSync(f,"utf8"),a="const novo = {};";if(s.split(a).length!==2)process.exit(1);fs.writeFileSync(f,s.replace(a,"delete T[\"encaminhar.mjs\"]; delete T[\"nucleo.mjs\"]; "+a))' "$T/p/encaixar.mjs" || exit 1
node "$T/p/encaixar.mjs" "$V" "$T/fn" > /dev/null || exit 1
[ "$(id -u)" = 0 ] && { chown -R postgres "$T"; RUN="su postgres -c"; } || RUN="bash -c"
$RUN "$PGB/initdb -D $T/pg -A trust -U $U > /dev/null && $PGB/pg_ctl -D $T/pg -w -o '-k $T -p 56479 -c listen_addresses= -c fsync=off' -l $T/pg.log start > /dev/null" || exit 1
trap '$RUN "$PGB/pg_ctl -D $T/pg stop -m immediate" > /dev/null 2>&1; rm -rf "$T"' EXIT; export PGHOST=$T PGPORT=56479 PGUSER=$U
git -C "$RG" cat-file blob $BLOBSQL > "$T/v183.sql"
python3 -I - "$T/v183.sql" > "$T/tres.sql" <<'P' || exit 1
import re,sys
s=open(sys.argv[1]).read(); print("create schema joana_memoria;")
for f in ("_enc_norm","_enc_condicao","_enc_comando"):
    m=list(re.finditer(r"create (?:or replace )?function joana_memoria\."+f+r"\([^)]*\).*?as (\$\w*\$).*?\1[^;]*;",s,re.S|re.I)); assert len(m)==1,(f,len(m)); print(m[0][0])
P
createdb -T template0 fonte && psql -X -q -v ON_ERROR_STOP=1 -d fonte -f "$T/tres.sql" || exit 1
for f in _enc_norm _enc_condicao _enc_comando; do psql -X -qtA -d fonte -c "select pg_get_functiondef(oid) from pg_proc where proname = '$f'" > "$T/lei/$f.sql"; done
cat > "$T/inc.json" <<'J'
[{"seq":339,"texto":"Desenvolva uma calculadora simples no laboratório. Encaminhe ao D1 e, após a entrega, ao D3 para auditoria.","resposta":""},
 {"seq":373,"texto":"Encaminhe ao D1: revise a tela de login, sem ultrapassar autorizações assinadas. No relatório, separe o que está pronto e o que depende da minha assinatura ou autorização.","resposta":""},
 {"seq":520,"texto":"Encaminhe ao D1: corrija o título da tela de login. Validar em laboratório. D3 auditará somente essa alteração.","resposta":""}]
J
chmod -R a+rX "$T/lei"; export FUNCAO_ANTES=$V INCIDENTES=$T/inc.json SQL_LEITURA=$T/lei
export NODE_OPTIONS="--test-name-pattern=^(C|K|S)-"
r() { node --test --test-reporter=spec "$@" 2>&1 | sed -E 's/ \([0-9.]+ms\)//' | grep -E "^(✔|✖|﹣) ${SO:-}|^ℹ (tests|pass|fail)" | awk '!v[$0]++'; }
echo "== antes: intencao.mjs em uso, sem encaixe (as 3 C TÊM de falhar)"; FUNCAO=$V r "$T/p/testes/classificacao.test.mjs" | grep -E '^✖ C|^ℹ'
echo "== depois: classificação e contraprovas"; FUNCAO=$T/fn r "$T/p/testes/classificacao.test.mjs" | tee "$T/a"
echo "== SQL em PG16 descartável e paridade JS/SQL"; FUNCAO=$T/fn r "$T/p/testes/sql.test.mjs" | tee "$T/b"
grep -q '^ℹ fail 0' "$T/a" && grep -q '^ℹ fail 0' "$T/b" || { echo "FALHOU: os defeitos plantados não valem sem a base verde"; exit 1; }
echo "== defeitos plantados (só os de classificação)"
grep -vE '^plantar "(o motivo do limite|a tela volta)' "$T/p/testes/mutacoes.sh" > "$T/p/testes/m.sh"; bash "$T/p/testes/m.sh" "$V"
