#!/bin/bash
# D4 · coordenação pela Joana — PG16 DESCARTÁVEL (só socket local). Nunca aponta para o banco real.
# As peças dos outros são extraídas do git nos commits fixados, sem copiar para o ramo. Bancos: coantes (tudo o que já existe) e cobase (+ coordenação).
set -euo pipefail
export PORTA=${PORTA:-55741}
RAIZ=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd); cd "$RAIZ"
MAIN=3a314c8; git cat-file -e $MAIN^{commit} 2>/dev/null || git fetch -q origin main
export D4_PECAS=$(mktemp -d); chmod 755 "$D4_PECAS"
git archive $MAIN joana-estudio-d4 protocolo/joana-integral | tar -x -C "$D4_PECAS"     # canal v5.5 + C-3c e Joana integral v1.7, como no main
cp coordenacao-d4/rota/coordenacao.ts "$D4_PECAS/joana-estudio-d4/rota/"
(cd "$D4_PECAS" && patch -s -p1 < "$RAIZ/coordenacao-d4/rota/estudio-joana.patch" && patch -s -p1 < "$RAIZ/coordenacao-d4/proposta-d1/nucleo-v17-propor-ordens.patch")
C="$D4_PECAS/joana-estudio-d4"; J="$D4_PECAS/protocolo/joana-integral"
source autonomia-d4/testes/base.sh; source acionamento-d4/preparar.sh
ap() { local d=$1; shift; for f in "$@"; do $PSQL -d $d -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>"$TMP/err" || { echo "FALHA ao aplicar $f em $d"; grep -v NOTICE "$TMP/err" | head -5; exit 1; }; done; }
$PSQL -q -c "create database coantes"; AP=supabase/testes/janela2/apoio
ap coantes $AP/00_stubs_supabase.sql "$C/testes/apoio/01_stubs_storage.sql"
for f in $(grep -vE '^\s*(#|$)' supabase/ORDEM.txt); do sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "supabase/$f" > "$TMP/x.sql"; chmod a+r "$TMP/x.sql"; ap coantes "$TMP/x.sql"; done
ap coantes supabase/pts_hml_joana_v2.sql
$PSQL -d coantes -q -f $AP/prova_eventos_p0.sql >/dev/null 2>&1 || true; $PSQL -d coantes -q -f $AP/05_fixtures.sql >/dev/null 2>&1 || true
$PSQL -d coantes -q -v ON_ERROR_STOP=1 -f supabase/pts_hml_janela2_g1eb1t.sql >/dev/null 2>&1
S=autonomia-d4/sql
ap coantes "$C/testes/apoio/10_ficticios.sql" autonomia-d4/testes/apoio/20_estado_hml_20261220.sql $S/d4_fila_classificada.sql $S/d4_central_seguro.sql $S/d4_projeto_repositorio.sql $S/d4_ordem_unica.sql
# o canal direto Ed25519 REAL do D1 (solutions-tests a8c8798, cópia fiel conferida por SHA-256): é por ele que o parecer do D3 vale
(cd coordenacao-d4/testes/apoio/d3-direto && sha256sum -c --quiet SHA256SUMS)
$PSQL -d coantes -q -c "delete from pts_hml.config where chave = 'd3_direto'"
for f in d3-direto-tabelas d3-direto-edge; do sed 's/__PROJETO__/hmlprojetodescartav1/' coordenacao-d4/testes/apoio/d3-direto/$f.sql > "$TMP/x.sql"; ap coantes "$TMP/x.sql"; done
$PSQL -d coantes -q -c "update pts_hml.config set valor = valor || '{\"ativo\": true}' where chave = 'd3_direto'"
$PSQL -d coantes -q -c "create table if not exists public.operadores (email text primary key, nome text, ativo boolean not null default true)" 2>/dev/null
ap coantes acionamento-d4/sql/d4_acionamento.sql "$C/sql/d4_joana_estudio.sql" decisao-segura-d4/sql/d4_decisao_segura.sql
node "$C/testes/apoio/acessos-ficticios.mjs" | $PSQL -d coantes -q -v ON_ERROR_STOP=1 -f - >/dev/null
# a trava da Joana integral: a tabela REAL do D1 (só ela; o resto da v1.7 é simulado no teste)
{ echo "create schema if not exists joana_memoria;"; grep -m1 '^create table joana_memoria.chamadas' "$J/sql/joana_integral_v1.sql"; sed -n '/^alter table joana_memoria.chamadas/,/;/p' "$J/v11/joana_integral_v1_1_tst.sql"; } > "$TMP/ch.sql"; chmod a+r "$TMP/ch.sql"; ap coantes "$TMP/ch.sql"
$PSQL -q -c "create database cobase template coantes"
ap cobase coordenacao-d4/proposta-d1/pts_hml_joana_d4_d8.sql "${CO_CANAL:-coordenacao-d4/sql/d4_canal_varias_tarefas.sql}" "${CO_CANAL2:-coordenacao-d4/sql/d4_canal_parecer_e_situacao.sql}" "${CO_SQL:-coordenacao-d4/sql/d4_coordenacao.sql}" ${CO_EXTRA:-}   # CO_EXTRA: SQL a mais, só quando pedido
# cobase: só a coordenação. codef: + a passkey conferida no banco (L-1, com a chave de TESTE) e a janela conferida no banco (L-2), do D1. É onde
# os testes rodam. cobase_d1: + a custódia oficial do D1 e o registro de estados do D4 = a versão integrada inteira.
# Os arquivos do D1 não mudam: a correção proposta a ele (campo ausente na passkey) entra só na cópia temporária. CORRECAO_D1=nao usa como ele entregou.
mkdir -p "$D4_PECAS/custodia"; cp -r custodia/conferir.mjs custodia/ordens-core.mjs custodia/sql "$D4_PECAS/custodia/"
[ "${CORRECAO_D1:-sim}" = nao ] || (cd "$D4_PECAS" && patch -s -p1 < "$RAIZ/coordenacao-d4/proposta-d1/passkey-campo-ausente.patch")
node --input-type=module -e "import { CHAVE_TESTE } from '$C/testes/apoio/assinar.mjs'; console.log(JSON.stringify(CHAVE_TESTE))" > "$D4_PECAS/chave-teste.json"
CD="$D4_PECAS/custodia/sql"; node "$CD/gerar-chave-banco.mjs" "$D4_PECAS/chave-teste.json" > "$CD/chave-teste.sql"; chmod -R a+rX "$D4_PECAS"
$PSQL -q -c "create database codef template cobase"; ap codef "$CD/chave-teste.sql" "$CD/d1_passkey_banco.sql" "$CD/d1_janela_passkey.sql"
$PSQL -q -c "create database cobase_d1 template codef"
if [ "$($PSQL -d cobase -At -c "select to_regprocedure('pts_hml.d1_fato_estado(text,text)') is null")" = t ]; then ap cobase_d1 "$CD/d1_custodia_estados.sql"; fi   # CO_SQL pode já trazê-la
ap cobase_d1 coordenacao-d4/sql/d4_c8_registro.sql
$PSQL -q -c "create database coantes_ref template coantes"   # referência da volta
export D4_PSQL="$PSQL"
echo "== coantes: o que já existe; cobase: + coordenação"
