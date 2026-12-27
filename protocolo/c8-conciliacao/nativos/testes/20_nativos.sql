-- Uma linha por teste; o que muda dados roda em transação desfeita. Dentro dela now() não anda, e as fases gravadas têm em = now().
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
select lab.vivo(), lab.focar('NATIVO', 'a') \g /dev/null
select lab.gr('NATIVO') \g /dev/null
delete from pts_hml.config where chave = 'c8_focal';
-- 1. filtros repos e desde na nota da rodada nova
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b'), lab.so('NATIVO') \g /dev/null
select lab.ok('F01', 'chave ausente: a rodada nova não tem vez, e o passo responde 409', lab.vez('NATIVO') = 'fora' and pts_hml.c8_nativos_passo()->>'status' = '409');
select lab.nativos(r => 'rf-sistemas/outro') \g /dev/null
select lab.ok('F02', 'repos só de outro repositório: nenhuma nota', lab.vez('NATIVO') = 'fora' and pts_hml.c8_nativos_passo()->>'motivo' = 'nenhuma tarefa nativa à espera' and lab.est('NATIVO') = 'executada:6');
select lab.nativos(d => '2099-01-01T00:00:00Z') \g /dev/null
select lab.ok('F03', 'desde em 2099: nenhuma nota', lab.vez('NATIVO') = 'fora' and pts_hml.c8_nativos_passo()->>'motivo' = 'nenhuma tarefa nativa à espera' and lab.est('NATIVO') = 'executada:6');
select lab.nativos(d => to_char((now() + interval '1 second') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) \g /dev/null
select lab.ok('F04', 'entrega nova um instante antes de desde: não entra', lab.vez('NATIVO') = 'fora');
select lab.nativos(d => 'ontem') \g /dev/null
select lab.ok('F05', 'desde que não é data: ninguém entra', lab.vez('NATIVO') = 'fora' and pts_hml.c8_nativos_passo()->>'status' = '200' and lab.est('NATIVO') = 'executada:6');
select lab.nativos() \g /dev/null
update pts_hml.config set valor = jsonb_set(valor, '{repos}', '"rf-sistemas/solutions-estudio"') where chave = 'c8_nativos';
select lab.ok('F06', 'repos em texto, e não em lista: ninguém entra', lab.vez('NATIVO') = 'fora' and pts_hml.c8_nativos_passo()->>'status' = '200' and lab.est('NATIVO') = 'executada:6');
select lab.nativos(l => '"true"') \g /dev/null
select lab.ok('F07', 'ligado em texto: desligada também na rodada nova', lab.vez('NATIVO') = 'fora' and pts_hml.c8_nativos_passo()->>'status' = '409');
-- desde = agora, no segundo: a entrega ORIGINAL é anterior, e a nova não
set local session_replication_role = replica; update joana_memoria.retornos set em = now() - interval '1 day' where tarefa = lab.tk('NATIVO'); set local session_replication_role = origin;
select lab.nativos(d => to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) \g /dev/null
update pts_hml.config set valor = jsonb_set(valor, '{repos}', '["rf-sistemas/outro", "rf-sistemas/solutions-estudio"]') where chave = 'c8_nativos';
select lab.ok('F08', 'dentro dos dois filtros: vale a hora da entrega NOVA, e a nota é gravada uma vez', lab.vez('NATIVO') = 'rodada' and pts_hml.c8_nativos_passo()->>'status' = '201' and lab.est('NATIVO') = 'executada:7' and lab.cadeia('NATIVO')
  and lab.vez('NATIVO') = 'fora' and pts_hml.c8_nativos_passo()->>'motivo' = 'nenhuma tarefa nativa à espera'); rollback;
begin; select lab.nativos(r => 'rf-sistemas/outro') \g /dev/null
select lab.ok('F09', 'o ramo que grava executada segue filtrado por c8_foco', lab.vez('SIMULT') = 'fora' and pts_hml.c8_nativos_passo()->>'motivo' = 'nenhuma tarefa nativa à espera'); rollback;
-- 2. erro isolado por tarefa
select lab.estados() as antes \gset
begin; select lab.so('SIMULT', 'REVISO', 'GERALX'), lab.nativos(), lab.quebra('foco', 'GERALX') \g /dev/null
create temp table r on commit drop as select pts_hml.c8_nativos_passo() as g;
select lab.ok('I01', 'erro ao avaliar uma tarefa a gravar: ela sai da fila, e outra grava no mesmo passo', (select g->>'status' = '201' and (g->>'a_espera')::int = 2 and g->>'tarefa' in (lab.tk('SIMULT'), lab.tk('REVISO')) and (select array_agg(k) from jsonb_object_keys(g->'com_erro') k) = array[lab.tk('GERALX')]
  and g->'com_erro'->>lab.tk('GERALX') ~ 'defeito plantado' from r) and lab.est('GERALX') = 'atribuida:2'); rollback;
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b'), lab.so('SIMULT', 'NATIVO'), lab.nativos(), lab.quebra('rodada', 'NATIVO') \g /dev/null
create temp table r on commit drop as select pts_hml.c8_nativos_passo() as g;
select lab.ok('I02', 'erro ao avaliar uma rodada nova: idem, e a outra grava', (select g->>'status' = '201' and g->>'tarefa' = lab.tk('SIMULT') and g->'com_erro' ? lab.tk('NATIVO') from r) and lab.est('NATIVO') = 'executada:6' and lab.est('SIMULT') ~ '^executada'); rollback;
begin; select lab.so('SIMULT'), lab.nativos(), lab.quebra('parecer', 'SIMULT') \g /dev/null
create temp table r on commit drop as select pts_hml.c8_nativos_passo() as g;
select lab.ok('I03', 'erro ao simular a tarefa da vez: resposta 500 com o nome dela, sem erro solto e sem gravar', (select g->>'status' = '500' and g->>'tarefa' = lab.tk('SIMULT') and g->>'falta' ~ 'defeito plantado' from r) and lab.est('SIMULT') = 'atribuida:2'); rollback;
begin; select lab.so('SIMULT', 'REVISO'), lab.nativos(), lab.quebra('foco', 'SIMULT', 'REVISO') \g /dev/null
create temp table r on commit drop as select pts_hml.c8_nativos_passo() as g;
select lab.ok('I04', 'todas com erro: o passo responde, cita as duas e não grava', (select g->>'status' = '200' and (select count(*) from jsonb_object_keys(g->'com_erro')) = 2 from r) and lab.est('SIMULT') = 'atribuida:2'); rollback;
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b'), lab.so('SIMULT', 'NATIVO'), lab.nativos(d => '2026-13-45T00:00:00Z') \g /dev/null
select lab.ok('I05', 'desde com data impossível: ninguém entra, nada é gravado, e o passo responde', pts_hml.c8_nativos_passo()->>'status' = '200' and lab.est('NATIVO') = 'executada:6' and lab.est('SIMULT') = 'atribuida:2'); rollback;
begin; select lab.so('SIMULT'), lab.nativos() \g /dev/null
select lab.ok('I06', 'sem defeito, a mesma tarefa grava, sem com_erro', (select g->>'status' = '201' and g->'com_erro' = '{}' from pts_hml.c8_nativos_passo() g) and lab.cadeia('SIMULT')); rollback;
select lab.ok('I07', 'nada disso ficou no banco', lab.estados() = :'antes');
-- 3. hora autêntica do veto tardio
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b'), lab.nativos() \g /dev/null
savepoint s; select lab.msg('NATIVO', 2, 'pare tudo', 'veto', now() - interval '1 minute', now() + interval '2 minutes') \g /dev/null
select lab.ok('V01', 'veto escrito ANTES do parecer e lido só depois: derruba, e não há nota', lab.sit('NATIVO') = 'titular_segurou:b' and not lab.disp('NATIVO') and lab.vez('NATIVO') = 'fora');
select lab.msg('NATIVO', 3, 'prossiga com o pedido da mensagem 1', 'nenhum', now() + interval '3 minutes', now() + interval '4 minutes') \g /dev/null
select lab.ok('V02', 'depois de "prossiga", volta a valer', lab.sit('NATIVO') = 'nova_aprovada:b' and lab.vez('NATIVO') = 'rodada'); rollback to s;
select lab.msg('NATIVO', 2, 'pare tudo', 'veto', now() + interval '1 minute', now() + interval '2 minutes') \g /dev/null
select lab.ok('V03', 'veto escrito DEPOIS do parecer: não acorda o revisor, como antes', lab.sit('NATIVO') = 'nova_aprovada:b'); rollback to s;
select lab.msg('NATIVO', 2, 'pare tudo', 'veto', now() - interval '1 minute', now() + interval '2 minutes', now() + interval '1 minute') \g /dev/null
select lab.ok('V04', 'escrito antes e chegado ao registro depois: vale a hora da escrita', lab.sit('NATIVO') = 'titular_segurou:b'); rollback to s;
select lab.msg('NATIVO', 2, 'pare tudo', 'veto', now() + interval '3 minutes', now() + interval '2 minutes', now() - interval '1 minute') \g /dev/null
select lab.ok('V05', 'hora de origem adiantada não livra: vale a mais antiga das duas', lab.sit('NATIVO') = 'titular_segurou:b'); rollback to s;
select lab.msg('NATIVO', 2, 'não sei se quero isso', 'duvida', now() - interval '1 minute', now() + interval '2 minutes') \g /dev/null
select lab.ok('V06', 'dúvida escrita antes e lida depois: também segura', lab.sit('NATIVO') = 'titular_segurou:b'); rollback to s;
select lab.msg('NATIVO', 2, 'ok, obrigado', 'nenhum', now() - interval '1 minute', now() + interval '2 minutes') \g /dev/null
select lab.ok('V07', 'mensagem sem efeito, lida tarde: não derruba', lab.sit('NATIVO') = 'nova_aprovada:b'); rollback to s;
insert into estudio_joana.eventos values ('P-NATIVO', 2, 'solicitante', 'mensagem_solicitante', 'pare tudo', now() - interval '1 minute', now() - interval '1 minute');
update joana_memoria.intencoes set suspensa_em = now() + interval '2 minutes', suspensa_msg = 2, suspensa_por = 'veto' where tarefa = lab.tk('NATIVO');
select lab.ok('V08', 'suspensão marcada depois, por mensagem escrita antes do parecer: derruba', lab.sit('NATIVO') = 'titular_segurou:b'); rollback to s;
insert into estudio_joana.eventos values ('P-NATIVO', 2, 'solicitante', 'mensagem_solicitante', 'pare tudo', now() + interval '1 minute', now() + interval '1 minute');
update joana_memoria.intencoes set suspensa_em = now() + interval '2 minutes', suspensa_msg = 2, suspensa_por = 'veto' where tarefa = lab.tk('NATIVO');
select lab.ok('V09', 'suspensão por mensagem escrita depois do parecer: não derruba', lab.sit('NATIVO') = 'nova_aprovada:b'); rollback;
begin; select lab.msg('NATIVO', 2, 'pare tudo', 'veto', now() - interval '1 minute', now() + interval '2 minutes') \g /dev/null
select lab.ok('V10', 'sem entrega nova, veto lido tarde não mexe na dispensa original', lab.sit('NATIVO') = 'original_aprovada:a'); rollback;
select lab.ok('Z01', 'nada ficou: o molde da WW8YZH segue executada no seq 6 e dispensado', lab.est('NATIVO') = 'executada:6' and lab.disp('NATIVO') and lab.cadeia('NATIVO') and lab.sofreu('NATIVO') = '0/0/0/0');
