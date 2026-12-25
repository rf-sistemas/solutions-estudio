# Bancada: a do D1 (ritmo-central/testes/base.sh e o cabeçalho de integracao-operacao/testes/ordem.test.mjs), só lida. As duas falhas a mais entram na cópia: resposta perdida com gravação tardia, e falhas em sequência.
RZ=$(cd "$AQUI/../.." && pwd); ORIGEM=${ORIGEM:-v30}; source "$RZ/ritmo-central/testes/base.sh" > /dev/null; set +e; echo 'export { arquivos };' >> "$X/apoio.mjs"
montar() { # raiz da árvore, banco com a correção, arquivo de teste a escrever
  node "$1/correcao-operacao/implantacao/encaixe.mjs" "$1/protocolo/joana-integral/v18/mcp-estudio-$ORIGEM/index.ts" "$T/indice-$2.ts" || return 1
  A="$1/protocolo/joana-integral/v18/mcp-estudio-$ORIGEM/index.ts" OP=$2 RAIZ_T=$1 SAIDA=$3 node -e '
    const fs = require("fs"), e = process.env; let s = fs.readFileSync(e.RAIZ_T + "/integracao-operacao/testes/ordem.test.mjs", "utf8"); const t = (a, b) => { if (s.split(a).length !== 2) throw new Error("cabeçalho do D1 mudou: " + a); s = s.replace(a, () => b); };
    s = s.slice(0, s.indexOf("\ntest(\"OI-01") + 1); t("molde ?? \"op\"", "molde ?? \"" + e.OP + "\""); t("new URL(\"../..\", import.meta.url).pathname", JSON.stringify(e.RAIZ_T + "/"));
    t("{ f = falha; falha = null; }", "{ f = falha; falha = f.proxima ?? null; }"); t("if (f?.quando === \"antes\") return", "if (f?.quando === \"tarde\") { j({ message: \"tempo esgotado\" }, 500); await f.libera; await rpc(fn, a); return f.gravou(); } if (f?.quando === \"antes\") return");
    t("testes/rede.ts\", V29]", "testes/rede.ts\", extra.INDICE_VELHO ? " + JSON.stringify(e.A) + " : V29]"); fs.writeFileSync(e.SAIDA, s + fs.readFileSync(e.RAIZ_T + "/correcao-operacao/testes/correcao.test.mjs", "utf8"));'; }
banco() { # nome, raiz da árvore: identificacao-operacao + correção (e a validade da v30, quando a origem é a v30)
  $PSQL -q -c "create database $1 template op_antes" && ap "$1" "$2/correcao-operacao/sql/correcao.sql"; }
$PSQL -q -c "create database op_antes template ritmo"; ap op_antes "$RZ/identificacao-operacao/sql/operacao.sql" || exit 1
[ "$ORIGEM" != v30 ] || ap op_antes "$RZ/validade-pos-janela/sql/validade.sql" || exit 1
N="node --test --experimental-strip-types --no-warnings --test-reporter=spec"
