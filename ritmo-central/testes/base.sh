#!/bin/bash
# Banco PG16 DESCARTÁVEL. A bancada é a do despertar do D3 (76db4fc), lida do git por SHA: central.ts, guardas e canal direto reais.
#   c00ed23 = mcp-estudio-v21 (janela-leitura.ts) e o S20 (d4_central_seguro, d4_projeto_repositorio, d4_ordem_unica), aplicado no HML em 24/12 (nota seq 9)
# Deixa: molde (como o HML relatado: piloto, teto 24, S20), ritmo (molde + ritmo.sql, desligado), sem_s20 (molde com a pts_central_d4 anterior).
REPO=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd); RITMO=${RITMO:-$REPO/ritmo-central/sql}; X=$(mktemp -d); chmod 755 "$X"
for s in 76db4fcc0161d18a8176080c212acba7ac329281 c00ed2330f84821b6782c3680b9eeb14dba02c74; do git -C "$REPO" cat-file -e $s 2>/dev/null || git -C "$REPO" fetch -q origin $s; done
git -C "$REPO" archive 76db4fcc0161d18a8176080c212acba7ac329281 despertar-d3 | tar -x -C "$X"
mkdir "$X/novo"; git -C "$REPO" archive c00ed2330f84821b6782c3680b9eeb14dba02c74 autonomia-d4/sql supabase/functions/mcp-estudio-v21 | tar -x -C "$X/novo"
sed -i "s|^RAIZ=.*|RAIZ=$REPO; DELTA=$X/despertar-d3/sql|" "$X/despertar-d3/testes/base.sh"
source "$X/despertar-d3/testes/base.sh"
trap 'parar_pg; rm -rf "$T" "$X"' EXIT
$PSQL -q -c "create database piloto template molde"   # o molde original, para a regressão do despertar
$PSQL -d molde -q -c "update pts_hml.config set valor = jsonb_set(jsonb_set(valor, '{desenvolvedor-3,teto_24h}', '24'), '{dev1-claude,teto_24h}', '24') where chave = 'central_politica'"
$PSQL -q -c "create database sem_s20 template molde"
for f in d4_central_seguro d4_projeto_repositorio d4_ordem_unica; do ap molde "$X/novo/autonomia-d4/sql/$f.sql"; done
$PSQL -q -c "create database ritmo template molde"; ap ritmo "$RITMO/ritmo.sql"
# apoio = o começo do teste do despertar (chaves, banco, emissão do MCP, ciclo, rotina do D3), sem os testes dele
sed '/^test("DD-01/,$d' "$X/despertar-d3/testes/despertar.test.mjs" | sed 's/a === D3 ? 6 : 12/24/' > "$X/apoio.mjs"
grep -q 'map((a) => \[a, 24\])' "$X/apoio.mjs"
echo 'export { novo, abrir, emitir, ciclo, passar, rotinaD3, prep, est, fases, nac, C, K, D3, TSK, centralComTravas, iso, joPem }; export const saidas = () => disparos.length; export const responder = (f) => { resposta = f; };' >> "$X/apoio.mjs"
export X RITMO REPO
