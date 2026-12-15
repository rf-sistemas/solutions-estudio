#!/bin/bash
# Duas sessões do banco acionam, AO MESMO TEMPO, duas ordens do mesmo agente: só uma pode levar a trava (T1).
# Uso: PSQL="psql -h … -p … -U postgres -d <banco com od015 + v5.11 + fixtures>" ./30_concorrencia.sh
set -euo pipefail
: "${PSQL:?defina PSQL}"
q() { $PSQL -X -At -v ON_ERROR_STOP=1 -c "$1"; }
q "select public.pts_central_janela('abrir', jsonb_build_object('ord', jsonb_build_object('ordem_id','ORD-20261215-JCONC001'), 'assinatura', '{}'::jsonb, 'humano','renato.couto','agentes', jsonb_build_object('dev1-claude', 6), 'fim', now() + interval '2 hours'))" >/dev/null
for c in ORD-20261215-CONCAAAA ORD-20261215-CONCBBBB; do
  q "select public.pts_central('emitir', jsonb_build_object('conferida','true','origem','joana_mcp','humano','joana','assinatura', jsonb_build_object('sig','$c'),
     'ord', jsonb_build_object('versao','ORD/1','ordem_id','$c','para','dev1-claude','tarefa','TSK-20261213-DEV102','tipo','executar','texto','conc','emissor','joana','classe','hml_baixo_risco',
     'expira_em', to_char((now() + interval '5 hours') at time zone 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"'))))" >/dev/null
done
# cada sessão segura a transação 2 s depois de acionar; a outra fica bloqueada no "for update" do canal e depois vê a trava
s() { $PSQL -X -q -At -v ON_ERROR_STOP=1 <<SQL
begin;
select public.pts_central('acionar_checar', jsonb_build_object('id', (select id from pts_hml.ordens where ordem_id = '$1')))->>'acionar';
select pg_sleep(2);
commit;
SQL
}
s ORD-20261215-CONCAAAA > /tmp/conc_a.$$ & s ORD-20261215-CONCBBBB > /tmp/conc_b.$$ & wait
a=$(head -1 /tmp/conc_a.$$); b=$(head -1 /tmp/conc_b.$$); rm -f /tmp/conc_a.$$ /tmp/conc_b.$$
n=$(q "select count(*) from pts_hml.central_travas where agente = 'dev1-claude'")
f=$(q "select count(*) from pts_hml.acionamentos_central a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id like 'ORD-20261215-CONC%'")
w=$(q "select count(*) from pts_hml.ordem_atividade x join pts_hml.ordens o on o.id = x.ordem where o.ordem_id like 'ORD-20261215-CONC%' and x.fase = 'aguardando'")
echo "sessão A acionou=$a · sessão B acionou=$b · travas=$n · acionamentos=$f · esperas registradas=$w"
if [ "$a$b" = "truefalse" ] || [ "$a$b" = "falsetrue" ]; then [ "$n" = 1 ] && [ "$f" = 1 ] && [ "$w" = 1 ] && { echo "ok - T1 concorrência: só uma sessão aciona; a outra espera registrada"; exit 0; }; fi
echo "FALHOU - T1 concorrência"; exit 1
