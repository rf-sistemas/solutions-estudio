# D4 · 3ª missão — a v16 candidata: aplica o patch sobre o commit 51e61a1 do D1 numa cópia TEMPORÁRIA (nada do D1 é alterado no ramo),
# confere a sintaxe e roda a suíte de compatibilidade contra o banco descartável com a leitura v15 do D1 + as travas do D4.
# Chamado por rodar.sh (usa $PSQL, $R, $T).
D1C=51e61a173b7c265ca4ec6ccc5bc7f3f6767390b6
git -C "$R" cat-file -e "$D1C^{commit}" 2>/dev/null || git -C "$R" fetch -q --depth=1 origin "$D1C" 2>/dev/null || true
if ! git -C "$R" cat-file -e "$D1C^{commit}" 2>/dev/null; then echo "P16-0 PULADO: commit $D1C do D1 indisponível (sem rede)"; else
  V16=$(mktemp -d); git -C "$R" archive "$D1C" supabase custodia | tar -x -C "$V16"
  (cd "$V16" && git init -q && git apply --check "$R/autonomia-d4/v16/mcp-estudio-v16.patch" && git apply "$R/autonomia-d4/v16/mcp-estudio-v16.patch") \
    && echo "P16-1 patch da v16 aplica limpo sobre o 51e61a1 do D1 (só index.ts; os demais arquivos do D1 intactos)" || { echo "P16-1 FALHA"; exit 1; }
  mkdir -p "$V16/autonomia-d4"; cp -r "$R/autonomia-d4/fila" "$R/autonomia-d4/coordenacao" "$R/autonomia-d4/mcp" "$V16/autonomia-d4/"
  node --check "$V16/supabase/functions/mcp-estudio-v21/index.ts" && echo "P16-2 index.ts da v16 é TypeScript válido (sintaxe)" || { echo "P16-2 FALHA"; exit 1; }
  for imp in $(grep -oE 'from "\.[^"]+"' "$V16/supabase/functions/mcp-estudio-v21/index.ts" | sed -E 's/from "(.*)"/\1/'); do
    [ -f "$V16/supabase/functions/mcp-estudio-v21/$imp" ] || { echo "P16-3 FALHA: import inexistente $imp"; exit 1; }; done; echo "P16-3 todos os imports locais da v16 existem"
  for f in roteamento.ts janela-leitura.ts protecao-dados.ts protecao-atividade.ts; do
    cmp -s <(git -C "$R" show "$D1C:supabase/functions/mcp-estudio-v21/$f") "$V16/supabase/functions/mcp-estudio-v21/$f" || { echo "P16-4 FALHA: $f mudou"; exit 1; }; done
  echo "P16-4 correções do D1 preservadas byte a byte (roteamento, janela-leitura, protecao-dados, protecao-atividade)"
  $PSQL -q -c "create database v16 template hml"
  git -C "$R" show "$D1C:supabase/pts_hml_v15_leitura_mcp.sql" | $PSQL -d v16 -q -v ON_ERROR_STOP=1 -f - >/dev/null
  D4_PSQL="$PSQL" D4_V16="$V16" node --test --test-reporter=spec "$T/v16.test.mjs" 2>&1 | grep -vE '^\s*$' | sed -E 's/ \([0-9.]+ms\)$//'
fi
