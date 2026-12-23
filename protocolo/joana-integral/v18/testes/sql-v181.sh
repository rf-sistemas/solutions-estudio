#!/bin/bash
# D1 · Joana v1.8.1 (v1.8 + ajustes da homologação real) — memória de longo prazo num Postgres DESCARTÁVEL no estado RC5 + v1.6 + v1.7 (banco v17 do laboratório).
# Dados FICTÍCIOS. Uso: PSQL="psql -X -h /tmp/ji-d455 -p 55831 -U postgres" bash protocolo/joana-integral/v18/testes/sql-v18.sh
set -uo pipefail
: "${PSQL:?}"; V=$(cd "$(dirname "$0")/.." && pwd); ok=0; falha=0
sim() { if [ "$2" = "$3" ]; then echo "ok   $1"; ok=$((ok+1)); else echo "FALHA $1: esperado [$3], veio [$2]"; falha=$((falha+1)); fi; }
q() { $PSQL -d v18 -qtA -v ON_ERROR_STOP=1 -c "$1" 2>&1 | tail -1; }
RENATO=a8900fbb-9838-45cd-9c27-897ccb7837fb; JOANA=11111111-1111-4111-8111-111111111111; OUTRO=33333333-3333-4333-8333-333333333333
SERV="set local request.jwt.claims = '{\"role\":\"service_role\"}';"
B() { q "begin; $SERV select public.joana_memoria_busca('$1', '$2'::jsonb) $3; rollback"; }
BC() { q "begin; $SERV select public.joana_memoria_busca('$1', '$2'::jsonb) $3; commit"; }
$PSQL -q -c "drop database if exists v18" >/dev/null; $PSQL -q -c "create database v18 template v17" >/dev/null
# o banco v17 do laboratório termina com a VOLTA da v1.7 (teste C-22): reaplica v1.6 + v1.7, como está no HML
$PSQL -d v18 -q -v ON_ERROR_STOP=1 -1 -f "$V/../v16/joana_integral_v1_6_painel.sql" >/dev/null 2>&1 && \
$PSQL -d v18 -q -v ON_ERROR_STOP=1 -1 -f "$V/../v17/joana_integral_v1_7_continuidade.sql" >/dev/null 2>/tmp/v18-err || { echo "FALHA base v1.7: $(head -3 /tmp/v18-err)"; exit 1; }

# ---- fontes fictícias (como superusuário; gatilhos do canal desligados só para semear) ----
$PSQL -d v18 -q -v ON_ERROR_STOP=1 <<SQL >/dev/null || { echo "FALHA ao semear"; exit 1; }
set session_replication_role = replica;
insert into public.mcp_acessos (user_id, nome, ativo, papel) values ('$JOANA', 'Joana (ChatGPT) — teste', true, 'joana')
  on conflict (user_id) do update set ativo = true, papel = 'joana';
insert into public.mcp_acessos (user_id, nome, ativo, papel) values ('$OUTRO', 'login inativo — teste', false, 'joana')
  on conflict (user_id) do update set ativo = false;
insert into public.regras (escopo, projeto, titulo, texto, status, origem, criado_em) values
  ('ecossistema', null, 'Publicação só com imagem aprovada', 'Nenhuma versão é publicada sem o Renato aprovar a imagem da tela.', 'vigente', 'renato', '2026-10-20'),
  ('projeto', 'mr', 'Anestesia só no MR', 'A área de Anestesia (Hospital Evanice Rocha) fica só no MR e nunca na NAFS.', 'vigente', 'renato', '2026-11-02'),
  ('ecossistema', null, 'Publicação direta no main', 'Antigamente a publicação ia direto no main sem imagem.', 'revogada', 'renato', '2025-03-01');
insert into public.demandas (id, projeto, titulo, descricao, tipo, prioridade, status, origem, criado_em, atualizado_em) overriding system value values
  (9001, 'mr', 'Distribuição automática do Maestro', 'Maestro deve distribuir tarefas entre D1 e D8 pelo PTS.', 'sistema', 'alta', 'em_desenvolvimento', 'renato', '2026-12-10', '2026-12-21'),
  (9002, 'sol', 'Painel do Estúdio', 'Tela de acompanhamento do Estúdio Solutions.', 'sistema', 'media', 'concluida', 'joana', '2026-06-01', '2026-06-20');
insert into public.demanda_eventos (demanda, quando, por, texto) values
  (9001, '2026-12-11', 'Vinicius', 'Vinícius pediu prioridade na distribuição do Maestro.'),
  (9001, '2026-12-21', 'Joana', 'Simulação D1-D8 concluída; falta o parecer do D3.');
insert into public.documentos (chave, titulo, conteudo, versao, atualizado_em) values
  ('arquitetura-atual', 'Arquitetura atual', 'O Maestro coordena os desenvolvedores pelo registro PTS. A Joana conversa pelo canal do Estúdio.', 3, '2026-12-12')
  on conflict (chave) do update set conteudo = excluded.conteudo, atualizado_em = excluded.atualizado_em;
insert into estudio_joana.pedidos (protocolo, pedido_id, demanda, projeto, solicitante, solicitante_nome, texto_sha256, criado_em) values
  ('DEM-20250310-AAAA1111', 'ped-' || repeat('a', 24), 9001, 'mr', '$RENATO', 'Renato', repeat('1', 64), '2025-03-10'),
  ('DEM-20261201-BBBB2222', 'ped-' || repeat('b', 24), 9002, 'sol', '$RENATO', 'Renato', repeat('2', 64), '2026-12-01');
insert into estudio_joana.eventos (protocolo, tipo, autor, por, texto, fonte, origem_em, em, anterior, hash) values
  ('DEM-20250310-AAAA1111', 'pedido', 'solicitante', 'renato', 'Quero que o caixa da NAFS feche às 19h, turno da tarde.', 't1', '2025-03-10', '2025-03-10 10:00', '0', 'h1'),
  ('DEM-20250310-AAAA1111', 'resposta_joana', 'joana', 'joana', 'Registrado: fechamento do caixa da NAFS às 19h, fim do turno da tarde.', 't2', '2025-03-10', '2025-03-10 10:05', 'h1', 'h2'),
  ('DEM-20261201-BBBB2222', 'pedido', 'solicitante', 'renato', 'Publicar a tela do Estúdio direto, sem imagem, só desta vez.', 't3', '2026-12-01', '2026-12-01 09:00', '0', 'h3');
-- memória: 300 itens ativos + casos de recusa, revogação e pendência; o #5 é de 2024 (registro antigo além dos 200)
insert into joana_memoria.itens (escopo, tipo, texto, origem, proposto_por, em, sha256)
select case when g % 10 = 0 then 'projeto:sol' when g % 7 = 0 then 'projeto:mr' else 'global' end, 'contexto',
       'Item de contexto número ' || g || ' sobre rotina operacional.', 'manual', 'renato', '2026-01-01'::timestamptz + (g || ' hours')::interval, md5('it' || g)
  from generate_series(1, 300) g;
update joana_memoria.itens set texto = 'Combinado com o Dr Valdemir: fotos do exame ficam guardadas no PC da sala por 90 dias.', em = '2024-05-02'
 where sha256 = md5('it5');
insert into joana_memoria.itens (escopo, tipo, texto, origem, proposto_por, em, sha256) values
  ('global', 'regra', 'Distribuição do Maestro só com o parecer do D3 aprovado.', 'conversa', 'joana-chatgpt', '2026-12-21', 'mx1'),
  ('global', 'regra', 'Distribuição do Maestro pode ir sem parecer.', 'conversa', 'joana-chatgpt', '2026-12-20', 'mx2'),
  ('global', 'decisao', 'Antes: o Maestro distribuía só para o D1.', 'manual', 'renato', '2026-11-01', 'mx3'),
  ('projeto:sol', 'fato', 'Pendente: o Estúdio terá tema escuro.', 'manual', 'renato', '2026-12-22', 'mx4');
insert into joana_memoria.decisoes (item, acao, por, em) select id, 'aprovar', '$RENATO', em + interval '1 hour' from joana_memoria.itens where sha256 not in ('mx2', 'mx4');
insert into joana_memoria.decisoes (item, acao, por, em) select id, 'recusar', '$RENATO', '2026-12-20 12:00' from joana_memoria.itens where sha256 = 'mx2';
insert into joana_memoria.decisoes (item, acao, por, em) select id, 'revogar', '$RENATO', '2026-12-21 08:00' from joana_memoria.itens where sha256 = 'mx3';
SQL
FONTES="select md5(string_agg(x, '|' order by x)) from (select 'r'||md5(r::text) x from public.regras r union all select 'd'||md5(d::text) from public.demandas d
  union all select 'e'||md5(e::text) from public.demanda_eventos e union all select 'c'||md5(e::text) from estudio_joana.eventos e
  union all select 'm'||md5(i::text) from joana_memoria.itens i union all select 'k'||md5(d::text) from joana_memoria.decisoes d) z"
GATILHOS="select count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace where not t.tgisinternal and n.nspname in ('public','estudio_joana','pts_hml')"
ANTES_F=$(q "$FONTES"); ANTES_G=$(q "$GATILHOS")
$PSQL -d v18 -q -v ON_ERROR_STOP=1 -f "$V/joana_integral_v1_8_busca.sql" >/dev/null 2>/tmp/v18-err || { echo "FALHA ao aplicar a v1.8: $(head -3 /tmp/v18-err)"; exit 1; }
$PSQL -d v18 -q -v ON_ERROR_STOP=1 -f "$V/joana_integral_v1_8_1_ajustes.sql" >/dev/null 2>/tmp/v18-err || { echo "FALHA ao aplicar a v1.8.1: $(head -3 /tmp/v18-err)"; exit 1; }
J="{\"login_mcp\":\"$JOANA\""

sim "B-01 só o serviço executa (anon/authenticated não); sem login nem projetos → 403; login inativo → 403" \
  "$(q "select has_function_privilege('anon','public.joana_memoria_busca(text,jsonb)','execute')::text||'/'||has_function_privilege('authenticated','public.joana_memoria_busca(text,jsonb)','execute')::text")/$(B buscar '{"consulta":"maestro"}' "->> 'status'")/$(B buscar "{\"login_mcp\":\"$OUTRO\",\"consulta\":\"maestro\"}" "->> 'status'")/$(q "begin; select public.joana_memoria_busca('buscar','{}') ->> 'status'; rollback")" \
  "false/false/403/403/403"
sim "B-02 busca sem acento acha texto com acento (distribuicao → Distribuição)" "$(B buscar "$J,\"consulta\":\"distribuicao maestro\"}" "->> 'total' ")" "$(B buscar "$J,\"consulta\":\"distribuição Maestro\"}" "->> 'total'")"
sim "B-03 regra vigente vem antes do histórico do mesmo assunto" "$(B buscar "$J,\"consulta\":\"distribuição do Maestro parecer\"}" "-> 'itens' -> 0 ->> 'vigente'")/$(B buscar "$J,\"consulta\":\"distribuição do Maestro parecer\"}" "-> 'itens' -> 0 ->> 'situacao'")" "true/ativa"
sim "B-04 origem identificada em cada resultado (fonte, ref, origem, data)" "$(B buscar "$J,\"consulta\":\"imagem aprovada\"}" "-> 'itens' -> 0 ?& array['fonte','ref','origem','em','situacao']")/$(B buscar "$J,\"consulta\":\"imagem aprovada\",\"fontes\":[\"regra\"]}" "-> 'itens' -> 0 ->> 'origem'" | cut -c1-8)" "t/regra #1"
sim "B-05 projetos: quem só pode mr não vê sol (vê mr e global); pedir sol → 403" \
  "$(B buscar '{"projetos_permitidos":["mr"],"consulta":"Estúdio tela"}' "-> 'itens' @? '\$[*] ? (@.projeto == \"sol\")'")/$(B buscar '{"projetos_permitidos":["mr"],"consulta":"anestesia"}' "->> 'total'")/$(B buscar '{"projetos_permitidos":["mr"],"projeto":"sol","consulta":"x"}' "->> 'status'")" "f/1/403"
sim "B-06 por data: conversa de 2025 achada só no período certo" "$(B buscar "$J,\"consulta\":\"fechamento caixa NAFS\",\"desde\":\"2025-03-01\",\"ate\":\"2025-03-31\"}" "->> 'total'")/$(B buscar "$J,\"consulta\":\"fechamento caixa NAFS\",\"desde\":\"2026-01-01\"}" "->> 'total'")" "2/0"
sim "B-07 por pessoa: Vinicius (sem acento) acha o acompanhamento escrito Vinícius" "$(B buscar "$J,\"pessoa\":\"vinicius\",\"fontes\":[\"acompanhamento\"]}" "-> 'itens' -> 0 ->> 'trecho'" | grep -c 'Vinícius pediu')" "1"
ID1=$(q "select id from joana_memoria.itens where sha256 = 'mx3'")
sim "B-08 registro da memória traz o histórico de decisões (aprovar → revogar) e não é vigente" "$(B registro "$J,\"fonte\":\"memoria\",\"ref\":\"$ID1\"}" "-> 'historico' @? '\$[*] ? (@.acao == \"revogar\")'")/$(B registro "$J,\"fonte\":\"memoria\",\"ref\":\"$ID1\"}" "#>> '{registro,vigente}'")/$(B registro "$J,\"fonte\":\"memoria\",\"ref\":\"$ID1\"}" "-> 'historico' -> 0 ->> 'acao'")" "t/false/aprovar"
sim "B-09 registro da demanda traz o acompanhamento em ordem" "$(B registro "$J,\"fonte\":\"demanda\",\"ref\":\"9001\"}" "-> 'historico' ->> 1" | grep -c 'parecer do D3')" "1"
SEQ=$(q "select seq from estudio_joana.eventos where protocolo = 'DEM-20250310-AAAA1111' order by seq limit 1")
sim "B-10 registro de uma mensagem traz a conversa inteira (pedido + resposta)" "$(B registro "$J,\"fonte\":\"conversa\",\"ref\":\"DEM-20250310-AAAA1111#$SEQ\"}" "-> 'historico' -> 1 ->> 'tipo'")" "resposta_joana"
sim "B-11 linha do tempo em ordem de data (mais antigo primeiro)" "$(B linha_do_tempo "$J,\"consulta\":\"distribuição Maestro\"}" "-> 'itens' -> 0 ->> 'em'" | cut -c1-10)" "2026-11-01"
ATIVOS=$(q "select count(*) from joana_memoria.estado where situacao = 'ativa'"); ULT=$((ATIVOS - 300))
sim "B-12 memória inteira paginada: $ATIVOS ativos, página 4 de 100 traz os últimos $ULT" "$(B memoria "$J,\"limite\":100,\"pagina\":4}" "->> 'total'")/$(B memoria "$J,\"limite\":100,\"pagina\":4}" "-> 'itens' ->> 'x'" >/dev/null; B memoria "$J,\"limite\":100,\"pagina\":4}" "-> 'itens' -> 1 ->> 'situacao'")/$(B memoria "$J,\"limite\":100}" "->> 'paginas'")" "$ATIVOS/ativa/4"
sim "B-13 registro antigo (2024) além dos 200 primeiros: achado pelo assunto e pela pessoa" "$(B buscar "$J,\"consulta\":\"fotos do exame Valdemir\"}" "-> 'itens' -> 0 ->> 'em'" | cut -c1-4)/$(B buscar "$J,\"pessoa\":\"Valdemir\"}" "->> 'total'")" "2024/1"
sim "B-14 nada encontrado: suficiente=false e mensagem para não supor" "$(B buscar "$J,\"consulta\":\"helicóptero submarino\"}" "->> 'suficiente'")/$(B buscar "$J,\"consulta\":\"helicóptero submarino\"}" "->> 'mensagem'" | grep -c 'em vez de supor')" "false/1"
sim "B-15 recusada nunca volta como orientação; revogada aparece como histórico" "$(B buscar "$J,\"consulta\":\"pode ir sem parecer\"}" "-> 'itens' @? '\$[*] ? (@.situacao == \"recusada\")'")/$(B buscar "$J,\"consulta\":\"distribuía só para o D1\"}" "-> 'itens' -> 0 ->> 'situacao'")" "f/revogada"
sim "B-16 regra revogada não vence a vigente; 'vigentes' filtra o histórico" "$(B buscar "$J,\"consulta\":\"publicação imagem main\",\"fontes\":[\"regra\"]}" "-> 'itens' -> 0 ->> 'situacao'")/$(B buscar "$J,\"consulta\":\"publicação\",\"situacao\":\"vigentes\",\"fontes\":[\"regra\",\"conversa\"]}" "-> 'itens' @? '\$[*] ? (@.situacao != \"vigente\")'")" "vigente/f"
DEPOIS_F=$(q "$FONTES")   # depois de aplicar a v1.8 e de 16 buscas
# incremental: um item novo aprovado aparece na próxima busca, sem reindexar
$PSQL -d v18 -q <<SQL >/dev/null
insert into joana_memoria.itens (escopo, tipo, texto, origem, proposto_por, sha256) values ('global', 'decisao', 'Backup diário do banco do Estúdio às 3h.', 'manual', 'renato', 'nv1');
insert into joana_memoria.decisoes (item, acao, por) select id, 'aprovar', '$RENATO' from joana_memoria.itens where sha256 = 'nv1';
SQL
sim "B-17 incremental: item aprovado agora aparece na busca seguinte (só ele reindexado)" "$(BC buscar "$J,\"consulta\":\"backup diário\"}" "->> 'total'")/$(BC buscar "$J,\"consulta\":\"backup\"}" "#>> '{indice,atualizados_agora}'")" "1/0"
sim "B-18 trecho mostra o pedaço certo do texto original (com acento)" "$(B buscar "$J,\"consulta\":\"Evanice\"}" "-> 'itens' -> 0 ->> 'trecho'" | grep -c 'Evanice Rocha')" "1"
sim "B-19 fontes intactas e nenhum gatilho novo nas tabelas dos outros" "$([ "$DEPOIS_F" = "$ANTES_F" ] && echo igual || echo mudou)/$(q "$GATILHOS")" "igual/$ANTES_G"
# desempenho com volume de anos: 50 mil mensagens fictícias
$PSQL -d v18 -q -c "set session_replication_role = replica; insert into estudio_joana.eventos (protocolo, tipo, autor, por, texto, fonte, origem_em, em, anterior, hash)
  select 'DEM-20240101-V' || lpad((g/10)::text, 7, '0'), 'mensagem_solicitante', 'solicitante', 'renato',
         'Mensagem antiga número ' || g || ' sobre ' || (array['estoque','frete','caixa','escala','laudo'])[1 + g % 5] || ' do mês ' || (g % 12 + 1), 'v' || g,
         '2024-01-01'::timestamptz + (g || ' minutes')::interval, '2024-01-01'::timestamptz + (g || ' minutes')::interval, '0', md5(g::text)
    from generate_series(1, 50000) g" >/dev/null
T0=$(date +%s%N); BC buscar "$J,\"consulta\":\"x\"}" "->> 'status'" >/dev/null; T1=$(date +%s%N)
T2=$(date +%s%N); R=$(B buscar "$J,\"consulta\":\"laudo do mês 7\",\"desde\":\"2024-01-01\",\"limite\":10}" "->> 'total'"); T3=$(date +%s%N)
MS=$(( (T3 - T2) / 1000000 ))
sim "B-20 50 mil mensagens: indexação inicial $(( (T1 - T0) / 1000000 )) ms; busca depois em ${MS} ms (< 1500) com resultados" "$([ $MS -lt 1500 ] && [ "${R:-0}" -gt 0 ] && echo ok || echo "$MS ms / $R")" "ok"
# ---- v1.8.1: ajustes da homologação real ----
$PSQL -d v18 -q -v ON_ERROR_STOP=1 <<SQL >/dev/null
set session_replication_role = replica;
insert into joana_memoria.itens (escopo, tipo, texto, origem, proposto_por, em, sha256) values ('global', 'decisao',
  'Em 11 de novembro de 2026, Renato abandonou a antiga meta de alcançar 30 caminhões. A prioridade passou a ser a rentabilidade da RF Logística.', 'manual', 'renato', '2026-11-11 15:00-03', 'h30');
insert into joana_memoria.decisoes (item, acao, por, em) select id, 'aprovar', '$RENATO', '2026-11-11 15:05-03' from joana_memoria.itens where sha256 = 'h30';
insert into public.demandas (id, projeto, titulo, descricao, tipo, prioridade, status, origem, criado_em, atualizado_em) overriding system value values
  (9003, 'teste', 'Joana, qual foi minha decisão sobre a meta de 30 caminhões?', 'Joana, qual foi minha decisão sobre a meta de 30 caminhões, quando ela foi tomada e quais passaram a ser as prioridades da RF Logística?', 'outro', 'media', 'registrada', 'joana', now(), now());
insert into estudio_joana.pedidos (protocolo, pedido_id, demanda, projeto, solicitante, solicitante_nome, texto_sha256, criado_em) values
  ('DEM-20261222-9K64C3GQ', 'ped-' || repeat('c', 24), 9003, 'teste', '$RENATO', 'Renato', repeat('3', 64), now());
insert into estudio_joana.eventos (protocolo, tipo, autor, por, texto, fonte, origem_em, em, anterior, hash) values
  ('DEM-20261222-9K64C3GQ', 'pedido', 'solicitante', 'renato', 'Joana, qual foi minha decisão sobre a meta de 30 caminhões, quando ela foi tomada e quais passaram a ser as prioridades da RF Logística? Informe a origem da informação.', 't9', now(), now(), '0', 'h9');
SQL
PERG='Joana, qual foi minha decisão sobre a meta de 30 caminhões, quando ela foi tomada e quais passaram a ser as prioridades da RF Logística? Informe a origem da informação.'
EST="{\"projetos_permitidos\":[\"teste\"],\"excluir_protocolo\":\"DEM-20261222-9K64C3GQ\",\"consulta\":\"$PERG\",\"limite\":6}"
sim "A-01 pergunta em linguagem natural acha a decisão (memória) em 1º lugar" "$(B buscar "$EST" "-> 'itens' -> 0 ->> 'trecho'" | grep -c 'abandonou a antiga meta de alcançar 30')" "1"
sim "A-02 a conversa em andamento e a demanda dela não respondem a si mesmas" "$(B buscar "$EST" "-> 'itens' @? '\$[*] ? (@.protocolo == \"DEM-20261222-9K64C3GQ\")'")/$(B buscar "$(echo "$EST" | sed 's/,\"excluir_protocolo\":\"DEM-20261222-9K64C3GQ\"//')" "-> 'itens' @? '\$[*] ? (@.protocolo == \"DEM-20261222-9K64C3GQ\")'")" "f/t"
sim "A-03 datas no horário da Bahia (ISO -03:00 e dd/mm/aaaa hh:mm)" "$(B buscar "$EST" "-> 'itens' -> 0 ->> 'em'")|$(B buscar "$EST" "-> 'itens' -> 0 ->> 'data'")" "2026-11-11T15:00:00-03:00|11/11/2026 15:00"
sim "A-04 protocolo exato: conversa e acompanhamento pelo pedido; registro também traz" "$(B buscar "$J,\"consulta\":\"fechamento caixa NAFS\",\"fontes\":[\"conversa\"]}" "-> 'itens' -> 0 ->> 'protocolo'")/$(B buscar "$J,\"consulta\":\"Simulação D1-D8 parecer\",\"fontes\":[\"acompanhamento\"]}" "-> 'itens' -> 0 ->> 'protocolo'")/$(B registro "$J,\"fonte\":\"demanda\",\"ref\":\"9003\"}" "#>> '{registro,protocolo}'")" "DEM-20250310-AAAA1111/DEM-20250310-AAAA1111/DEM-20261222-9K64C3GQ"
sim "A-05 filtro de dia é dia inteiro no horário da Bahia (11/11)" "$(B buscar "$J,\"consulta\":\"meta 30 caminhões\",\"desde\":\"2026-11-11\",\"ate\":\"2026-11-11\",\"fontes\":[\"memoria\"]}" "->> 'total'")" "1"
sim "A-06 só palavras de enchimento: não inventa (suficiente=false)" "$(B buscar "$J,\"consulta\":\"Joana, qual foi a origem?\"}" "->> 'suficiente'")" "false"
sim "A-07 a resposta avisa: leitura já autorizada, datas da Bahia, cite o protocolo" "$(B buscar "$EST" "->> 'regra_de_leitura'" | grep -c 'não peça permissão para consultar')" "1"
sim "A-08 isolamento mantido com a busca mais solta: projeto teste não vê sol/mr/rfl" "$(B buscar "{\"projetos_permitidos\":[\"teste\"],\"consulta\":\"Estúdio tela anestesia painel maestro\",\"limite\":30}" "-> 'itens' @? '\$[*] ? (@.projeto != \"teste\" && @.projeto != \"global\")'")" "f"
sim "B-21 reindexar só pelo login MCP; projetos_permitidos não reindexa" "$(B reindexar '{"projetos_permitidos":["mr"]}' "->> 'status'")/$(B reindexar "$J}" "->> 'status'")" "403/200"
ANTES=$(q "select count(*) from joana_memoria.itens")/$(q "select count(*) from joana_memoria.decisoes")
$PSQL -d v18 -q -v ON_ERROR_STOP=1 -f "$V/joana_integral_v1_8_busca_volta.sql" >/dev/null 2>&1
sim "B-22 volta: porta e índice somem; memória e decisões intactas; a v1.7 segue funcionando" "$(q "select to_regprocedure('public.joana_memoria_busca(text,jsonb)') is null and to_regclass('joana_memoria.indice') is null")/$(q "select count(*) from joana_memoria.itens")/$(q "select count(*) from joana_memoria.decisoes")/$(q "begin; $SERV select public.joana_memoria_mcp('ler', '$J}') ->> 'status'; rollback")" "t/${ANTES%/*}/${ANTES#*/}/200"
echo "== $ok passaram, $falha falharam"; [ $falha -eq 0 ]
