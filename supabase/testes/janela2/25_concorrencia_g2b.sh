#!/bin/bash
# Concorrência do G-2b: 20 sessões SIMULTÂNEAS, cada uma numa transação própria.
#  CC1 ataque: as 20 tentam devolver o saldo de UM acionamento já aceito (regravar concluido_em = now() e estornar) → nenhuma passa.
#  CC2 legítimo: cada uma conclui o PRÓPRIO acionamento pendente ('falhou' 500) e estorna na mesma transação → as 20 passam.
#  CC3 contraprova: o ataque CC1 no banco SEM o delta G-2b (só a janela2 0011b75) → pelo menos 1 passa (o achado do D3).
# A coluna estorno (v5.12+) e a regra _recusa_comprovada da v5.12 são criadas só nestes bancos descartáveis.
# Uso: PSQL="psql -X -h <socket> -p <porta> -U postgres" BASE=<com janela2+G-2b> BASE_SEM=<só janela2> ./25_concorrencia_g2b.sh
set -euo pipefail
: "${PSQL:?}" "${BASE:?}" "${BASE_SEM:?}"
prepara() {   # $1 banco → 20 acionamentos pendentes + 1 aceito (alvo do ataque), janela com 21
  $PSQL -q -c "drop database if exists $1" -c "create database $1 template $2" 2>/dev/null
  $PSQL -d "$1" -q -v ON_ERROR_STOP=1 <<'SQL' >/dev/null
update pts_hml.canais set tipo='claude_code_api', ativo=false, limite_dia=24 where agente='dev1-claude';
update pts_hml.config set valor = jsonb_set(jsonb_set(valor, '{dev1-claude,teto_24h}', '24'), '{dev1-claude,max_janela}', '12') where chave = 'central_politica';
alter table pts_hml.acionamentos_central add column if not exists estorno text;
create or replace function pts_hml._recusa_comprovada(st integer) returns boolean language sql immutable as
  $f$ select coalesce((st between 400 and 499 and st <> 408) or st in (503, 529), false) $f$;
select public.pts_central_janela('abrir', jsonb_build_object('versao','JANELA/2','ord',jsonb_build_object('ordem_id','ORD-20261218-CONCG2B1'),
  'assinatura','{}'::jsonb,'humano','renato.couto','agentes','{"dev1-claude":12}'::jsonb,'teto24','{"dev1-claude":24}'::jsonb,'fim',now()+interval '2 hours'));
with novas as (insert into pts_hml.ordens (ordem_id, codigo, para, tarefa, tipo, texto, origem, humano, selo, ord, assinatura, emissor_ord, classe, expira_em)
  select 'ORD-20261218-G' || lpad(g::text, 7, '0'), 'G-' || g, 'dev1-claude', 'TSK-20261213-DEV102', 'executar', 't', 'painel', 'renato.couto', '-', '{}', '{}', 'renato.couto', 'hml_baixo_risco', now()+interval '3 hours'
  from generate_series(1, 11) g returning id)
insert into pts_hml.acionamentos_central (ordem, agente) select id, 'dev1-claude' from novas;
update pts_hml.acionamentos_central set resultado = 'aceito', status_http = 200, concluido_em = now() where id = (select min(id) from pts_hml.acionamentos_central where agente = 'dev1-claude');
SQL
}
usados() { $PSQL -d "$1" -At -c "select (pts_hml._central_saldo('dev1-claude')->>'usados_janela')"; }
ataque() {   # $1 banco → quantas das 20 sessões conseguiram estornar o acionamento aceito
  local alvo; alvo=$($PSQL -d "$1" -At -c "select min(id) from pts_hml.acionamentos_central where agente = 'dev1-claude'")
  for i in $(seq 1 20); do
    $PSQL -d "$1" -q -v ON_ERROR_STOP=1 -c "begin; update pts_hml.acionamentos_central set concluido_em = now() where id = $alvo; update pts_hml.acionamentos_central set estorno = 'ataque $i' where id = $alvo; commit;" >/dev/null 2>&1 &
  done; wait
  $PSQL -d "$1" -At -c "select count(*) from pts_hml.acionamentos_central where id = $alvo and estorno is not null"
}
legitimo() {   # $1 banco → quantos dos 10 pendentes foram concluídos e estornados (cada sessão no SEU acionamento, 2 por acionamento)
  local ids; ids=$($PSQL -d "$1" -At -c "select id from pts_hml.acionamentos_central where agente = 'dev1-claude' and resultado = 'pendente' order by id")
  for a in $ids; do for k in 1 2; do
    $PSQL -d "$1" -q -c "begin; update pts_hml.acionamentos_central set status_http = 500, concluido_em = now(), resultado = 'falhou' where id = $a and resultado = 'pendente'; update pts_hml.acionamentos_central set estorno = 'recusa (sessão $k)' where id = $a and estorno is null and resultado = 'falhou' and concluido_em = now(); commit;" >/dev/null 2>&1 &
  done; done; wait
  $PSQL -d "$1" -At -c "select count(*) filter (where estorno is not null) || '/' || count(*) from pts_hml.acionamentos_central where agente = 'dev1-claude' and resultado = 'falhou'"
}
prepara cg2b "$BASE"; u0=$(usados cg2b); n=$(ataque cg2b); u1=$(usados cg2b)
[ "$n" = 0 ] && [ "$u0" = "$u1" ] && echo "G2B-CC1 ataque com 20 sessões simultâneas: 0 estornos; usados_janela $u0 → $u1" || { echo "G2B-CC1 FALHA: $n estorno(s), $u0 → $u1"; exit 1; }
u0=$(usados cg2b); l=$(legitimo cg2b); u1=$(usados cg2b)
[ "$l" = "10/10" ] && [ $((u0 - u1)) = 10 ] && echo "G2B-CC2 legítimo em rajada (20 sessões, 2 por acionamento): 10/10 estornados uma vez cada; usados_janela $u0 → $u1" || { echo "G2B-CC2 FALHA: $l, $u0 → $u1"; exit 1; }
prepara csem "$BASE_SEM"; u0=$(usados csem); n=$(ataque csem); u1=$(usados csem)
[ "$n" -ge 1 ] && [ $((u0 - u1)) = 1 ] && echo "G2B-CC3 contraprova SEM o delta: o ataque estorna ($n) e devolve 1 de saldo ($u0 → $u1) — achado reproduzido" || { echo "G2B-CC3 FALHA: contraprova não reproduziu ($n, $u0 → $u1)"; exit 1; }
echo "CONCORRENCIA G-2b OK"
