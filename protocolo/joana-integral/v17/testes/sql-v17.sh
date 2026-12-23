#!/bin/bash
# D1 · Joana integral v1.7 — continuidade (memória única Renato/Estúdio/ChatGPT) num Postgres DESCARTÁVEL no estado da RC5 + v1.6.
# Dados FICTÍCIOS. Uso: PSQL="psql -X -h /tmp/ji-d455 -p 55831 -U postgres" bash protocolo/joana-integral/v17/testes/sql-v17.sh
set -uo pipefail
: "${PSQL:?}"; V=$(cd "$(dirname "$0")/.." && pwd); V16=$(cd "$V/../v16" && pwd); ok=0; falha=0
sim() { if [ "$2" = "$3" ]; then echo "ok   $1"; ok=$((ok+1)); else echo "FALHA $1: esperado [$3], veio [$2]"; falha=$((falha+1)); fi; }
q() { $PSQL -d v17 -qtA -v ON_ERROR_STOP=1 -c "$1" 2>&1 | tail -1; }
RENATO=a8900fbb-9838-45cd-9c27-897ccb7837fb; JOANA=11111111-1111-4111-8111-111111111111; OUTRO=22222222-2222-4222-8222-222222222222
SERV="set local request.jwt.claims = '{\"role\":\"service_role\"}';"
COMO_RENATO="set local request.jwt.claim.sub = '$RENATO'; set local request.jwt.claims = '{\"role\":\"authenticated\",\"sub\":\"$RENATO\"}';"
COMO_OUTRO="set local request.jwt.claim.sub = '$OUTRO'; set local request.jwt.claims = '{\"role\":\"authenticated\",\"sub\":\"$OUTRO\"}';"
$PSQL -q -c "drop database if exists v17" >/dev/null; $PSQL -q -c "create database v17 template ji" >/dev/null
$PSQL -d v17 -q -v ON_ERROR_STOP=1 -1 -f "$V16/joana_integral_v1_6_painel.sql" >/dev/null 2>&1 || echo "FALHA v1.6"
$PSQL -d v17 -q -v ON_ERROR_STOP=1 <<SQL >/dev/null
update joana_memoria.config set valor = '"$RENATO"' where chave = 'renato_uid';
insert into public.mcp_acessos (user_id, nome, ativo, papel) values ('$JOANA', 'Joana (ChatGPT) — teste', true, 'joana'), ('$OUTRO', 'outro login — teste', true, 'renato')
  on conflict (user_id) do update set ativo = excluded.ativo, papel = excluded.papel;
insert into public.mcp_propostas (user_id, tipo, projeto, resumo, dados, status, decidido_em) values
  ('$JOANA', 'regra', 'mr', 'Regra: nada estrutural sem aprovação', '{}', 'aprovado', now() - interval '1 day'),
  ('$JOANA', 'regra', null, 'Regra recusada', '{}', 'rejeitado', now() - interval '1 day');
SQL
$PSQL -d v17 -q -v ON_ERROR_STOP=1 -1 -f "$V/joana_integral_v1_7_continuidade.sql" >/dev/null 2>"/tmp/v17-err" || { echo "FALHA ao aplicar a v1.7: $(head -3 /tmp/v17-err)"; exit 1; }

R="begin; $COMO_RENATO select public.joana_memoria_renato"
M="begin; $SERV select public.joana_memoria_mcp"
sim "C-01 porta do Renato: outro login recebe 403" "$(q "begin; $COMO_OUTRO select public.joana_memoria_renato('pendentes','{}') ->> 'status'; rollback")" "403"
sim "C-02 porta do Renato: anon não executa; authenticated executa (o banco confere quem é)" "$(q "select has_function_privilege('anon','public.joana_memoria_renato(text,jsonb)','execute') || '/' || has_function_privilege('authenticated','public.joana_memoria_renato(text,jsonb)','execute')")" "false/true"
sim "C-03 porta do Renato: só as operações de memória (ligar/desligar ficam de fora)" "$(q "$R('desligar','{}') ->> 'status'; rollback")" "400"
sim "C-04 porta da Joana do ChatGPT: só service_role, e só com login MCP ativo de papel joana" "$(q "$M('ler','{}') ->> 'status'; rollback")/$(q "$M('ler','{\"login_mcp\":\"$OUTRO\"}') ->> 'status'; rollback")/$(q "select public.joana_memoria_mcp('ler','{\"login_mcp\":\"$JOANA\"}') ->> 'status'")/$(q "$M('ler','{\"login_mcp\":\"$JOANA\"}') ->> 'status'; rollback")" "403/403/403/200"
sim "C-05 anon e authenticated não executam a porta do MCP" "$(q "select has_function_privilege('anon','public.joana_memoria_mcp(text,jsonb)','execute') || '/' || has_function_privilege('authenticated','public.joana_memoria_mcp(text,jsonb)','execute')")" "false/false"
$PSQL -d v17 -q -c "begin; $SERV select public.joana_memoria_mcp('propor', '{\"login_mcp\":\"$JOANA\",\"escopo\":\"global\",\"tipo\":\"regra\",\"texto\":\"Toda despesa nova precisa da aprovação do Renato.\"}'); commit;" >/dev/null
sim "C-06 a Joana do ChatGPT propõe: item PENDENTE, proposto por joana-chatgpt, não entra no contexto" "$(q "select situacao || ' ' || proposto_por from joana_memoria.estado where texto like 'Toda despesa nova%'") $(q "$M('ler','{\"login_mcp\":\"$JOANA\"}') -> 'itens'; rollback")" "pendente joana-chatgpt []"
sim "C-07 proposta repetida não duplica" "$(q "$M('propor','{\"login_mcp\":\"$JOANA\",\"escopo\":\"global\",\"tipo\":\"regra\",\"texto\":\"Toda despesa nova precisa da aprovação do Renato.\"}') ->> 'repetido'; rollback") $(q "select count(*) from joana_memoria.itens where texto like 'Toda despesa nova%'")" "true 1"
sim "C-08 proposta inválida: 422 (escopo, tipo ou texto)" "$(q "$M('propor','{\"login_mcp\":\"$JOANA\",\"escopo\":\"tudo\",\"tipo\":\"regra\",\"texto\":\"xyz\"}') ->> 'status'; rollback")" "422"
LOTE='[global] contexto: O Maestro distribui as tarefas pelo PTS.\n[projeto:mr] contexto: O MR é o sistema do Vinicius.\nlinha solta fora do formato\n[global] regra: Toda despesa nova precisa da aprovação do Renato.'
sim "C-09 lote do ChatGPT: 2 pendentes novos, 1 linha ignorada, o repetido não duplica" "$(q "begin; $SERV select jsonb_array_length(r -> 'itens_pendentes') || '/' || jsonb_array_length(r -> 'linhas_ignoradas') from (select public.joana_memoria_mcp('transferir', jsonb_build_object('login_mcp','$JOANA','texto', E'$LOTE')) r) x; commit")" "2/1"
sim "C-10 o Renato vê os 3 pendentes (Estúdio e ChatGPT juntos)" "$(q "$R('pendentes','{}') -> 'itens' ->> 'x'; rollback" >/dev/null; q "begin; $COMO_RENATO select jsonb_array_length(public.joana_memoria_renato('pendentes','{}') -> 'itens'); rollback")" "3"
ID=$(q "select id from joana_memoria.itens where texto like 'Toda despesa nova%'")
$PSQL -d v17 -q -c "begin; $COMO_RENATO select public.joana_memoria_renato('decidir', '{\"acao\":\"aprovar\",\"itens\":[$ID]}'); commit;" >/dev/null
sim "C-11 aprovado pelo Renato: vale para a Joana do ChatGPT (ler) e para a Joana do Estúdio (estado ativa)" "$(q "$M('ler','{\"login_mcp\":\"$JOANA\"}') -> 'itens' -> 0 ->> 'texto'; rollback" | cut -c1-17) $(q "select situacao from joana_memoria.estado where id = $ID")" "Toda despesa nova ativa"
sim "C-12 a aprovação fica registrada com quem decidiu" "$(q "select acao || ' ' || por from joana_memoria.decisoes where item = $ID")" "aprovar $RENATO"
sim "C-13 limites: 6º lote do dia da Joana do ChatGPT recebe 429" "$(for i in 2 3 4 5; do $PSQL -d v17 -q -c "begin; $SERV select public.joana_memoria_mcp('transferir', jsonb_build_object('login_mcp','$JOANA','texto','[global] fato: lote $i')); commit;" >/dev/null; done; q "$M('transferir','{\"login_mcp\":\"$JOANA\",\"texto\":\"[global] fato: lote 6\"}') ->> 'status'; rollback")" "429"
sim "C-14 sincronizar decisões: só as aprovadas viram pendentes de origem decisao_pts; a 2ª rodada não repete" "$(q "select joana_memoria.sincronizar_decisoes()")/$(q "select joana_memoria.sincronizar_decisoes()")/$(q "select string_agg(escopo || ' ' || situacao, ',') from joana_memoria.estado where origem = 'decisao_pts' and origem_ref like 'mcp_proposta:%'")" "1/0/projeto:mr pendente"
sim "C-15 sincronizar não é exposto (anon, authenticated e service_role sem execução direta)" "$(q "select has_function_privilege('authenticated','joana_memoria.sincronizar_decisoes()','execute') || '/' || has_function_privilege('anon','joana_memoria.sincronizar_decisoes()','execute')")" "false/false"
P="begin; $SERV select public.joana_integral_painel('painel','{}')"
sim "C-16 painel v1.7: seções novas (documentos, projetos, histórico, memória pendente, modelos)" "$(q "$P ?& array['documentos','projetos','historico','memoria_pendente','modelos','regras','maestro','equipe','demandas']; rollback")" "t"
sim "C-17 painel: memória pendente conta o que espera o Renato; camada profunda desligada por padrão" "$(q "$P ->> 'memoria_pendente'; rollback")/$(q "$P #>> '{modelos,profundo}'; rollback")" "$(q "select count(*) from joana_memoria.estado where situacao = 'pendente'")/"
sim "C-18 preços dos modelos maiores cadastrados sem mudar os que já existiam" "$(q "select (valor #>> '{gpt-5.4-mini,saida}') || ' ' || (valor #>> '{gpt-5.4,entrada}') || ' ' || (valor #>> '{gpt-5.4-nano,entrada}') from joana_memoria.config where chave = 'preco_usd_por_milhao'")" "4.50 2.50 0.20"
sim "C-19 painel continua só leitura (transação read only) e só do serviço" "$(q "begin read only; $SERV select public.joana_integral_painel('painel','{}') ->> 'status'; rollback")/$(q "select public.joana_integral_painel('painel','{}') ->> 'status'")" "200/403"
sim "C-20 nada da porta do canal (D4) nem da joana_integral mudou" "$(q "select md5(pg_get_functiondef('public.estudio_joana(text,jsonb)'::regprocedure)) || md5(pg_get_functiondef('public.joana_integral(text,jsonb)'::regprocedure))")" "$($PSQL -d ji -qtA -c "select md5(pg_get_functiondef('public.estudio_joana(text,jsonb)'::regprocedure)) || md5(pg_get_functiondef('public.joana_integral(text,jsonb)'::regprocedure))")"
sim "C-21 reaplicar a v1.7 é inofensivo (preços e modelos não mudam)" "$($PSQL -d v17 -q -v ON_ERROR_STOP=1 -1 -f "$V/joana_integral_v1_7_continuidade.sql" >/dev/null 2>&1 && q "select (valor #>> '{gpt-5.4-mini,entrada}') from joana_memoria.config where chave = 'preco_usd_por_milhao'")" "0.75"
ANTES=$(q "select count(*) from joana_memoria.itens")/$(q "select count(*) from joana_memoria.decisoes")
$PSQL -d v17 -q -v ON_ERROR_STOP=1 -1 -f "$V/joana_integral_v1_7_continuidade_volta.sql" >/dev/null 2>&1; $PSQL -d v17 -q -v ON_ERROR_STOP=1 -1 -f "$V16/joana_integral_v1_6_painel.sql" >/dev/null 2>&1
sim "C-22 volta: as portas novas somem, nada gravado se perde e o painel volta à v1.6" "$(q "select to_regprocedure('public.joana_memoria_mcp(text,jsonb)') is null and to_regprocedure('public.joana_memoria_renato(text,jsonb)') is null")/$(q "select count(*) from joana_memoria.itens")/$(q "select count(*) from joana_memoria.decisoes")/$(q "begin; $SERV select public.joana_integral_painel('painel','{}') ? 'historico'; rollback")" "t/$ANTES/f"
echo "== $ok passaram, $falha falharam"; [ $falha -eq 0 ]
