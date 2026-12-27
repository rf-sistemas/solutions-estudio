-- Uma linha por teste. O que muda dados roda em transação desfeita. "replica" planta adulteração por baixo dos gatilhos.
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
select lab.vivo(), lab.focar('NATIVO', 'a'), lab.focar2('DUPLAA', 'a'), lab.focar2('DUPLAB', 'b') \g /dev/null
-- achado 1
begin; select lab.focar('DUPLAA', 'a') \g /dev/null
select lab.ok('A01', 'autorização que aponta para o primeiro parecer (CORRIGIR): recusa', lab.recusa('DUPLAA', 'há auditoria mais nova')); rollback;
select lab.gr('DUPLAA') as g \gset
select lab.ok('A02', 'CORRIGIR e depois APROVADO da mesma entrega: grava executada, cadeia íntegra, itens retidos', :'g'::jsonb->>'status' = '201' and lab.est('DUPLAA') ~ '^executada:' and lab.cadeia('DUPLAA') and lab.itens('DUPLAA') ~ 'revisor-auto:auditar:retido' and lab.disp('DUPLAA'));
select lab.voltas(4) \g /dev/null
select lab.ok('A03', '4 voltas depois: 0 acionamento, 0 reabertura, 0 aviso; repetir não duplica', lab.sofreu('DUPLAA') = '0/0/0/0' and lab.nada('DUPLAA'));
begin; select lab.concluiu('DUPLAB', 'DX', 'auditar', lab.parecer('DUPLAB', 'DX', 'CORRIGIR', 'b')) \g /dev/null
select lab.ok('A04', 'terceira auditoria CORRIGIR antes de gravar: recusa', lab.recusa('DUPLAB', 'há auditoria mais nova')); rollback;
begin; select lab.refez('DUPLAA', 'BX', lab.parecer('DUPLAA', 'BX', 'CORRIGIR', 'a'), 'd3-hml') \g /dev/null
select lab.ok('A05', 'a primeira auditoria reafirma CORRIGIR DEPOIS da aprovação: a dispensa cai', not lab.disp('DUPLAA')); rollback;
begin; delete from lab.assinado where codigo = lab.cod('DUPLAA', 'CX');
select lab.ok('A06', 'a Central deixa de confirmar a assinatura do APROVADO já gravado: o CORRIGIR anterior, já superado, não volta a valer', lab.disp('DUPLAA')); rollback;
-- achado 2: nada disto é fato contra a entrega
select lab.gr('NATIVO')->>'status' as g \gset
select lab.ok('B00', 'caso simples gravado e dispensado', :'g' = '201' and lab.disp('NATIVO'));
begin; select lab.ordem('NATIVO', 'CX', 'auditar', 'desenvolvedor-3') \g /dev/null
select lab.voltas(3) \g /dev/null
select lab.ok('B01', 'auditoria nova só emitida: ninguém é cobrado', lab.disp('NATIVO') and lab.sofreu('NATIVO') = '0/0/0/0');
set local session_replication_role = replica; update pts_hml.ordens set expira_em = now() - interval '1 minute' where ordem_id = lab.cod('NATIVO', 'CX'); set local session_replication_role = origin; select lab.voltas(3) \g /dev/null
select lab.ok('B02', 'auditoria vencida sem atendimento: ninguém é cobrado', lab.disp('NATIVO') and lab.sofreu('NATIVO') = '0/0/0/0'); rollback;
begin; select lab.concluiu('NATIVO', 'CX', 'auditar', lab.parecer('NATIVO', 'CX', 'APROVADO', 'a')), lab.voltas(3) \g /dev/null
select lab.ok('B03', 'nova rodada APROVADA da mesma entrega: ninguém é cobrado', lab.disp('NATIVO') and lab.sofreu('NATIVO') = '0/0/0/0'); rollback;
begin; select lab.refez('NATIVO', 'BX', lab.parecer('NATIVO', 'BX', 'APROVADO', 'a'), 'd3-hml') \g /dev/null
select lab.ok('B04', 'o auditor reafirma APROVADO na mesma ordem: a dispensa fica', lab.disp('NATIVO')); rollback;
begin; select lab.ordem('NATIVO', 'CX'), lab.voltas(2) \g /dev/null
select lab.ok('B05', 'execução nova só emitida: a dispensa fica', lab.disp('NATIVO') and lab.sofreu('NATIVO') = '0/0/0/0');
select pts_hml._fase(o.id, o.para, f, 'x', null, 'dev1-claude') from pts_hml.ordens o, unnest(array['recebida', 'execucao', 'impedimento']) f where o.ordem_id = lab.cod('NATIVO', 'CX') \g /dev/null
select lab.ok('B06', 'execução nova impedida, sem entrega: a dispensa fica', lab.disp('NATIVO')); rollback;
begin; select lab.ordem('NATIVO', 'CX') \g /dev/null
select pts_hml._fase(o.id, o.para, f, lab.entrega('b'), null, 'dev1-claude') from pts_hml.ordens o, unnest(array['cancelada', 'conclusao']) f where o.ordem_id = lab.cod('NATIVO', 'CX') \g /dev/null
select lab.ok('B07', 'entrega em ordem cancelada não vale: a dispensa fica', lab.disp('NATIVO')); rollback;
-- fato inválido ou não autêntico não derruba
begin; select lab.concluiu('NATIVO', 'CX', 'executar', 'feito, sem a linha') \g /dev/null
select lab.ok('N01', 'conclusão nova sem linha ENTREGA: não é entrega', lab.disp('NATIVO')); rollback;
begin; select lab.concluiu('NATIVO', 'CX', 'executar', lab.entrega('b') || chr(10) || lab.entrega('c')) \g /dev/null
select lab.ok('N02', 'conclusão nova com duas linhas ENTREGA: não é entrega', lab.disp('NATIVO')); rollback;
begin; select lab.concluiu('NATIVO', 'CX', 'executar', lab.entrega('b'), por => 'd3-hml') \g /dev/null
select lab.ok('N03', 'entrega nova gravada por outro emissor: não é autêntica', lab.disp('NATIVO')); rollback;
begin; select lab.concluiu('NATIVO', 'CX', 'executar', lab.entrega('b')) \g /dev/null
set local session_replication_role = replica; update pts_hml.ordem_atividade set detalhe = detalhe || ' ' where id = lab.fid('NATIVO', 'CX'); set local session_replication_role = origin;
select lab.ok('N04', 'entrega nova adulterada por baixo (hash): não é autêntica', lab.disp('NATIVO')); rollback;
begin; select lab.concluiu('NATIVO', 'CX', 'executar', lab.entrega('b')) \g /dev/null
set local session_replication_role = replica; update pts_hml.ordens set selo = repeat('0', 64) where ordem_id = lab.cod('NATIVO', 'CX'); set local session_replication_role = origin;
select lab.ok('N05', 'entrega nova em ordem de selo falso: não é autêntica', lab.disp('NATIVO')); rollback;
begin; select lab.concluiu('NATIVO', 'CX', 'auditar', lab.parecer('NATIVO', 'CX', 'CORRIGIR', 'a'), false) \g /dev/null
select lab.ok('N06', 'CORRIGIR que a Central diz não assinado: não conta', lab.disp('NATIVO')); rollback;
begin; select lab.concluiu('NATIVO', 'CX', 'auditar', lab.parecer('NATIVO', 'CX', 'CORRIGIR', 'b')) \g /dev/null
select lab.ok('N07', 'CORRIGIR de outro commit: não é desta entrega', lab.disp('NATIVO')); rollback;
begin; select lab.concluiu('NATIVO', 'CX', 'auditar', lab.parecer('NATIVO', 'BX', 'CORRIGIR', 'a')) \g /dev/null
select lab.ok('N08', 'CORRIGIR com o código de outra ordem: não conta', lab.disp('NATIVO')); rollback;
begin; select lab.concluiu('NATIVO', 'CX', 'auditar', lab.parecer('NATIVO', 'CX', 'CORRIGIR', 'a') || chr(10) || lab.parecer('NATIVO', 'CX', 'APROVADO', 'a')) \g /dev/null
select lab.ok('N09', 'dois cabeçalhos PARECER: não conta', lab.disp('NATIVO')); rollback;
begin; select lab.concluiu('NATIVO', 'CX', 'auditar', lab.parecer('NATIVO', 'CX', 'CORRIGIR', 'a'), por => 'dev1-claude') \g /dev/null
select lab.ok('N10', 'CORRIGIR gravado pelo executor: não conta', lab.disp('NATIVO')); rollback;
begin; select lab.concluiu('NATIVO', 'CX', 'auditar', lab.parecer('NATIVO', 'CX', 'CORRIGIR', 'a')) \g /dev/null
set local session_replication_role = replica; update pts_hml.ordens set para = 'dev1-claude' where ordem_id = lab.cod('NATIVO', 'CX'); set local session_replication_role = origin;
select lab.ok('N11', 'CORRIGIR em ordem que não é do auditor: não conta', lab.disp('NATIVO')); rollback;
begin; select lab.ordem('NATIVO', 'CX', 'auditar', 'revisor-auto') \g /dev/null
select pts_hml._fase(o.id, o.para, 'conclusao', lab.parecer('NATIVO', 'CX', 'CORRIGIR', 'a'), null, 'revisor-auto') from pts_hml.ordens o where o.ordem_id = lab.cod('NATIVO', 'CX') \g /dev/null
insert into lab.assinado values (lab.cod('NATIVO', 'CX')); select lab.ok('N13', 'CORRIGIR de agente que não é o auditor independente: não conta', lab.disp('NATIVO')); rollback;
begin; select lab.concluiu('NATIVO', 'CX', 'auditar', 'sem cabeçalho') \g /dev/null
select lab.ok('N12', 'auditoria concluída sem cabeçalho PARECER: não conta', lab.disp('NATIVO')); rollback;
-- fato autêntico derruba, e a cobrança de antes volta
begin; select lab.concluiu('NATIVO', 'CX', 'auditar', lab.parecer('NATIVO', 'CX', 'CORRIGIR', 'a')) \g /dev/null
select lab.ok('F01', 'CORRIGIR real: a dispensa cai na hora', not lab.disp('NATIVO'));
select lab.voltas(1) \g /dev/null
select lab.ok('F02', 'depois do CORRIGIR, motor e vigia cobram como antes', lab.sofreu('NATIVO') = '0/0/1/1' and lab.est('NATIVO') = 'executada:6' and lab.cadeia('NATIVO')); rollback;
begin; select lab.concluiu('NATIVO', 'CX', 'auditar', lab.parecer('NATIVO', 'CX', 'CORRIGIR', 'a')), lab.concluiu('NATIVO', 'DX', 'auditar', lab.parecer('NATIVO', 'DX', 'CORRIGIR', 'b')) \g /dev/null
select lab.ok('F03', 'parecer inválido por cima não esconde o CORRIGIR real', not lab.disp('NATIVO')); rollback;
begin; select lab.concluiu('NATIVO', 'CX', 'auditar', lab.parecer('NATIVO', 'CX', 'CORRIGIR', 'a')), lab.concluiu('NATIVO', 'DX', 'auditar', lab.parecer('NATIVO', 'DX', 'APROVADO', 'a'), false) \g /dev/null
select lab.ok('F04', 'APROVADO não assinado por cima não esconde o CORRIGIR real', not lab.disp('NATIVO')); rollback;
begin; select lab.concluiu('NATIVO', 'CX', 'auditar', lab.parecer('NATIVO', 'CX', 'CORRIGIR', 'a')), lab.concluiu('NATIVO', 'DX', 'auditar', lab.parecer('NATIVO', 'DX', 'APROVADO', 'a')) \g /dev/null
select lab.ok('F05', 'CORRIGIR e depois APROVADO, ambos autênticos: vale o mais novo', lab.disp('NATIVO')); rollback;
begin; select lab.concluiu('NATIVO', 'CX', 'auditar', lab.parecer('NATIVO', 'CX', 'APROVADO', 'a')), lab.concluiu('NATIVO', 'DX', 'auditar', lab.parecer('NATIVO', 'DX', 'CORRIGIR', 'a')) \g /dev/null
select lab.ok('F06', 'APROVADO e depois CORRIGIR: a dispensa cai', not lab.disp('NATIVO')); rollback;
begin; select lab.refez('NATIVO', 'BX', lab.parecer('NATIVO', 'BX', 'CORRIGIR', 'a'), 'd3-hml') \g /dev/null
select lab.ok('F07', 'o auditor muda o próprio parecer para CORRIGIR: a dispensa cai', not lab.disp('NATIVO')); rollback;
begin; select lab.concluiu('NATIVO', 'CX', 'executar', lab.entrega('b')) \g /dev/null
select lab.ok('F08', 'entrega nova efetiva: a dispensa cai na hora', not lab.disp('NATIVO'));
select lab.concluiu('NATIVO', 'DX', 'auditar', lab.parecer('NATIVO', 'DX', 'APROVADO', 'a')), lab.voltas(1) \g /dev/null
select lab.ok('F09', 'reaprovar a entrega ANTIGA não cobre a nova: segue a cobrança', not lab.disp('NATIVO') and lab.sofreu('NATIVO') = '0/0/1/1'); rollback;
begin; create or replace function public.pts_central_d4(op text, p jsonb) returns jsonb language sql stable as $f$ select '{"status":503}'::jsonb $f$; select lab.concluiu('NATIVO', 'CX', 'auditar', lab.parecer('NATIVO', 'CX', 'CORRIGIR', 'a')) \g /dev/null
select lab.ok('F10', 'Central sem resposta sobre a assinatura de um CORRIGIR: na dúvida, a dispensa cai', not lab.disp('NATIVO')); rollback;
begin; select lab.concluiu('NATIVO', 'CX', 'auditar', lab.parecer('NATIVO', 'CX', 'CORRIGIR', 'a')), lab.voltas(1), lab.concluiu('NATIVO', 'DX', 'auditar', lab.parecer('NATIVO', 'DX', 'APROVADO', 'a')) \g /dev/null
select lab.ok('F11', 'item já reaberto pela cobrança: aprovar depois não o apaga nem finge atendimento', not lab.disp('NATIVO') and lab.sofreu('NATIVO') ~ '/1/1$'); rollback;
select lab.ok('F12', 'nada fingido: sem teste, decisão ou evento novo depois das rodadas', lab.est('NATIVO') = 'executada:6' and lab.cadeia('NATIVO') and not exists (select 1 from pts_hml.decisoes where tarefa = lab.tk('NATIVO')) and (select ultimo_teste is null and evidencias = 0 from pts_hml.tarefas where id = lab.tk('NATIVO')));
