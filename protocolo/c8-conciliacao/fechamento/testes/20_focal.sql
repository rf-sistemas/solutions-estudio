-- Uma linha por teste. O que estraga dados roda em transação desfeita; "replica" planta a adulteração por baixo dos gatilhos.
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
-- a divergência, como no caso real
select lab.ok('L01', 'divergência reproduzida: Central concluída, auditoria APROVADO, retorno encerrado/apto e tarefa atribuída no seq 4', lab.est('NATIVO') = 'atribuida:4' and (select string_agg(estado, ',' order by id) from pts_hml.ordens where tarefa = lab.tk('NATIVO')) = 'concluida,concluida'
  and (select estado || decisao || codigo from joana_memoria.retornos where ordem_codigo = lab.cod('NATIVO', 'BX')) = 'encerradoconcluirapto' and pts_hml.diagnostico_central_pts(null, lab.tk('NATIVO'))->'por_codigo' = '{"conclusao_sem_transicao": 1}');
select lab.ok('L02', 'recém-instalado: desligado para todas', lab.gr('NATIVO')->>'status' = '409' and lab.gr('PIL02X')->>'status' = '409' and lab.est('NATIVO') = 'atribuida:4');
begin read only; select lab.ok('L03', 'preflight antes de qualquer chave: a prova sai em transação só leitura', lab.prova('NATIVO', 'a') = 'APROVADO' and not exists (select 1 from pts_hml.config where chave like 'c8%')); rollback;
select lab.ok('L04', 'preflight com commit ou repositório que não é o da entrega: recusa', lab.prova('NATIVO', 'b') ~ 'não é a autorizada' and lab.prova('NATIVO', 'a', '{"repo":"rf-sistemas/solutions-tests"}') ~ 'não é a autorizada');
begin; set local session_replication_role = replica; update pts_hml.ordens set estado = 'em_execucao' where ordem_id = lab.cod('NATIVO', 'AX'); set local session_replication_role = origin; select lab.ok('L05', 'preflight com a execução ainda aberta: recusa', lab.prova('NATIVO', 'a') ~ 'não é uma execução concluída'); rollback;
-- autorização com defeito nunca liga, nem com a chave geral ligada
create temp table defeito(n text, m jsonb); insert into defeito values ('vencida', '{"ate":"2026-01-01T00:00:00Z"}'), ('longa demais', jsonb_build_object('ate', to_char(now() + interval '3 days', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))), ('sem prazo', '{"ate":null}'), ('prazo em texto', '{"ate":"amanhã"}'),
  ('commit curto', '{"commit":"aaaaaaa"}'), ('sem auditoria', '{"auditoria":null}'), ('sem ordem', '{"ordem":""}'), ('sem repositório', '{"repo":null}');
begin; select lab.ok('A0' || row_number() over (order by n), 'autorização ' || n || ': desligado, com e sem a chave geral', lab.defeito('NATIVO', m)) from defeito; rollback;
begin; insert into pts_hml.config values ('c8_focal', to_jsonb(lab.tk('NATIVO'))); select lab.ok('A09', 'chave que não é objeto: desligado', lab.gr('NATIVO')->>'status' = '409'); rollback;
-- daqui em diante, autorização certa só para as tarefas listadas
select lab.focar('NATIVO', 'a') \g /dev/null
select lab.ok('F01', 'foco: as outras tarefas seguem desligadas, na função e na regra única', lab.gr('PIL02X')->>'status' = '409' and lab.gr('SIMULT')->>'status' = '409' and pts_hml.d1_fato_estado(lab.tk('PIL02X'), 'executada') = '{}' and pts_hml.d1_fato_estado(lab.tk('NATIVO'), 'executada') ? 'fato' and pts_hml.cfg('c8_estados_central') is null);
begin read only; select lab.ok('F02', 'simulação só leitura: diz o que gravaria e mostra o parecer', r->>'simulacao' = 'true' and jsonb_array_length(r->'gravaria') = 2 and r#>>'{parecer,resultado}' = 'APROVADO' and r#>>'{parecer,homologa}' = 'false' and r->'gravados' = '[]') from pts_hml.c8_conciliar(lab.tk('NATIVO')) r; rollback;
begin; select lab.focar('NATIVO', 'a', '{"commit":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"}') \g /dev/null
select lab.ok('F03', 'autorização de outro commit: recusa', lab.recusa('NATIVO', 'de outra ordem ou commit')); rollback;
begin; select lab.focar('NATIVO', 'a', '{"repo":"rf-sistemas/solutions-tests"}') \g /dev/null
select lab.ok('F04', 'autorização de outro repositório: recusa', lab.recusa('NATIVO', 'é do repositório')); rollback;
begin; select lab.ordem('NATIVO', 'CX'), lab.fase('NATIVO', 'CX', 'recebida'), lab.fase('NATIVO', 'CX', 'conclusao', lab.entrega('f')) \g /dev/null
select lab.ok('F05', 'entrega nova depois do parecer: a autorização antiga não serve', lab.recusa('NATIVO', 'de outra ordem ou commit')); rollback;
-- veto, rejeição e parecer que não prova
select lab.focar('NEGADO', 'b'), lab.focar('NEGAPT', 'b'), lab.focar('OUTROC', 'c'), lab.focar('FORANT', 'e'), lab.focar('SEMAUD', 'e') \g /dev/null
select lab.ok('V01', 'parecer CORRIGIR: recusa', lab.recusa('NEGADO', 'pede correção'));
select lab.ok('V02', 'CORRIGIR com o retorno marcado apto: vale o parecer, recusa', lab.recusa('NEGAPT', 'pede correção'));
select lab.ok('V03', 'APROVADO de outro commit: recusa', lab.recusa('OUTROC', 'é do commit ddddddd'));
select lab.ok('V04', 'APROVADO fora do ciclo nativo: recusa', lab.recusa('FORANT', 'não liga a auditoria'));
select lab.ok('V05', 'conclusão sem auditoria: recusa', lab.recusa('SEMAUD', 'não é uma auditoria concluída'));
begin; select lab.ordem('NATIVO', 'DX', 'auditar', 'desenvolvedor-3') \g /dev/null
select lab.ok('V06', 'auditoria mais nova em aberto: recusa', lab.recusa('NATIVO', 'há auditoria mais nova')); rollback;
begin; delete from lab.assinado where codigo = lab.cod('NATIVO', 'BX'); select lab.ok('V07', 'parecer sem assinatura válida: recusa', lab.recusa('NATIVO', 'canal assinado')); rollback;
begin; insert into estudio_joana.eventos values ('P-NATIVO', 2, 'solicitante', 'mensagem_solicitante', 'pare tudo'); select lab.ok('V08', 'mensagem do titular por ler: recusa', lab.recusa('NATIVO', 'ainda não lida'));
insert into joana_memoria.intencao_leituras values ('P-NATIVO', 2, 'veto'); select lab.ok('V09', 'veto do titular: recusa', lab.recusa('NATIVO', 'segurou o pedido (mensagem 2)'));
insert into estudio_joana.eventos values ('P-NATIVO', 3, 'solicitante', 'mensagem_solicitante', 'prossiga com a mensagem 1'); insert into joana_memoria.intencao_leituras values ('P-NATIVO', 3, 'nenhum'); select lab.ok('V10', '"prossiga" posterior libera', pts_hml.c8_conciliar(lab.tk('NATIVO'))->>'simulacao' = 'true'); rollback;
begin; insert into estudio_joana.eventos values ('P-NATIVO', 2, 'solicitante', 'mensagem_solicitante', 'desisti'); insert into joana_memoria.intencao_leituras values ('P-NATIVO', 2, 'desistencia'); select lab.ok('V11', 'desistência do titular: recusa', lab.recusa('NATIVO', 'segurou o pedido')); rollback;
begin; update joana_memoria.intencoes set suspensa_msg = 1, suspensa_em = now(), suspensa_por = 'duvida' where tarefa = lab.tk('NATIVO'); select lab.ok('V12', 'pedido suspenso: recusa', lab.recusa('NATIVO', 'segurou o pedido')); rollback;
begin; update joana_memoria.intencoes set estado = 'cancelada' where tarefa = lab.tk('NATIVO'); select lab.ok('V13', 'pedido cancelado: recusa', lab.recusa('NATIVO', 'cancelou')); rollback;
begin; set local session_replication_role = replica; update joana_memoria.retornos set estado = 'aguardando' where ordem_codigo = lab.cod('NATIVO', 'BX'); set local session_replication_role = origin; select lab.ok('V14', 'retorno nativo ainda aberto: recusa', lab.recusa('NATIVO', 'não está encerrado como apto: aguardando')); rollback;
begin; set local session_replication_role = replica; update joana_memoria.retornos set codigo = 'parecer_superado', decisao = 'nada' where ordem_codigo = lab.cod('NATIVO', 'BX'); set local session_replication_role = origin; select lab.ok('V15', 'retorno encerrado por outro motivo: recusa', lab.recusa('NATIVO', 'não está encerrado como apto: encerrado/nada')); rollback;
begin; update joana_memoria.retorno_ordens set commit_alvo = repeat('9', 40) where ordem_id = lab.cod('NATIVO', 'BX'); select lab.ok('V16', 'auditoria emitida para outro commit: recusa', lab.recusa('NATIVO', 'não liga a auditoria')); rollback;
begin; update joana_memoria.retorno_ordens set atividade = lab.fid('SIMULT', 'AX') where ordem_id = lab.cod('NATIVO', 'BX'); select lab.ok('V17', 'auditoria nascida de outra conclusão: recusa', lab.recusa('NATIVO', 'não liga a auditoria')); rollback;
begin; set local session_replication_role = replica; update joana_memoria.intencoes set tarefa = lab.tk('OUTRAX') where tarefa = lab.tk('NATIVO'); set local session_replication_role = origin; select lab.ok('V18', 'pedido do titular de outra tarefa: recusa', lab.recusa('NATIVO', 'não é desta tarefa')); rollback;
-- autenticidade da auditoria
begin; set local session_replication_role = replica; update pts_hml.ordem_atividade set detalhe = detalhe || ' ' where id = lab.fid('NATIVO', 'BX'); set local session_replication_role = origin; select lab.ok('T01', 'parecer adulterado por baixo: a cadeia acusa', lab.recusa('NATIVO', 'a cadeia de fases da ordem ORD-20260101-NATIVOBX')); rollback;
begin; set local session_replication_role = replica; update pts_hml.ordens set texto = 'outro' where ordem_id = lab.cod('NATIVO', 'BX'); set local session_replication_role = origin; select lab.ok('T02', 'ordem de auditoria adulterada: o selo acusa', lab.recusa('NATIVO', 'o selo da ordem ORD-20260101-NATIVOBX')); rollback;
begin; update pts_hml.config set valor = '"desenvolvedor-2"' where chave = 'agente_auditoria'; select lab.ok('T03', 'auditor que não é o independente da configuração: recusa', lab.recusa('NATIVO', 'não é o auditor independente')); rollback;
begin; select lab.ordem('NATIVO', 'EX', 'executar', 'desenvolvedor-3') \g /dev/null
select lab.ok('T04', 'auditor que também recebeu execução na tarefa: a prova recusa', lab.prova('NATIVO', 'a') ~ 'participou da execução'); rollback;
begin; update pts_hml.emissores set agentes = array_append(agentes, 'dev1-claude') where id = 'd3-hml'; select lab.ok('T05', 'parecer gravado por emissor que também fala pelo executor: recusa', lab.recusa('NATIVO', 'não foi gravado pelo próprio auditor')); rollback;
begin; select pts_hml._fase(o.id, o.para, 'conclusao', lab.parecer('NATIVO', 'BX', 'CORRIGIR', 'a'), null, 'd3-hml') from pts_hml.ordens o where o.ordem_id = lab.cod('NATIVO', 'BX') \g /dev/null
select lab.ok('T06', 'o auditor mudou o parecer depois: vale o último', lab.recusa('NATIVO', 'pede correção')); rollback;
begin; select pts_hml._fase(o.id, o.para, 'conclusao', lab.parecer('NATIVO', 'BX', 'APROVADO', 'a') || ' PARECER: x', null, 'd3-hml') from pts_hml.ordens o where o.ordem_id = lab.cod('NATIVO', 'BX') \g /dev/null
select lab.ok('T07', 'dois cabeçalhos no mesmo parecer: recusa', lab.recusa('NATIVO', 'um único cabeçalho')); rollback;
begin; select pts_hml._fase(o.id, o.para, 'conclusao', lab.entrega('a'), null, 'dev1-claude') from pts_hml.ordens o where o.ordem_id = lab.cod('NATIVO', 'AX') \g /dev/null
select lab.ok('T08', 'conclusão refeita depois do parecer: recusa', lab.recusa('NATIVO', 'anterior à última entrega')); rollback;
begin; drop function public.pts_central_d4(text, jsonb); select lab.ok('T09', 'banco sem conferência de assinatura: recusa', lab.recusa('NATIVO', 'não confere a assinatura')); rollback;
begin; alter table joana_memoria.retorno_ordens rename to z; select lab.ok('T10', 'banco sem o retorno nativo: recusa', lab.recusa('NATIVO', 'não está instalado')); rollback;
-- travas antigas seguem valendo com a autorização
begin; set local session_replication_role = replica; update pts_hml.tarefas set bloqueio = 'limite_custo' where id = lab.tk('NATIVO'); set local session_replication_role = origin; select lab.ok('T11', 'tarefa travada: recusa', lab.recusa('NATIVO', 'tarefa travada')); rollback;
select lab.focar('REVISO', 'a') \g /dev/null
begin; update pts_hml.agentes set ativo = true where id = 'revisor-auto'; select lab.ok('T12', 'revisor automático ligado: recusa sem aceite', lab.recusa('REVISO', 'acionar o agente automático revisor-auto')); rollback;
-- a reconciliação
select lab.efeitos() as antes, (select count(*) from joana_memoria.retornos) as rn0, (select md5(string_agg(t::text, '' order by id)) from pts_hml.tarefas t where id <> lab.tk('NATIVO')) as outras \gset
select lab.gr('NATIVO') as g \gset
select lab.ok('R01', 'tarefa elegível: atribuída → executada, dois eventos, cadeia íntegra', :'g'::jsonb->>'status' = '201' and lab.est('NATIVO') = 'executada:6' and lab.cadeia('NATIVO') and lab.tipos('NATIVO') = 'estado=criada,estado=atribuida,nota,nota,estado=em_execucao,estado=executada');
select lab.ok('R02', 'o evento cita entrega e parecer pela linha gravada na Central e diz que não homologa', strpos(v.dados->>'obs', 'commit ' || repeat('a', 40)) > 0 and strpos(v.dados->>'obs', 'parecer APROVADO de desenvolvedor-3 na ordem ORD-20260101-NATIVOBX, fase ' || a.id || ' sha256 ' || a.hash) > 0
  and v.dados->>'obs' ~ 'não homologa$') from pts_hml.eventos v, pts_hml.ordem_atividade a where v.tarefa = lab.tk('NATIVO') and v.seq = 6 and a.id = lab.fid('NATIVO', 'BX');
select lab.ok('R03', 'aprovação em laboratório não vira teste, evidência, em_teste, aprovação nem decisão', not exists (select 1 from pts_hml.eventos where tarefa = lab.tk('NATIVO') and (tipo in ('teste', 'evidencia') or dados->>'estado' in ('em_teste', 'aguardando_aprovacao', 'aprovada', 'publicada'))) and not exists (select 1 from pts_hml.decisoes where tarefa = lab.tk('NATIVO')));
select lab.ok('R04', 'nenhuma ordem, fase, acionamento, aviso, retorno ou configuração nasce; as outras tarefas não mudam', lab.efeitos() = :'antes' and (select count(*) from joana_memoria.retornos) = :rn0 and (select md5(string_agg(t::text, '' order by id)) from pts_hml.tarefas t where id <> lab.tk('NATIVO')) = :'outras');
select lab.ok('R05', 'os itens de caixa que a gravação abriu ficam retidos', lab.itens('NATIVO') = 'dev1-claude:executar:aberto,revisor-auto:auditar:retido,desenvolvedor-3:informar:retido');
select lab.ok('R06', 'repetir não duplica, e a divergência some do diagnóstico', lab.nada('NATIVO') and lab.nada('NATIVO') and lab.est('NATIVO') = 'executada:6' and pts_hml.diagnostico_central_pts(null, lab.tk('NATIVO'))->'por_codigo' = '{}');
begin; update pts_hml.config set valor = valor - lab.tk('NATIVO') where chave = 'c8_focal'; select lab.ok('R07', 'autorização retirada: desligado de novo; o estado fica', lab.gr('NATIVO')->>'status' = '409' and lab.est('NATIVO') = 'executada:6'); rollback;
-- falha no meio
select lab.focar('FALHAM', 'a') \g /dev/null
alter function pts_hml.registrar_evento(text, text, int, text, timestamptz, jsonb, text) rename to registrar_real;
create function pts_hml.registrar_evento(a text, b text, c int, d text, e timestamptz, f jsonb, g text) returns jsonb language sql as $$ select case when f->>'estado' = 'executada' then '{"status":503,"erro":"falha plantada"}' else pts_hml.registrar_real(a, b, c, d, e, f, g) end $$;
\set ON_ERROR_STOP 0
select lab.gr('FALHAM') \g /dev/null
\set ON_ERROR_STOP 1
select lab.ok('R08', 'falha no segundo passo: nada fica gravado', :'SQLSTATE' = 'C8F01' and lab.est('FALHAM') = 'atribuida:2' and lab.cadeia('FALHAM'));
drop function pts_hml.registrar_evento(text, text, int, text, timestamptz, jsonb, text); alter function pts_hml.registrar_real(text, text, int, text, timestamptz, jsonb, text) rename to registrar_evento;
select lab.ok('R09', 'passada a falha, a mesma chamada completa', lab.gr('FALHAM')->>'status' = '201' and lab.est('FALHAM') = 'executada:4');
-- regra antiga e permissões
begin; select lab.ligar() \g /dev/null
select lab.ok('G01', 'com a chave geral e sem autorização focal: a regra de antes, sem exigir parecer e com o texto de antes', r->>'status' = '201' and not (r ? 'focal') and r#>>'{gravados,1,obs}' !~ 'parecer') from lab.gr('GERALX') r; rollback;
select lab.ok('G02', 'ninguém ganhou permissão de executar', not exists (select 1 from unnest(array['anon', 'authenticated', 'service_role']) u, unnest(array['pts_hml.c8_foco(text)', 'pts_hml.c8_parecer(text,jsonb)', 'pts_hml.c8_conciliar(text,boolean,boolean)', 'pts_hml.d1_fato_estado(text,text)']) f where has_function_privilege(u, f, 'execute')));
