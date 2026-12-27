-- Uma linha por teste. O que muda dados roda em transação desfeita. "replica" planta adulteração por baixo dos gatilhos.
-- Dentro de uma transação now() não anda: "prazo 0" faz as vezes de "passou o prazo do fato recente".
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
select lab.vivo(), lab.focar('NATIVO', 'a') \g /dev/null
select lab.gr('NATIVO') \g /dev/null
delete from pts_hml.config where chave = 'c8_focal';
-- rodada nova
begin; select lab.ok('A01', 'sem rodada nova: vale a entrega original', lab.sit('NATIVO') = 'original_aprovada:a');
select lab.ordem('NATIVO', 'CX') \g /dev/null
select lab.ok('A02', 'ordem nova só emitida: nada muda', lab.sit('NATIVO') = 'original_aprovada:a'); rollback;
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.voltas(2) \g /dev/null
select lab.ok('A03', 'entrega nova, ainda sem auditoria: em curso, ninguém é cobrado', lab.sit('NATIVO') = 'em_curso:b' and lab.sofreu('NATIVO') = '0/0/0/0');
select lab.prazo('0'), lab.ordem('NATIVO', 'DX', 'auditar', 'desenvolvedor-3'), lab.voltas(2) \g /dev/null
select lab.ok('A04', 'passado o prazo, a auditoria viva sustenta', lab.sit('NATIVO') = 'em_curso:b' and lab.sofreu('NATIVO') = '0/0/0/0');
select pts_hml._fase(o.id, o.para, f, lab.parecer('NATIVO', 'DX', 'APROVADO', 'b'), null, 'd3-hml') from pts_hml.ordens o, unnest(array['recebida', 'conclusao']) f where o.ordem_id = lab.cod('NATIVO', 'DX') \g /dev/null
insert into lab.assinado values (lab.cod('NATIVO', 'DX')); select lab.voltas(3) \g /dev/null
select lab.ok('A05', 'entrega nova APROVADA: a dispensa vale para ela, sem devolução e sem autorização nova', lab.sit('NATIVO') = 'nova_aprovada:b' and lab.sofreu('NATIVO') = '0/0/0/0' and lab.est('NATIVO') = 'executada:6' and lab.cadeia('NATIVO'));
select lab.nova('NATIVO', 'EX', 'c'), lab.aprova('NATIVO', 'FX', 'c'), lab.voltas(2) \g /dev/null
select lab.ok('A06', 'terceira entrega, também aprovada: continua', lab.sit('NATIVO') = 'nova_aprovada:c' and lab.sofreu('NATIVO') = '0/0/0/0'); rollback;
begin; select lab.prazo('0'), lab.ordem('NATIVO', 'CX', 'auditar', 'desenvolvedor-3') \g /dev/null
select pts_hml._fase(o.id, o.para, f, lab.parecer('NATIVO', 'CX', 'CORRIGIR', 'a'), null, 'd3-hml') from pts_hml.ordens o, unnest(array['recebida', 'conclusao']) f where o.ordem_id = lab.cod('NATIVO', 'CX') \g /dev/null
insert into lab.assinado values (lab.cod('NATIVO', 'CX')); select lab.ok('A07', 'CORRIGIR sem correção em curso: a dispensa cai', lab.sit('NATIVO') = 'correcao_pedida:a' and not lab.disp('NATIVO'));
select lab.ordem('NATIVO', 'DX'), lab.voltas(2) \g /dev/null
select lab.ok('A08', 'com a ordem de correção viva: em curso, ninguém é cobrado', lab.sit('NATIVO') = 'em_curso:a' and lab.sofreu('NATIVO') = '0/0/0/0');
select pts_hml._fase(o.id, o.para, f, lab.entrega('b'), null, 'dev1-claude') from pts_hml.ordens o, unnest(array['recebida', 'conclusao']) f where o.ordem_id = lab.cod('NATIVO', 'DX') \g /dev/null
select lab.aprova('NATIVO', 'EX', 'b'), lab.voltas(3) \g /dev/null
select lab.ok('A09', 'CORRIGIR → entrega nova → APROVADO: dispensada, e em nenhum momento o revisor foi acionado', lab.sit('NATIVO') = 'nova_aprovada:b' and lab.sofreu('NATIVO') = '0/0/0/0' and lab.est('NATIVO') = 'executada:6'); rollback;
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.corrige('NATIVO', 'DX', 'b'), lab.nova('NATIVO', 'EX', 'c'), lab.aprova('NATIVO', 'FX', 'c'), lab.prazo('0'), lab.voltas(2) \g /dev/null
select lab.ok('A10', 'a rodada nova também foi corrigida antes de aprovar: vale a última', lab.sit('NATIVO') = 'nova_aprovada:c' and lab.sofreu('NATIVO') = '0/0/0/0'); rollback;
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b'), lab.aprova('NATIVO', 'EX', 'b'), lab.ordem('NATIVO', 'GX', 'auditar', 'desenvolvedor-3'), lab.prazo('0') \g /dev/null
select lab.ok('A11', 'reaprovar a nova, ou só emitir outra auditoria: continua', lab.sit('NATIVO') = 'nova_aprovada:b'); rollback;
-- expiração
begin; select lab.prazo('0'), lab.nova('NATIVO', 'CX', 'b') \g /dev/null
select lab.ok('E01', 'entrega nova parada além do prazo: a dispensa cai', lab.sit('NATIVO') = 'nova_sem_parecer:b');
select lab.ordem('NATIVO', 'DX', 'auditar', 'desenvolvedor-3'), lab.vence('NATIVO', 'DX'), lab.voltas(1) \g /dev/null
select lab.ok('E02', 'auditoria vencida: cai, e motor e vigia cobram como antes', not lab.disp('NATIVO') and lab.sofreu('NATIVO') = '0/0/1/1'); rollback;
begin; select lab.prazo('0'), lab.nova('NATIVO', 'CX', 'b'), lab.ordem('NATIVO', 'DX', 'auditar', 'desenvolvedor-3') \g /dev/null
select pts_hml._fase(o.id, o.para, 'impedimento', 'x', null, 'd3-hml') from pts_hml.ordens o where o.ordem_id = lab.cod('NATIVO', 'DX') \g /dev/null
select lab.ok('E03', 'auditoria impedida: cai', not lab.disp('NATIVO')); rollback;
begin; select lab.prazo('0'), lab.corrige('NATIVO', 'CX', 'a'), lab.ordem('NATIVO', 'DX'), lab.vence('NATIVO', 'DX') \g /dev/null
select lab.ok('E04', 'correção vencida: cai', lab.sit('NATIVO') = 'correcao_pedida:a'); rollback;
begin; select lab.prazo('0'), lab.nova('NATIVO', 'CX', 'b'), lab.ordem('NATIVO', 'DX', 'auditar', 'revisor-auto'), lab.ordem('NATIVO', 'EX') \g /dev/null
select lab.ok('E05', 'ordem viva que não é a auditoria do auditor não sustenta', not lab.disp('NATIVO')); rollback;
begin; select lab.prazo('0'), lab.nova('NATIVO', 'CX', 'b'), lab.ordem('NATIVO', 'DX', 'auditar', 'desenvolvedor-3') \g /dev/null
set local session_replication_role = replica; update pts_hml.ordens set selo = repeat('0', 64) where ordem_id = lab.cod('NATIVO', 'DX'); set local session_replication_role = origin;
select lab.ok('E06', 'auditoria viva de selo falso não sustenta', not lab.disp('NATIVO')); rollback;
begin; select lab.prazo('0'), lab.ordem('NATIVO', 'CX', 'auditar', 'desenvolvedor-3'), lab.nova('NATIVO', 'DX', 'b') \g /dev/null
select lab.ok('E07', 'auditoria emitida antes da ordem da entrega nova não é dela: não sustenta', not lab.disp('NATIVO')); rollback;
begin; select lab.prazo('"x"'), lab.nova('NATIVO', 'CX', 'b') \g /dev/null
select lab.ok('E08', 'c8_curso_min com defeito: vale o padrão, sem erro', lab.sit('NATIVO') = 'em_curso:b');
set local session_replication_role = replica; update pts_hml.ordem_atividade set em = now() - interval '61 minutes' where id = lab.fid('NATIVO', 'CX');
update pts_hml.ordem_atividade f set hash = encode(extensions.digest(coalesce(f.hash_anterior, 'PTS-FASE/1') || '|' || f.ordem || '|' || f.agente || '|' || f.fase || '|' || coalesce(f.detalhe, '') || '|' || coalesce(f.sessao, '') || '|' || f.por || '|' || to_char(f.em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'sha256'), 'hex') where id = lab.fid('NATIVO', 'CX');
set local session_replication_role = origin;
select lab.ok('E09', 'com o prazo padrão, 61 minutos depois a entrega parada deixa de sustentar', lab.sit('NATIVO') = 'nova_sem_parecer:b'); rollback;
-- prova falsa ou insuficiente da entrega nova (prazo 0: só a prova sustenta)
select lab.prazo('0') \g /dev/null
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'a') \g /dev/null
select lab.ok('P01', 'APROVADO da entrega ANTIGA não cobre a nova', lab.sit('NATIVO') = 'nova_sem_parecer:b'); rollback;
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.concluiu('NATIVO', 'DX', 'auditar', lab.parecer('NATIVO', 'DX', 'APROVADO', 'b'), false) \g /dev/null
select lab.ok('P02', 'APROVADO não assinado: não vale', not lab.disp('NATIVO')); rollback;
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b') \g /dev/null
create or replace function public.pts_central_d4(op text, p jsonb) returns jsonb language sql stable as $f$ select '{"status":503}'::jsonb $f$;
select lab.ok('P03', 'Central sem resposta sobre a assinatura do APROVADO: não basta', lab.sit('NATIVO') = 'aprovacao_sem_prova:b'); rollback;
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.concluiu('NATIVO', 'DX', 'auditar', lab.parecer('NATIVO', 'DX', 'APROVADO', 'b'), por => 'dev1-claude') \g /dev/null
select lab.ok('P04', 'APROVADO gravado pelo executor: não vale', not lab.disp('NATIVO')); rollback;
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.ordem('NATIVO', 'DX', 'auditar', 'revisor-auto') \g /dev/null
select pts_hml._fase(o.id, o.para, 'conclusao', lab.parecer('NATIVO', 'DX', 'APROVADO', 'b'), null, 'revisor-auto') from pts_hml.ordens o where o.ordem_id = lab.cod('NATIVO', 'DX') \g /dev/null
insert into lab.assinado values (lab.cod('NATIVO', 'DX')); select lab.ok('P05', 'APROVADO de quem não é o auditor independente: não vale', not lab.disp('NATIVO')); rollback;
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b') \g /dev/null
set local session_replication_role = replica; update pts_hml.ordem_atividade set detalhe = detalhe || ' ' where id = lab.fid('NATIVO', 'DX'); set local session_replication_role = origin;
select lab.ok('P06', 'APROVADO adulterado por baixo: não vale', not lab.disp('NATIVO')); rollback;
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b') \g /dev/null
set local session_replication_role = replica; update pts_hml.ordens set selo = repeat('0', 64) where ordem_id = lab.cod('NATIVO', 'DX'); set local session_replication_role = origin;
select lab.ok('P07', 'APROVADO em ordem de selo falso: não vale', not lab.disp('NATIVO')); rollback;
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.concluiu('NATIVO', 'DX', 'auditar', lab.parecer('NATIVO', 'DX', 'APROVADO', 'b') || chr(10) || lab.parecer('NATIVO', 'DX', 'CORRIGIR', 'b')) \g /dev/null
select lab.ok('P08', 'dois cabeçalhos PARECER: não vale', not lab.disp('NATIVO')); rollback;
begin; select lab.concluiu('NATIVO', 'CX', 'executar', replace(lab.entrega('b'), 'solutions-estudio', 'solutions-tests')), lab.aprova('NATIVO', 'DX', 'b') \g /dev/null
select lab.ok('P09', 'entrega nova em OUTRO repositório: a autorização original não a cobre', lab.sit('NATIVO') = 'entrega_de_outro_repositorio:b'); rollback;
begin; select lab.ordem('NATIVO', 'CX', 'executar', 'desenvolvedor-3') \g /dev/null
select pts_hml._fase(o.id, o.para, 'conclusao', lab.entrega('b'), null, 'd3-hml') from pts_hml.ordens o where o.ordem_id = lab.cod('NATIVO', 'CX') \g /dev/null
select lab.aprova('NATIVO', 'DX', 'b') \g /dev/null
select lab.ok('P10', 'entrega nova de outro agente: não vale', lab.sit('NATIVO') = 'entrega_de_outro_agente:b');
select lab.nova('NATIVO', 'EX', 'c'), lab.aprova('NATIVO', 'FX', 'c') \g /dev/null
select lab.ok('P11', 'auditor que já executou nesta tarefa: o APROVADO dele não vale', lab.sit('NATIVO') = 'aprovacao_sem_prova:c'); rollback;
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b'), lab.refez('NATIVO', 'CX', 'refeito, sem a linha', 'dev1-claude') \g /dev/null
select lab.ok('P12', 'conclusão refeita sem ENTREGA depois do parecer: não vale', lab.sit('NATIVO') = 'entrega_refeita'); rollback;
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b'), lab.refez('NATIVO', 'CX', lab.entrega('b'), 'dev1-claude') \g /dev/null
select lab.ok('P13', 'conclusão refeita depois do parecer, mesmo commit: precisa de parecer novo', lab.sit('NATIVO') = 'nova_sem_parecer:b'); rollback;
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b'), lab.corrige('NATIVO', 'EX', 'b') \g /dev/null
select lab.ok('P14', 'CORRIGIR depois do APROVADO da entrega nova: cai', lab.sit('NATIVO') = 'correcao_pedida:b'); rollback;
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.concluiu('NATIVO', 'DX', 'auditar', 'APROVADO, tudo certo no commit ' || repeat('b', 40)) \g /dev/null
select lab.ok('P15', 'parecer fora do formato admitido: nem aprova nem corrige', lab.sit('NATIVO') = 'nova_sem_parecer:b'); rollback;
begin; select lab.concluiu('NATIVO', 'CX', 'auditar', 'CORRIGIR: ver itens. commit ' || repeat('a', 40)) \g /dev/null
select lab.ok('P16', 'CORRIGIR fora do formato admitido: o leitor não foi alargado, vale a aprovação original', lab.sit('NATIVO') = 'original_aprovada:a'); rollback;
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b'), lab.concluiu('NATIVO', 'EX', 'auditar', lab.parecer('NATIVO', 'EX', 'CORRIGIR', 'b'), false) \g /dev/null
select lab.ok('P17', 'CORRIGIR não assinado por cima do APROVADO da entrega nova: não derruba', lab.sit('NATIVO') = 'nova_aprovada:b'); rollback;
-- veto do titular
begin; insert into estudio_joana.eventos values ('P-NATIVO', 2, 'solicitante', 'mensagem_solicitante', 'pare tudo'); insert into joana_memoria.intencao_leituras values ('P-NATIVO', 2, 'veto', now() - interval '1 minute'); select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b') \g /dev/null
select lab.ok('V01', 'veto do titular antes do parecer da entrega nova: não dispensa', lab.sit('NATIVO') = 'titular_segurou:b');
insert into estudio_joana.eventos values ('P-NATIVO', 3, 'solicitante', 'mensagem_solicitante', 'prossiga com o pedido da mensagem 1'); insert into joana_memoria.intencao_leituras values ('P-NATIVO', 3, 'nenhum');
select lab.ok('V02', 'o titular mandou prosseguir: volta a valer', lab.sit('NATIVO') = 'nova_aprovada:b'); rollback;
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b') \g /dev/null
insert into estudio_joana.eventos values ('P-NATIVO', 2, 'solicitante', 'mensagem_solicitante', 'pare tudo'); insert into joana_memoria.intencao_leituras values ('P-NATIVO', 2, 'veto', now() + interval '1 minute');
select lab.ok('V03', 'veto depois do parecer: não acorda o revisor, como na entrega original', lab.sit('NATIVO') = 'nova_aprovada:b'); rollback;
begin; update joana_memoria.intencoes set estado = 'cancelada' where tarefa = lab.tk('NATIVO'); select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b') \g /dev/null
select lab.ok('V04', 'pedido cancelado pelo titular: não dispensa', lab.sit('NATIVO') = 'titular_segurou:b'); rollback;
begin; update joana_memoria.intencoes set suspensa_em = now() - interval '1 minute', suspensa_msg = 1, suspensa_por = 'veto' where tarefa = lab.tk('NATIVO'); select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b') \g /dev/null
select lab.ok('V05', 'pedido suspenso antes do parecer: não dispensa', lab.sit('NATIVO') = 'titular_segurou:b'); rollback;
-- registro da rodada na cadeia
begin; select lab.nova('NATIVO', 'CX', 'b') \g /dev/null
select lab.ok('R01', 'sem aprovação: nada a registrar', pts_hml.c8_rodada(lab.tk('NATIVO'), true)->>'gravado' = 'false' and lab.est('NATIVO') = 'executada:6');
select lab.aprova('NATIVO', 'DX', 'b') \g /dev/null
select lab.itens('NATIVO') as it \gset
select lab.ok('R02', 'simular não grava', pts_hml.c8_rodada(lab.tk('NATIVO')) ? 'gravaria' and pts_hml.c8_rodada(lab.tk('NATIVO'), null) ? 'gravaria' and lab.est('NATIVO') = 'executada:6');
select pts_hml.c8_rodada(lab.tk('NATIVO'), true)->>'status' as g \gset
select lab.ok('R03', 'gravar: uma nota do orquestrador com as duas fases; estado, itens, testes e decisões iguais', :'g' = '201' and lab.est('NATIVO') = 'executada:7' and lab.cadeia('NATIVO') and lab.itens('NATIVO') = :'it'
  and (select por = 'orquestrador' and tipo = 'nota' and strpos(dados->>'texto', 'fase ' || lab.fid('NATIVO', 'CX') || ' sha256') > 0 and strpos(dados->>'texto', 'fase ' || lab.fid('NATIVO', 'DX') || ' sha256') > 0 from pts_hml.eventos where tarefa = lab.tk('NATIVO') and seq = 7)
  and (select ultimo_teste is null and evidencias = 0 and tentativas = 0 and reprovacoes_auditoria = 0 from pts_hml.tarefas where id = lab.tk('NATIVO')) and not exists (select 1 from pts_hml.decisoes where tarefa = lab.tk('NATIVO')));
select lab.ok('R04', 'repetir não duplica, e a dispensa continua', pts_hml.c8_rodada(lab.tk('NATIVO'), true)->>'gravado' = 'false' and lab.est('NATIVO') = 'executada:7' and lab.disp('NATIVO')); rollback;
-- caminho geral
select lab.estados() as antes \gset
select lab.ok('G01', 'chave ausente: o passo responde 409 e nada muda', pts_hml.c8_nativos_passo()->>'status' = '409' and lab.estados() = :'antes' and pts_hml.c8_foco(lab.tk('CORREC')) is null and lab.gr('CORREC')->>'status' = '409');
begin; select lab.nativos(l => 'false') \g /dev/null
select lab.ok('G02', 'ligado = false: desligada', pts_hml.c8_nativos_passo()->>'status' = '409' and pts_hml.c8_foco(lab.tk('CORREC')) is null);
select lab.nativos(l => '"true"') \g /dev/null
select lab.ok('G03', 'ligado = "true" em texto: desligada', pts_hml.c8_nativos_passo()->>'status' = '409' and pts_hml.c8_foco(lab.tk('CORREC')) is null);
select lab.nativos(d => 'ontem') \g /dev/null
select lab.ok('G04', 'sem data de início válida: nenhuma tarefa entra', pts_hml.c8_foco(lab.tk('CORREC')) is null and lab.gr('CORREC')->>'status' = '409');
select lab.nativos(d => '2099-01-01T00:00:00Z') \g /dev/null
select lab.ok('G05', 'ciclo anterior ao início: não entra', pts_hml.c8_foco(lab.tk('CORREC')) is null);
select lab.nativos(r => 'rf-sistemas/outro') \g /dev/null
select lab.ok('G06', 'repositório fora da lista: não entra', pts_hml.c8_foco(lab.tk('CORREC')) is null); rollback;
begin; select lab.nativos() \g /dev/null
select lab.ok('G07', 'só entram ciclos nativos encerrados como apto', (select string_agg(right(id, -13), ',' order by id) from pts_hml.tarefas where estado in ('atribuida', 'em_execucao') and pts_hml.c8_foco(id) is not null) = 'CORREC,DUPLAA,DUPLAB,FALHAM,GERALX,NEGAPT,OUTROC,REVISO,SIMULT');
select lab.ok('G08', 'apto na trilha, mas o parecer é CORRIGIR ou de outro commit: c8_parecer recusa', lab.recusa('NEGAPT', 'pede correção') and lab.recusa('OUTROC', 'é do commit'));
select lab.ok('G09', 'sem auditoria, ou fora da nativa: 409', lab.gr('SEMAUD')->>'status' = '409' and lab.gr('FORANT')->>'status' = '409' and lab.gr('PIL02X')->>'status' = '409');
insert into estudio_joana.eventos values ('P-GERALX', 2, 'solicitante', 'mensagem_solicitante', 'pare tudo'); insert into joana_memoria.intencao_leituras values ('P-GERALX', 2, 'veto');
select lab.ok('G10', 'veto do titular segura o caminho geral', lab.recusa('GERALX', 'segurou o pedido'));
select lab.gr('CORREC') as g \gset
select lab.voltas(3) \g /dev/null
select lab.ok('G11', 'CORRIGIR → entrega nova → APROVADO antes de gravar: grava a nova, sem acionar ninguém', :'g'::jsonb->>'status' = '201' and lab.est('CORREC') ~ '^executada:' and lab.cadeia('CORREC') and lab.sit('CORREC') = 'original_aprovada:b' and lab.sofreu('CORREC') = '0/0/0/0');
insert into pts_hml.config values ('c8_focal', jsonb_build_object(lab.tk('REVISO'), '{}'::jsonb)) on conflict (chave) do update set valor = excluded.valor;
select lab.ok('G12', 'tarefa citada em c8_focal com defeito não cai na regra geral', lab.gr('REVISO')->>'status' = '409' and pts_hml.c8_foco(lab.tk('SIMULT')) is not null); rollback;
begin; select lab.nativos() \g /dev/null
insert into pts_hml.config values ('c8_focal', jsonb_build_array(lab.tk('REVISO'))) on conflict (chave) do update set valor = excluded.valor;
select lab.ok('G15', 'c8_focal malformada (lista) que cita a tarefa: também não cai na regra geral', lab.gr('REVISO')->>'status' = '409'); rollback;
begin; select lab.nativos() \g /dev/null
create temp table r on commit drop as select pts_hml.c8_nativos_passo() as g;
select lab.ok('G13', 'um passo trata uma tarefa só; as outras ficam como estavam', (select count(*) from regexp_split_to_table(lab.estados(), ' ') x where strpos(' ' || :'antes' || ' ', ' ' || x || ' ') = 0) = (select case when g->>'status' = '201' then 1 else 0 end from r) and (select (g->>'a_espera')::int = 9 and g->>'status' in ('201', '422') from r)); rollback;
begin; select lab.nova('NATIVO', 'CX', 'b'), lab.aprova('NATIVO', 'DX', 'b'), lab.nativos() \g /dev/null
set local session_replication_role = replica; update pts_hml.tarefas set estado = 'cancelada' where id <> lab.tk('NATIVO'); set local session_replication_role = origin;
select lab.ok('G14', 'o passo também registra a rodada nova aprovada, uma vez', pts_hml.c8_nativos_passo()->>'status' = '201' and lab.est('NATIVO') = 'executada:7' and pts_hml.c8_nativos_passo()->>'motivo' = 'nenhuma tarefa nativa à espera'); rollback;
select lab.ok('Z01', 'nada ficou: WW8YZH (molde) segue executada no seq 6 e dispensada', lab.est('NATIVO') = 'executada:6' and lab.disp('NATIVO') and lab.cadeia('NATIVO') and lab.sofreu('NATIVO') = '0/0/0/0');
