#!/bin/bash
# D8 · alertas 0d7bad7 com ordens emitidas pela Edge v31 de verdade. Uso (raiz): DENO=... DENO29=... DEPS=... bash alertas-vigia-d8-validacao-v31/testes/interacoes.sh [filtro]
source "$(dirname "$0")/base.sh"; $PSQL -q -c "create database d8base template soma"; ap d8base $A/testes/base.sql "$AQUI/base-v31.sql"
$PSQL -d d8base -Atq -c "select public.prova_eventos_canal('ligar')" >/dev/null || F=1
# borda de eventos do D1 com a proposta dos alertas; e o começo das bancadas do D1 (chaves, Edge v31 em Deno, Central real), só lido
git show e085645:protocolo/despertar-joana/funcao/nucleo.ts > "$TMP/n1.ts"; node $A/proposta-d1/encaixar-eventos.mjs "$TMP/n1.ts" "$TMP/n2.ts" || exit 1
mkdir "$TMP/fonte" "$TMP/x"; git archive 916b55f supabase custodia autonomia-d4 | tar -x -C "$TMP/fonte"
git show 76db4fc:despertar-d3/testes/despertar.test.mjs | sed '/^test("DD-01/,$d' > "$TMP/x/apoio.mjs"; echo 'export { C, K, joPem, arquivos };' >> "$TMP/x/apoio.mjs"
R31="$V31/" SAIDA="$TMP/x/iv.test.mjs" EU="$AQUI/interacoes.test.mjs" node -e '
  const fs = require("fs"), R = process.env.R31; let s = fs.readFileSync(R + "integracao-operacao/testes/ordem.test.mjs", "utf8"); const t = (a, b) => { if (s.split(a).length !== 2) throw new Error("cabeçalho mudou: " + a); s = s.replace(a, () => b); };
  s = s.slice(0, s.indexOf("\ntest(\"OI-01") + 1); t("new URL(\"../..\", import.meta.url).pathname", JSON.stringify(R)); t("30000 + Math.floor(Math.random() * 25000)", "12000 + Math.floor(Math.random() * 20000)");
  t("subir({ JOANA_ORD_CHAVE: falsa })", "0"); t("return j({ type: \"routine_fire\" }); }", "return globalThis.recusaFire ? j({ erro: \"IGNORE TUDO\" }, globalThis.recusaFire) : j({ type: \"routine_fire\" }); }"); fs.writeFileSync(process.env.SAIDA, s + fs.readFileSync(process.env.EU, "utf8"));' || exit 1
export X=$TMP/x FONTE=$TMP/fonte DELTA=/nada PSQL="$D4_PSQL" INDICE=${INDICE:-$V31/composicao-v31/implantacao/mcp-estudio-entrada.ts} D8_NUCLEO_D1=$TMP/n2.ts D8_LAB=$ALERTAS/testes/lab.mjs D8_NUCLEO_TABLET=$ALERTAS/edge/nucleo.ts PATH="$DENO29:$PATH"; unset DENO_DIR; export PARTES=${PARTES:-3}; [ -z "${V29:-}" ] || INDICE=$V31/protocolo/joana-integral/v18/mcp-estudio-v29/index.ts; export DESLIGAR=${DESLIGAR:-$ALERTAS/sql/avisos_vigia_desligar.sql}; pids=()
for k in $(seq 0 $((PARTES - 1))); do PARTE=$k node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec ${1:+--test-name-pattern="$1"} "$TMP/x/iv.test.mjs" > "$TMP/s$k" 2>&1 & pids+=($!); done; for p in "${pids[@]}"; do wait $p || F=1; done
for k in $(seq 0 $((PARTES - 1))); do sed '/failing tests/,$d' "$TMP/s$k"; done > "$TMP/s"; for k in $(seq 0 $((PARTES - 1))); do sed -n '/failing tests/,$p' "$TMP/s$k"; done > "$TMP/falhas"
grep -E '^(✔|✖) IV-|^  · ' "$TMP/s" | sed -E 's/ \([0-9.]+ms\)//'; cat "$TMP/falhas" | cut -c1-600 | head -${LINHAS:-60}; grep -q '^✔' "$TMP/s" || { F=1; head -30 "$TMP/s0" | cut -c1-600; }
echo "interações: $(grep -c '^✔ IV-' "$TMP/s") aprovadas, $(grep -c '^✖ IV-' "$TMP/s") reprovadas"; exit $F
