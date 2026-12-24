#!/bin/bash
# Banco PG16 DESCARTÁVEL (só socket local). Nada é copiado para o ramo: as peças saem do git, por SHA.
#   916b55f = o commit que o MCP v22 importa (central.ts, ordens-core, travas do D4, JANELA/2, cadeia v5.10)
#   25bf7d2 = SQL do canal direto do D3 (d3-direto-*.sql), com SHA256SUMS conferido
# Deixa: jbase (sem o delta; é onde o A-1 é reproduzido), molde (com o delta instalado, desligado), $PSQL e $FONTE.
set -euo pipefail
RAIZ=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd); DELTA=${DELTA:-$RAIZ/despertar-d3/sql}
T=$(mktemp -d); chmod 755 "$T"; FONTE=$T/fonte; mkdir "$FONTE" "$T/pg"
A=916b55facd3a19de0a9e8828d993780d8db20876; B=25bf7d279fcc186bac93c32fac0524b50485c8ef
for s in $A $B; do git -C "$RAIZ" cat-file -e $s 2>/dev/null || git -C "$RAIZ" fetch -q origin $s; done
git -C "$RAIZ" archive $A supabase custodia autonomia-d4 | tar -x -C "$FONTE"
git -C "$RAIZ" archive $B coordenacao-d4/testes/apoio/d3-direto | tar -x -C "$FONTE"
D=$FONTE/coordenacao-d4/testes/apoio/d3-direto; (cd "$D" && sha256sum -c --quiet SHA256SUMS)
export TMPPG=$T/pg PORTA=${PORTA:-55871}
source "$FONTE/autonomia-d4/testes/base.sh"
trap 'parar_pg; rm -rf "$T"' EXIT
ap() { $PSQL -d "$1" -q -v ON_ERROR_STOP=1 -f "$2" >/dev/null 2>"$T/erro" || { grep -v NOTICE "$T/erro" | head -5; return 1; }; }
ap jbase "$FONTE/autonomia-d4/sql/d4_fila_classificada.sql"; ap jbase "$FONTE/autonomia-d4/sql/d4_central_seguro.sql"
sed 's/__PROJETO__/laboratoriodescartav/g' "$D/d3-direto-tabelas.sql" > "$T/dt.sql"; ap jbase "$T/dt.sql"; ap jbase "$D/d3-direto-edge.sql"
$PSQL -d jbase -q -v ON_ERROR_STOP=1 >/dev/null <<'S'
-- estado do HML lido pela Joana e pelo D7 em 20/12 (canal API inativo, política bloqueada, canal direto ligado); a leitura atual é pré-requisito
update pts_hml.emissores set ativo = true, expira_em = now() + interval '7 days' where id = 'd3-hml';
update pts_hml.canais set tipo = 'claude_code_api', ativo = false, limite_dia = 6, intervalo_min = 30 where agente = 'desenvolvedor-3';
update pts_hml.config set valor = valor || '{"ativo": true}' where chave = 'd3_direto';
set session_replication_role = replica;
insert into pts_hml.tarefas (id, projeto, ambiente, emissor, corpo_sha256, envelope, estado, seq, executor, revisor, camada, processamento, peso)
 values ('TSK-20261224-FORAES', 'teste', 'homologacao', 'solutions-estudio', repeat('0',64), '{}', 'criada', 0, 'dev1-claude', 'desenvolvedor-3', 'x', 'x', 1),
        ('TSK-20261224-OUTROP', 'sol', 'homologacao', 'solutions-estudio', repeat('0',64), '{}', 'criada', 0, 'dev1-claude', 'desenvolvedor-3', 'x', 'x', 1);
S
$PSQL -q -c "create database molde template jbase"; ap molde "$DELTA/d3_sessao_unica.sql"; ap molde "$DELTA/d3_despertar.sql"
export FONTE T RAIZ DELTA
