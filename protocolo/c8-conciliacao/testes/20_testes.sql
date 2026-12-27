-- Uma linha por teste. Cada teste que grava usa a sua própria tarefa.
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
-- desligado
select lab.ok('D01', 'recém-instalado: desligado, não grava', r->>'status' = '409' and r->>'falta' ~ 'desligado' and lab.est('PIL02X') = 'atribuida:3') from lab.gr('PIL02X') r;
insert into pts_hml.config values ('c8_estados_central', '"true"');
select lab.ok('D02', 'só o valor true exato liga (o texto "true" não)', lab.gr('PIL02X')->>'status' = '409');
update pts_hml.config set valor = 'true' where chave = 'c8_estados_central';
-- A-4: o repositório
select lab.ok('G01', 'sem repositório autorizado para a ordem: recusa', lab.recusa('PIL02X', 'ORD-20260101-PIL02XA não tem repositório autorizado'));
select lab.autoriza() \g /dev/null
select lab.ok('G02', 'entrega de outro repositório: recusa, dizendo os dois', lab.recusa('REPDIV', 'é do repositório rf-sistemas/solutions-tests, e o autorizado para a ordem ORD-20260101-REPDIVA é rf-sistemas/solutions-estudio'));
begin; update pts_hml.config set valor = valor - lab.cod('PIL02X', 'A') where chave = 'c8_repos_autorizados'; select lab.ok('G03', 'autorização só de outras ordens não serve para esta', lab.recusa('PIL02X', 'não tem repositório autorizado')); rollback;
begin; update pts_hml.config set valor = jsonb_build_object(lab.cod('PIL02X', 'A'), jsonb_build_array('rf-sistemas/solutions-estudio')) where chave = 'c8_repos_autorizados'; select lab.ok('G04', 'autorização que não é um texto (lista): recusa', lab.recusa('PIL02X', 'não tem repositório autorizado')); rollback;
begin; select lab.autoriza('RF-Sistemas/solutions-estudio') \g /dev/null
select lab.ok('G05', 'nome parecido não basta: igualdade exata', lab.recusa('PIL02X', 'e o autorizado para a ordem')); rollback;
begin; set local session_replication_role = replica; update pts_hml.tarefas set envelope = '{"permissoes":{"recursos":["tabela:x","repo:rf-sistemas/outro#a/*"]}}' where id = lab.tk('REPENV'); commit;
select lab.ok('G06', 'permissão assinada da tarefa lista outro repositório: recusa', lab.recusa('REPENV', 'não está na permissão assinada'));
begin; set local session_replication_role = replica; update pts_hml.tarefas set envelope = '{"permissoes":{"recursos":["repo:rf-sistemas/outro","repo:rf-sistemas/solutions-estudio#a/*"]}}' where id = lab.tk('REPENV'); commit;
select lab.gr('REPENV')->>'status' as st \gset
select lab.ok('G07', 'permissão assinada que inclui o repositório: grava, e o evento cita repositório, ramo e commit', :'st' = '201' and (select dados->>'obs' from pts_hml.eventos where tarefa = lab.tk('REPENV') and seq = 4) ~ ('repositório rf-sistemas/solutions-estudio \(autorizado para a ordem\), ramo entrega/x, commit ' || repeat('f', 40)));
-- A-6: a simulação
begin read only; select lab.ok('S01', 'simular roda em transação só leitura', pts_hml.c8_conciliar(lab.tk('PIL02X'))->>'simulacao' = 'true' and pts_hml.c8_conciliar(lab.tk('PIL02X'), false, true)->>'simulacao' = 'true' and pts_hml.c8_conciliar(lab.tk('REPDIV'))->>'status' = '422'); rollback;
-- A-1 do D3: NULL não abre a gravação
begin; select lab.ok('N01', 'p_gravar NULL: só simula, igual a false, e não grava', r->>'status' = '200' and r->>'simulacao' = 'true' and r->'gravados' = '[]' and lab.est('PIL02X') = 'atribuida:3' and r = pts_hml.c8_conciliar(lab.tk('PIL02X'), false)) from pts_hml.c8_conciliar(lab.tk('PIL02X'), null) r; rollback;
begin; select lab.ok('N02', 'os dois parâmetros NULL: só simula', r->>'simulacao' = 'true' and r->'gravados' = '[]' and lab.est('PIL02X') = 'atribuida:3') from pts_hml.c8_conciliar(lab.tk('PIL02X'), null, null) r; rollback;
-- piloto
select count(*) as dec0, (select count(*) from pts_hml.caixa) as cx0 from pts_hml.decisoes \gset
select pts_hml.c8_conciliar(lab.tk('PILOTO')) as s \gset
select lab.ok('P01', 'piloto, simulação: diz o que gravaria e não grava', :'s'::jsonb->>'simulacao' = 'true' and jsonb_array_length(:'s'::jsonb->'gravaria') = 2 and :'s'::jsonb->'gravados' = '[]' and lab.est('PILOTO') = 'atribuida:3');
select lab.ok('P02', 'piloto: cada ordem com a sua natureza; auditoria não move estado', (select string_agg((x->>'natureza') || (x->>'move_estado'), ',' order by x->>'ordem') from jsonb_array_elements(:'s'::jsonb->'ordens') x) = 'execucaotrue,auditoriafalse,execucaotrue,auditoriafalse');
select lab.gr('PILOTO') as g \gset
select lab.ok('P03', 'piloto: para em executada, pela última execução do D1 (commit b), nunca pela auditoria (commit c)', lab.est('PILOTO') = 'executada:5' and lab.tipos('PILOTO') = 'estado=criada,estado=atribuida,nota,estado=em_execucao,estado=executada'
  and :'g'::jsonb#>>'{gravados,1,obs}' ~ (lab.cod('PILOTO', 'C') || '.*commit ' || repeat('b', 40)) and :'g' !~ repeat('c', 40));
select lab.ok('P04', 'piloto: a prova citada (fase e sha256) é a linha gravada na Central', (select strpos(v.dados->>'obs', 'fase ' || a.id || ' sha256 ' || a.hash) > 0 from pts_hml.eventos v, pts_hml.ordem_atividade a join pts_hml.ordens o on o.id = a.ordem
  where v.tarefa = lab.tk('PILOTO') and v.seq = 5 and o.ordem_id = lab.cod('PILOTO', 'C') and a.fase = 'conclusao'));
select lab.ok('P05', 'CONFORME não vira teste, evidência nem decisão', not exists (select 1 from pts_hml.eventos where tarefa = lab.tk('PILOTO') and tipo in ('teste', 'evidencia')) and (select count(*) from pts_hml.decisoes) = :dec0);
select lab.ok('P06', 'tarefa só com auditoria concluída: nada a conciliar', lab.nada('SOAUDI'));
-- PIL-02
select lab.ok('C01', 'antes: o diagnóstico acusa conclusao_sem_transicao', pts_hml.diagnostico_central_pts(null, lab.tk('PIL02X'))->'por_codigo' = '{"conclusao_sem_transicao": 1}');
select lab.ok('C02', 'PIL-02: grava os 2 estados, em nome do executor e pelo emissor dele', r->>'status' = '201' and lab.est('PIL02X') = 'executada:5' and (select bool_and(x->>'por' = 'dev1-claude' and x->>'emissor' = 'dev1-claude') from jsonb_array_elements(r->'gravados') x)) from lab.gr('PIL02X') r;
select lab.ok('C03', 'depois: divergência fechada e cadeia íntegra', pts_hml.diagnostico_central_pts(null, lab.tk('PIL02X'))->'por_codigo' = '{}' and lab.cadeia('PIL02X') and lab.cadeia('PILOTO'));
select lab.ok('C04', 'repetir não duplica', lab.nada('PIL02X') and lab.nada('PILOTO') and lab.est('PIL02X') = 'executada:5');
select lab.ok('C05', 'já em execução: grava só executada', jsonb_array_length(lab.gr('EMEXEC')->'gravados') = 1 and lab.est('EMEXEC') = 'executada:4' and lab.cadeia('EMEXEC'));
select lab.ok('C06', 'conclusão repetida com o mesmo commit: um só registro', lab.gr('REPETE')->>'status' = '201' and lab.est('REPETE') = 'executada:4');
-- K04 e naturezas
select lab.ok('K01', 'K04: informar concluída não move estado', lab.nada('KINFOR'));
select lab.ok('K02', 'revisar concluída não move estado', lab.nada('KREVIS'));
-- falta de prova
select lab.ok('F01', 'conclusão sem linha ENTREGA: nada', lab.nada('SEMLIN') and lab.gr('SEMLIN')->'diagnostico' ? 'conclusao_sem_evidencia');
select lab.ok('F02', 'conclusão sem recebida: recusa', lab.recusa('SEMREC', 'não foram as duas gravadas'));
select lab.ok('F03', 'ordem aberta ou impedida: nada', lab.nada('ABERTA') and lab.nada('IMPEDI'));
select lab.ok('F04', 'tarefa só criada: recusa, atribuir é do orquestrador', lab.recusa('CRIADA', 'não foi atribuída'));
select lab.ok('F05', 'duas conclusões com commits diferentes: recusa', lab.recusa('DIFERE', 'entregas_diferentes'));
select lab.ok('F06', 'tarefa inexistente: 404', lab.gr('NAOTEM')->>'status' = '404');
-- autoria e autenticidade
select lab.ok('A01', 'ordem de outro agente não prova trabalho do responsável', lab.recusa('OUTROA', 'é de desenvolvedor-3'));
select lab.ok('A02', 'conclusão que não foi gravada pelo agente: recusa', lab.recusa('PORCEN', 'não foram as duas gravadas'));
begin; set local session_replication_role = replica; update pts_hml.ordem_atividade a set detalhe = replace(detalhe, repeat('f', 40), repeat('0', 40)) from pts_hml.ordens o where o.id = a.ordem and o.ordem_id = lab.cod('ADULFA', 'A') and a.fase = 'conclusao';
update pts_hml.ordens set texto = 'outro texto' where ordem_id = lab.cod('ADULOR', 'A'); commit;
select lab.ok('A03', 'fase adulterada por baixo: a cadeia de hash acusa', lab.recusa('ADULFA', 'cadeia de fases'));
select lab.ok('A04', 'ordem adulterada por baixo: o selo acusa', lab.recusa('ADULOR', 'selo'));
begin; update pts_hml.emissores set projetos = array['sol'] where id = 'dev1-claude'; select lab.ok('A05', 'emissor sem o projeto: recusa, nenhum emissor ganha projeto', lab.recusa('SEMEMI', 'nenhum emissor ativo')); rollback;
-- várias ordens
select lab.ok('V01', 'ordem mais nova em andamento explica o estado: nada', lab.nada('NOVAAB'));
select lab.ok('V02', 'ordem mais nova cancelada: a regra única recusa', lab.recusa('NOVACA', 'ainda não foi recebida'));
select lab.ok('V03', 'devolvida depois da entrega: entrega velha não conta', lab.est('DEVOLV') ~ '^(erro|atribuida)' and lab.nada('DEVOLV'));
call lab.feita('DEVOLV', 'B', 'a'); select lab.autoriza() \g /dev/null
select lab.ok('V04', 'ordem nova depois da devolução: volta a andar', lab.gr('DEVOLV')->>'status' = '201' and lab.est('DEVOLV') ~ '^executada' and lab.cadeia('DEVOLV'));
-- travas do registro continuam valendo
begin; set local session_replication_role = replica; update pts_hml.tarefas set bloqueio = 'limite_custo' where id = lab.tk('TRAVAD'); update pts_hml.tarefas set permissao_expira = now() - interval '1 hour' where id = lab.tk('VENCID'); commit;
select lab.ok('T01', 'tarefa travada: recusa', lab.recusa('TRAVAD', 'tarefa travada'));
select lab.ok('T02', 'permissão vencida: recusa', lab.recusa('VENCID', 'R-PTS-08'));
-- revisor automático
update pts_hml.agentes set ativo = true where id = 'revisor-auto';
select lab.ok('R01', 'revisor automático ligado: recusa sem o aceite explícito', lab.recusa('REVLIG', 'acionar o agente automático revisor-auto'));
begin; select lab.ok('N03', 'revisor ligado e p_acorda_revisor NULL: recusa, igual a false', lab.recusa('REVLIG', 'acionar o agente automático revisor-auto', null)); rollback;
begin; select lab.ok('N04', 'revisor ligado e os dois NULL: recusa', r->>'status' = '422' and r->'gravados' = '[]' and lab.est('REVLIG') = 'atribuida:2') from pts_hml.c8_conciliar(lab.tk('REVLIG'), null, null) r; rollback;
begin; select lab.ok('N05', 'aceite true do revisor não abre a gravação com p_gravar NULL', r->>'simulacao' = 'true' and lab.est('REVLIG') = 'atribuida:2') from pts_hml.c8_conciliar(lab.tk('REVLIG'), null, true) r; rollback;
select lab.ok('R02', 'com o aceite explícito: grava', lab.gr('REVLIG', true)->>'status' = '201' and lab.est('REVLIG') = 'executada:4' and lab.itens('REVLIG') = 'dev1-claude:executar:aberto,revisor-auto:auditar:aberto,desenvolvedor-3:informar:aberto');
update pts_hml.agentes set ativo = false where id = 'revisor-auto';
begin; update pts_hml.agentes set ativo = true, modo = 'webhook' where id = 'desenvolvedor-3'; select lab.ok('R03', 'agente de auditoria automático ligado: também recusa', lab.recusa('EMISSO', 'agente automático desenvolvedor-3')); rollback;
begin; update pts_hml.agentes set ativo = true, modo = 'manual' where id = 'desenvolvedor-3'; select lab.ok('R04', 'agente manual ativo não é acionado pelo motor: não recusa', pts_hml.c8_conciliar(lab.tk('EMISSO'))->>'simulacao' = 'true'); rollback;
-- A-2: acionamento tardio, com o motor real
select lab.ok('R05', 'sem aceite: os itens que a gravação abriu ficam retidos e são informados; o do executor, que já existia, não muda', r->>'status' = '201' and lab.itens('TARDIO') = 'dev1-claude:executar:aberto,revisor-auto:auditar:retido,desenvolvedor-3:informar:retido'
  and (select string_agg(x->>'agente', ',') from jsonb_array_elements(r->'retidos') x) = 'revisor-auto,desenvolvedor-3' and lab.cadeia('TARDIO')) from lab.gr('TARDIO') r;
begin; select lab.ok('R06', 'revisor e auditoria ligados DEPOIS: o motor não aciona nada desta tarefa', lab.motor('TARDIO') = 0); rollback;
begin; select lab.ok('R07', 'p_acorda_revisor NULL também retém', pts_hml.c8_conciliar(lab.tk('TARDI2'), true, null)->>'status' = '201' and lab.itens('TARDI2') ~ 'auditar:retido.*informar:retido'); rollback;
begin; select lab.ok('R08', 'com aceite explícito: nada é retido, e o motor aciona', r->'retidos' = '[]' and lab.itens('TARDI3') ~ 'auditar:aberto.*informar:aberto' and lab.motor('TARDI3') = 2) from lab.gr('TARDI3', true) r; rollback;
begin; insert into pts_hml.caixa (agente, tarefa, motivo, dados) select agente, tarefa, motivo, dados from pts_hml.caixa where tarefa = lab.tk('TARDIO') and motivo = 'auditar' and encerrado ~ '^C-8: retido';
select lab.ok('R09', 'soltar depois é outro ato explícito (roteiro do LEIA-ME): reabre o item e o aviso à auditoria', lab.motor('TARDIO') = 2); rollback;
-- falha no meio: o segundo passo é recusado
alter function pts_hml.registrar_evento(text, text, int, text, timestamptz, jsonb, text) rename to registrar_real;
create function pts_hml.registrar_evento(a text, b text, c int, d text, e timestamptz, f jsonb, g text) returns jsonb language sql as $$ select case when f->>'estado' = 'executada' then '{"status":503,"erro":"falha plantada"}' else pts_hml.registrar_real(a, b, c, d, e, f, g) end $$;
select count(*) as cx1 from pts_hml.caixa \gset
\set ON_ERROR_STOP 0
select lab.gr('PARCIA') \g /dev/null
\set ON_ERROR_STOP 1
select lab.ok('E01', 'falha no segundo passo: vira erro, e o primeiro também não fica', :'SQLSTATE' = 'C8F01' and :'LAST_ERROR_MESSAGE' ~ 'falha plantada' and lab.est('PARCIA') = 'atribuida:2' and lab.cadeia('PARCIA') and (select count(*) from pts_hml.caixa) = :cx1);
drop function pts_hml.registrar_evento(text, text, int, text, timestamptz, jsonb, text); alter function pts_hml.registrar_real(text, text, int, text, timestamptz, jsonb, text) rename to registrar_evento;
select lab.ok('E02', 'passada a falha, a mesma chamada completa', lab.gr('PARCIA')->>'status' = '201' and lab.est('PARCIA') = 'executada:4');
-- efeitos e permissões
select lab.efeitos() as antes \gset
select lab.gr('EMISSO')->>'status' as st \gset
select lab.ok('X01', 'nenhuma ordem, fase, acionamento, alerta, decisão, aviso à Joana, configuração ou chamada de rede nasce ao conciliar', :'st' = '201' and lab.efeitos() = :'antes');
select lab.ok('X02', 'efeito na caixa: "auditar" ao revisor e aviso ao D3 nascem retidos; o item do executor segue aberto até a revisão, como no caminho normal',
  lab.itens('EMISSO') = 'dev1-claude:executar:aberto,revisor-auto:auditar:retido,desenvolvedor-3:informar:retido');
select lab.ok('X03', 'ninguém ganhou permissão de executar', not exists (select 1 from unnest(array['anon', 'authenticated', 'service_role']) u, unnest(array['pts_hml.c8_conciliar(text,boolean,boolean)', 'pts_hml.c8_ler(text,text)', 'pts_hml.d1_fato_estado(text,text)', 'pts_hml.diagnostico_central_pts(timestamptz,text)']) f where has_function_privilege(u, f, 'execute')));
