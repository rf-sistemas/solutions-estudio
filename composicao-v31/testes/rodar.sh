#!/bin/bash
# bash composicao-v31/testes/rodar.sh   Node 22, PostgreSQL 16 (PGBIN=pasta de outro), deno; rede só para o git e os módulos fixados. Banco descartável, chaves geradas na hora; nada real.
# Banco: P-1 → ritmo → conjunto (2b9e43f) → leitura da v15 → operacao.sql → validade.sql → correcao.sql. É aqui que a bancada antiga do VP-04 (sem P-1) fica corrigida: os casos VP são os da v30.1, sem mudança.
# PARTES="cx co vp sql" escolhe (co = CO-17 a CO-21 do D8, só lidos, na Edge e no banco da soma); CASOS=filtro; V31=pasta da Edge, SV=validade.sql, SC=correcao.sql (contraprovas); INDICE=arquivo (entrada fixada).
set -uo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); RZ=$(cd "$AQUI/../.." && pwd); export PORTA=${PORTA:-57600}; V31=${V31:-$RZ/protocolo/joana-integral/v18/mcp-estudio-v31}; PARTES=${PARTES:-cx co vp sql}
SV=${SV:-$RZ/validade-pos-janela/sql/validade.sql}; SC=${SC:-$RZ/correcao-operacao/sql/correcao.sql}; OP=$RZ/identificacao-operacao/sql/operacao.sql
CJT=2b9e43f0e6f1cfb4379ba0b6dbebc5551b2c1dd8; git -C "$RZ" cat-file -e $CJT 2>/dev/null || git -C "$RZ" fetch -q origin $CJT
Z=$(mktemp -d); chmod 755 "$Z"; git -C "$RZ" archive $CJT conjunto-p1-ritmo | tar -x -C "$Z"; sed -i "s|^RAIZ_CJ=[^;]*;|RAIZ_CJ=$RZ;|; s|\$RAIZ_CJ/conjunto-p1-ritmo/sql|$Z/conjunto-p1-ritmo/sql|" "$Z/conjunto-p1-ritmo/testes/base.sh"
source "$Z/conjunto-p1-ritmo/testes/base.sh" > /dev/null; set +e; trap 'parar_pg; rm -rf "$T" "$X" "$Y" "$Z"' EXIT
echo 'export { arquivos, passkey, deleg };' >> "$X/apoio.mjs"; bd() { $PSQL -q -c "create database $1 template $2"; }
bd op0 antes; ap op0 "$FONTE/supabase/pts_hml_v15_leitura_mcp.sql" && ap op0 "$CJ/conjunto.sql" && ap op0 "$OP" || exit 1
bd op op0; ap op "$SV" && ap op "$SC" || { echo "✖ SQL da composição não instala"; exit 1; }
RAIZ_T=$RZ SAIDA=$T/t.test.mjs node -e '
  const fs = require("fs"), R = process.env.RAIZ_T + "/", le = (f) => fs.readFileSync(R + f, "utf8"); let s = le("integracao-operacao/testes/ordem.test.mjs"); const t = (a, b) => { if (s.split(a).length !== 2) throw new Error("cabeçalho mudou: " + a); s = s.replace(a, () => b); };
  s = s.slice(0, s.indexOf("\ntest(\"OI-01") + 1); t("new URL(\"../..\", import.meta.url).pathname", JSON.stringify(R)); t("{ f = falha; falha = null; }", "{ f = falha; falha = f.proxima ?? null; }");
  t("if (f?.quando === \"antes\") return", "if (f?.quando === \"tarde\") { j({ message: \"tempo esgotado\" }, 500); await f.libera; await rpc(fn, a); return f.gravou(); } if (f?.quando === \"antes\") return");   // gravação tardia, como na bancada do D8
  t("testes/rede.ts\", V29]", "testes/rede.ts\", extra.INDICE_VELHO ? R + \"protocolo/joana-integral/v18/mcp-estudio-v30/index.ts\" : V29]");
  t("30000 + Math.floor(Math.random() * 25000)", "12000 + Math.floor(Math.random() * 20000)");   // portas abaixo da faixa de saída do sistema
  const co = le("correcao-operacao/testes/correcao.test.mjs"), p = ["// ---- achado 1", "// ---- parecer do D3", "// ---- compatibilidade"].map((m) => { const i = co.indexOf("\n" + m); if (i < 0) throw new Error("teste do D8 mudou: " + m); return i; });
  fs.writeFileSync(process.env.SAIDA.replace("t.test", "co.test"), s + co.slice(0, p[0]) + co.slice(p[1], p[2]));
  fs.writeFileSync(process.env.SAIDA, s + le("validade-pos-janela/testes/validade.test.mjs") + "\n" + le("composicao-v31/testes/composicao.test.mjs"));' || exit 1
N="node --test --experimental-strip-types --no-warnings --test-reporter=spec"; ok=0; declare -A P
um() { FASE=depois V30=$V31 INDICE=${INDICE:-$V31/index.ts} $N --test-name-pattern="$2" "$T/${3:-t}.test.mjs" > "$T/s_$1" 2>&1; }
for p in $PARTES; do case $p in cx) um cx "${CASOS:-^(CX|OI)-}" & P[cx]=$!;; co) um co "${CASOS:-^CO-}" co & P[co]=$!;; vp) um vp '^VP-(04|07|08|09|10)' & P[vp]=$!;; esac; done
for p in cx co vp; do [ -n "${P[$p]:-}" ] || continue; wait ${P[$p]} || ok=1; case $p in cx) echo "== interação v30.1 + D8";; co) echo "== RV-1 a RV-3 (CO do D8, sem mudança) na v31";; vp) echo "== VJ-1, VJ-2 e VJ-4 (VP da v30.1, sem mudança) na v31";; esac
  sed '/failing tests/,$d' "$T/s_$p" | grep -E '^(✔|✖) |^(VP|CX)-' | sed -E 's/ \([0-9.]+ms\)//'; grep -qE '^✔ ' "$T/s_$p" || { ok=1; tail -20 "$T/s_$p"; }; sed -n '/failing tests/,$p' "$T/s_$p" | grep -vE '^ +at ' | cut -c1-500 | head -${LINHAS:-40}; done
if [[ " $PARTES " = *" sql "* ]]; then echo "== instalar e voltar"; foto() { $PSQL -d $1 -At -f "$AQUI/foto.sql"; }
  diz() { [ "$2" = "$3" ] && echo "✔ $1" || { echo "✖ $1 ($2 / $3)"; ok=1; }; }
  $PSQL -d op -At -f "$RZ/correcao-operacao/sql/conferir.sql" | cut -d'|' -f1,3 | tr '\n' ' '; echo "← conferir.sql do D8 no banco composto"; diz "conferir.sql: 6 de 6 em t" "$($PSQL -d op -At -f "$RZ/correcao-operacao/sql/conferir.sql" | grep -c '|t$')" 6
  bd inv op0; ap inv "$SC" && ap inv "$SV"; diz "validade.sql e correcao.sql em qualquer ordem deixam o mesmo banco" "$(foto op)" "$(foto inv)"
  bd semp1 op0; $PSQL -d semp1 -q -c "drop trigger guarda_conclusao_p1 on pts_hml.ordem_atividade; drop function pts_hml.d1_conclusao_guarda()"; ap semp1 "$SC"; a=$(foto semp1); $PSQL -d semp1 -q -v ON_ERROR_STOP=1 -f "$SV" > "$T/r" 2>&1; diz "sem a P-1, com a correção do D8 já no banco, validade.sql para" "$(grep -c 'PARAR: falta a P-1' "$T/r")" 1; diz "… e não muda nada" "$a" "$(foto semp1)"
  f0=$(foto op0); f1=$(foto op); ap op "$RZ/correcao-operacao/sql/volta.sql"; bd so_v op0; ap so_v "$SV"; diz "volta 1 (volta.sql do D8): igual à v30.1" "$(foto op)" "$(foto so_v)"; ap op "$RZ/validade-pos-janela/sql/validade_volta.sql"; diz "volta 2 (validade_volta.sql): igual ao de antes, com a P-1" "$(foto op)" "$f0"; [ "$f0" != "$f1" ] || ok=1
fi
[ $ok = 0 ] && echo "composição: ok" || echo "composição: FALHOU"; exit $ok
