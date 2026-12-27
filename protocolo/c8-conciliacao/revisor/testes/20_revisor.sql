-- Uma linha por teste. O que muda dados roda em transação desfeita. "replica" planta adulteração por baixo dos gatilhos.
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
select lab.vivo(), lab.focar('NATIVO', 'a'), lab.focar('SEMAUD', 'e'), lab.focar('NEGADO', 'b'), lab.focar('FORANT', 'e') \g /dev/null
select lab.ok('N01', 'revisor ligado, conclusão sem auditoria: recusa e nada muda', lab.recusa('SEMAUD', 'não é uma auditoria concluída') and not lab.disp('SEMAUD'));
select lab.ok('N02', 'revisor ligado, parecer CORRIGIR: recusa', lab.recusa('NEGADO', 'pede correção') and not lab.disp('NEGADO'));
select lab.ok('N03', 'revisor ligado, parecer fora do ciclo nativo: recusa', lab.recusa('FORANT', 'não liga a auditoria'));
begin; insert into estudio_joana.eventos values ('P-NATIVO', 2, 'solicitante', 'mensagem_solicitante', 'pare tudo'); insert into joana_memoria.intencao_leituras values ('P-NATIVO', 2, 'veto');
select lab.ok('N04', 'revisor ligado, veto do titular: recusa', lab.recusa('NATIVO', 'segurou o pedido')); rollback;
begin; delete from lab.assinado; select lab.ok('N05', 'revisor ligado, parecer sem assinatura: recusa', lab.recusa('NATIVO', 'canal assinado')); rollback;
begin; delete from pts_hml.config where chave = 'c8_focal'; select lab.ligar() \g /dev/null
select lab.ok('N06', 'só com a chave geral e o revisor ligado: recusa sem aceite, como antes', lab.recusa('NATIVO', 'acionar o agente automático desenvolvedor-3, revisor-auto')); rollback;
begin; create or replace function pts_hml.c8_dispensa(p_tarefa text) returns boolean language sql stable as 'select false';
\set ON_ERROR_STOP 0
select lab.gr('NATIVO') \g /dev/null
\set erro :SQLSTATE
\set ON_ERROR_STOP 1
rollback;
select lab.ok('N07', 'dispensa que não se confirma: erro, e nada fica gravado', :'erro' = 'C8F01' and lab.est('NATIVO') = 'atribuida:4' and lab.itens('NATIVO') = 'dev1-claude:executar:aberto');
begin; select lab.gr('NATIVO', true) \g /dev/null
select lab.voltas(1) \g /dev/null
select lab.ok('N08', 'com aceite explícito: os itens ficam abertos e o revisor é acionado, como antes', not lab.disp('NATIVO') and lab.sofreu('NATIVO') ~ '^1/1/'); rollback;
-- caso positivo, com revisor e auditor automáticos LIGADOS
select lab.gr('NATIVO') as g \gset
select lab.ok('P01', 'prova focal válida: grava executada com o revisor ligado, sem aceite; os itens nascem retidos', :'g'::jsonb->>'status' = '201' and lab.est('NATIVO') = 'executada:6' and lab.cadeia('NATIVO') and lab.itens('NATIVO') = 'dev1-claude:executar:aberto,revisor-auto:auditar:retido,desenvolvedor-3:informar:retido' and lab.disp('NATIVO'));
select (select md5(string_agg(e::text, '' order by tarefa, seq)) from pts_hml.eventos e) as ev \gset
select lab.voltas(4) \g /dev/null
select lab.ok('P02', '4 voltas de motor e vigia com os prazos vencidos: 0 acionamento, 0 reabertura, 0 aviso', lab.sofreu('NATIVO') = '0/0/0/0' and (select situacao from pts_hml.agentes where id = 'revisor-auto') = 'disponivel');
select lab.ok('P03', 'nada fingido: sem teste, evidência, em_teste, aprovação ou decisão; a cadeia não ganhou evento', lab.est('NATIVO') = 'executada:6' and not exists (select 1 from pts_hml.decisoes where tarefa = lab.tk('NATIVO')) and (select ultimo_teste is null and evidencias = 0 from pts_hml.tarefas where id = lab.tk('NATIVO'))
  and (select md5(string_agg(e::text, '' order by tarefa, seq)) from pts_hml.eventos e) = :'ev');
select lab.itens('NATIVO') as it \gset
select lab.ok('P04', 'repetir: nada a conciliar, nenhum item novo', lab.nada('NATIVO') and lab.nada('NATIVO') and lab.itens('NATIVO') = :'it');
begin; delete from pts_hml.config where chave = 'c8_focal'; select lab.voltas(2) \g /dev/null
select lab.ok('P05', 'autorização retirada ou vencida depois: a dispensa fica', lab.sofreu('NATIVO') = '0/0/0/0'); rollback;
begin; insert into estudio_joana.eventos values ('P-NATIVO', 2, 'solicitante', 'mensagem_solicitante', 'pare tudo'); insert into joana_memoria.intencao_leituras values ('P-NATIVO', 2, 'veto'); select lab.voltas(2) \g /dev/null
select lab.ok('P06', 'veto do titular depois de gravado: não acorda o revisor', lab.sofreu('NATIVO') = '0/0/0/0'); rollback;
begin; select lab.ordem('NATIVO', 'DX', 'auditar', 'desenvolvedor-3') \g /dev/null
select pts_hml._fase(o.id, o.para, 'cancelada', 'x', null, 'renato.couto') from pts_hml.ordens o where o.ordem_id = lab.cod('NATIVO', 'DX') \g /dev/null
select lab.ok('P07', 'auditoria nova já cancelada: a dispensa fica', lab.disp('NATIVO')); rollback;
-- a prova deixou de valer: volta a cobrança de antes
begin; select lab.ordem('NATIVO', 'DX', 'auditar', 'desenvolvedor-3') \g /dev/null
select lab.voltas(1) \g /dev/null
select lab.ok('Q01', 'auditoria mais nova: a dispensa cai, e motor e vigia cobram como antes', not lab.disp('NATIVO') and lab.sofreu('NATIVO') = '0/0/1/1'); rollback;
begin; select lab.ordem('NATIVO', 'CX') \g /dev/null
select lab.ok('Q02', 'ordem de execução mais nova: a dispensa cai', not lab.disp('NATIVO')); rollback;
begin; select pts_hml._fase(o.id, o.para, 'conclusao', lab.parecer('NATIVO', 'BX', 'CORRIGIR', 'a'), null, 'd3-hml') from pts_hml.ordens o where o.ordem_id = lab.cod('NATIVO', 'BX') \g /dev/null
select lab.ok('Q03', 'o auditor mudou o parecer: a dispensa cai', not lab.disp('NATIVO')); rollback;
begin; select pts_hml._fase(o.id, o.para, 'conclusao', lab.entrega('a'), null, 'dev1-claude') from pts_hml.ordens o where o.ordem_id = lab.cod('NATIVO', 'AX') \g /dev/null
select lab.ok('Q04', 'conclusão refeita: a dispensa cai', not lab.disp('NATIVO')); rollback;
begin; set local session_replication_role = replica; update pts_hml.ordem_atividade set detalhe = detalhe || ' ' where id = lab.fid('NATIVO', 'BX'); set local session_replication_role = origin; select lab.ok('Q05', 'parecer adulterado por baixo: a dispensa cai', not lab.disp('NATIVO')); rollback;
begin; set local session_replication_role = replica; update pts_hml.ordem_atividade set detalhe = detalhe || ' ' where id = lab.fid('NATIVO', 'AX'); set local session_replication_role = origin; select lab.ok('Q06', 'entrega adulterada por baixo: a dispensa cai', not lab.disp('NATIVO')); rollback;
begin; set local session_replication_role = replica; update pts_hml.eventos set dados = jsonb_set(dados, '{obs}', '"feito"') where tarefa = lab.tk('NATIVO') and seq = 6; set local session_replication_role = origin; select lab.ok('Q07', 'evento que não cita as duas fases: a dispensa cai', not lab.disp('NATIVO')); rollback;
begin; insert into pts_hml.caixa (agente, tarefa, motivo, dados) values ('revisor-auto', lab.tk('NATIVO'), 'auditar', '{"reentrega_decisao":1}'); select lab.voltas(1) \g /dev/null
select lab.ok('Q08', 'item reaberto por decisão humana: o revisor é acionado uma vez e cobrado, como antes', lab.sofreu('NATIVO') ~ '^1/' and not lab.disp('NATIVO')); rollback;
begin; select lab.ev('NATIVO', 'revisor-auto', 'revisor-auto', '{"tipo":"estado","estado":"em_teste"}') \g /dev/null
select lab.ok('Q09', 'o revisor assumiu (em_teste): a dispensa acaba', not lab.disp('NATIVO')); rollback;
begin; set local session_replication_role = replica; update pts_hml.tarefas set estado = 'cancelada' where id = lab.tk('NATIVO'); set local session_replication_role = origin; select lab.ok('Q10', 'tarefa fora de executada, mesmo sem evento novo: a dispensa acaba', not lab.disp('NATIVO')); rollback;
begin; set local session_replication_role = replica; update pts_hml.caixa set encerrado = regexp_replace(encerrado, 'sha256 [0-9a-f]{64}', 'sha256 ' || repeat('0', 64)) where tarefa = lab.tk('NATIVO') and agente = 'revisor-auto'; set local session_replication_role = origin; select lab.ok('Q11', 'etiqueta com hash que não é o do parecer: a dispensa cai', not lab.disp('NATIVO')); rollback;
-- quem não tem a prova não consegue a dispensa
begin; select lab.tarefa('FORJAO') \g /dev/null
select lab.entregou('FORJAO', (select dados->>'obs' from pts_hml.eventos where tarefa = lab.tk('NATIVO') and seq = 6)) \g /dev/null
select lab.voltas(2) \g /dev/null
select lab.ok('X01', 'executor copia o texto do evento numa tarefa comum: não dispensa, o revisor é acionado', not lab.disp('FORJAO') and lab.sofreu('FORJAO') ~ '^2/'); rollback;
begin; select lab.tarefa('FORJAO') \g /dev/null
select lab.entregou('FORJAO', (select dados->>'obs' from pts_hml.eventos where tarefa = lab.tk('NATIVO') and seq = 6)) \g /dev/null
update pts_hml.caixa set recebido_em = now(), encerrado = (select encerrado from pts_hml.caixa where tarefa = lab.tk('NATIVO') and agente = 'revisor-auto') where tarefa = lab.tk('FORJAO') and agente = 'revisor-auto';
select lab.ok('X02', 'texto e etiqueta de OUTRA tarefa: não dispensa', not lab.disp('FORJAO')); rollback;
\set ON_ERROR_STOP 0
begin; update pts_hml.caixa set encerrado = 'x' where tarefa = lab.tk('NATIVO') and agente = 'revisor-auto';
\set erro :SQLSTATE
\set ON_ERROR_STOP 1
rollback; select lab.ok('X03', 'a etiqueta do item retido é imutável', :'erro' = '42501');
begin; alter table pts_hml.ordem_atividade rename to zz; select lab.voltas(1) \g /dev/null
select lab.ok('X04', 'defeito dentro da dispensa: motor e vigia seguem de pé e cobram como antes', lab.sofreu('NATIVO') = '0/0/1/1'); rollback;
select lab.ok('X05', 'ninguém ganhou permissão de executar', not exists (select 1 from unnest(array['anon', 'authenticated', 'service_role']) u where has_function_privilege(u, 'pts_hml.c8_dispensa(text)', 'execute')));
