-- CONFERÊNCIAS DOS TESTES REAIS INTEGRADOS NO HML (D8, 25/12/2026, 3ª versão)
-- SÓ LEITURA: cada bloco é um SELECT. Rode um bloco por vez no HML (lxotkjkthjviuectamtl).
-- Nenhum bloco mostra texto de mensagem, chave, segredo ou endereço de entrega.
-- Parte A funciona hoje. Parte B só depois da peça indicada.
-- Horários em America/Bahia. Onde houver "interval '24 hours'", ajuste ao período do teste.

-- ===== PARTE A =====

-- A1. Retrato: o que está instalado e ligado. Guardar o resultado antes e depois de cada etapa.
select now() at time zone 'America/Bahia' as lido_em,
  to_regclass('pts_hml.d7_vigia_estado') is not null as vigia_instalada,
  coalesce((select f.prosrc like '%d7:reaberta:%' from pg_proc f where f.oid = to_regprocedure('pts_hml.d7_vigia()')), false) as vigia_versao_00b87bf,
  coalesce(pts_hml.cfg('d7_vigia')->>'ligado', 'ausente') as vigia_ligada,
  to_regnamespace('vigia_d8') is not null as alertas_instalados,
  coalesce(pts_hml.cfg('d8_avisos_vigia')->>'ligado', 'ausente') as alertas_ligados,
  to_regprocedure('public.prova_eventos_canal(text,jsonb)') is not null as canal_continuo_instalado,
  coalesce(pts_hml.cfg('d1_intervalo_por_conclusao')::text, 'ausente') as ritmo_ligado,
  to_regnamespace('joana_op') is not null as operacao_instalada,
  pts_hml._central_politica('desenvolvedor-3')->>'max_janela' as d3_max_janela,
  (select count(*) from cron.job where active) as agendas_ativas;

-- A2. Janela: precisa voltar ZERO linhas antes de instalar ou de ligar o ritmo.
select ordem_id, inicio at time zone 'America/Bahia' as inicio, fim at time zone 'America/Bahia' as fim, versao
from pts_hml.janelas where encerrada_em is null;

-- A3. Ordem em andamento: precisa voltar ZERO linhas antes de instalar.
select ordem_id, para, estado, expira_em at time zone 'America/Bahia' as vence
from pts_hml.ordens where tipo <> 'controle' and estado in ('pendente', 'acionada', 'recebida', 'em_execucao') and expira_em > now() order by id;

-- A4. Assinaturas vivas da Joana: UMA por evento. Duas do mesmo evento = aviso em dobro.
select nome, count(*) as vivas, min(refresh_before) at time zone 'America/Bahia' as primeira_vence
from prova_eventos.assinaturas where cancelada_em is null and refresh_before > now() group by nome order by nome;

-- A5. Avisos de fatos que a Joana ainda não tratou, nas últimas 48 h: meta ZERO antes de ligar a vigia.
select agente, fase, count(*) as fatos, min(entrou_em) at time zone 'America/Bahia' as mais_antigo
from prova_eventos.dev_fila where tratada_em is null and entrou_em > now() - interval '48 hours' group by agente, fase order by agente, fase;

-- A6. Entrega e confirmação dos avisos, e repetição do mesmo fato. repetidos precisa ser 0.
with e as (select d.atividade, d.assinatura, d.lembrete, x.criado_em, x.entregue_em, x.confirmado_em, x.status_http
  from prova_eventos.dev_envios d join prova_eventos.envios x on x.event_id = d.event_id where x.criado_em > now() - interval '24 hours')
select count(*) as avisos, count(entregue_em) as entregues, count(confirmado_em) as confirmados,
  count(*) filter (where lembrete > 0) as lembretes,
  round(percentile_cont(0.5) within group (order by extract(epoch from entregue_em - criado_em))::numeric, 1) as seg_ate_entregar,
  round(percentile_cont(0.5) within group (order by extract(epoch from confirmado_em - entregue_em))::numeric, 1) as seg_ate_confirmar,
  (select count(*) from (select atividade from e where lembrete = 0 group by atividade having count(*) > 1) r) as repetidos
from e;

-- A7. Uma ordem do teste, do começo ao fim. Trocar o código. Fases esperadas: emitida, acionamento, recebida, sessao_iniciada, (execucao), conclusao ou impedimento.
select o.ordem_id, o.para, o.estado, o.expira_em at time zone 'America/Bahia' as vence, a.fase, a.em at time zone 'America/Bahia' as quando
from pts_hml.ordens o left join pts_hml.ordem_atividade a on a.ordem = o.id where o.ordem_id = 'ORD-AAAAMMDD-XXXXXXXX' order by a.id;

-- A8. Acionamento, sessão real, retomada e reabertura, por ordem (3ª versão: corrige C-1, C-2 e C-3 do parecer D5 f6afb8d). São quatro coisas:
--   acionamento = a Central pediu ao agente para começar. Aceito = resposta 2xx. Pedido que falhou e foi refeito NÃO é defeito.
--   sessão real = o identificador da sessão que registrou a fase, NUNCA a execução do GitHub. Mesma leitura da guarda PN-10 do D1 (7f3291a):
--                 vale o campo sessão; se ele traz a execução (endereço /actions/runs/N ou só o número), vale a "sessão <código>" do detalhe;
--                 se nenhum dos dois traz, a fase fica SEM SESSÃO. session_X e cse_X são a mesma sessão. Contam todas as fases do agente.
--   retomada    = a Central devolveu a ordem à fila sozinha (ninguém recebeu). Libera mais UM ACIONAMENTO, nunca mais uma sessão trabalhando.
--   reabertura  = retomada assinada, depois de um impedimento. Libera mais um acionamento e começa um ciclo novo, que pode ter outra sessão.
-- Reprova: 'ACIONADA A MAIS' (aceitos > 1 + retomadas + reaberturas) ou 'SESSÃO A MAIS' (duas sessões no mesmo ciclo).
-- Inconclusivo: qualquer 'conferir'. Não aprova nem reprova: o registro não diz quem trabalhou. Só 'ok' aprova.
-- 'aceita sem sessão' = o agente não começou em 20 min: investigar. A coluna sessoes é a maior quantidade em um mesmo ciclo.
with p as (select now() - interval '24 hours' as de, now() as ate),
o as (select x.id, x.ordem_id, x.para, x.estado from pts_hml.ordens x, p where x.tipo <> 'controle' and x.criada_em > p.de and x.criada_em <= p.ate),
f as (select a.id, a.ordem, a.fase, a.por, a.em,
    regexp_replace(case
      when nullif(btrim(a.sessao), '') is not null and a.sessao !~* '/actions/runs/' and btrim(a.sessao) !~ '^(gha-)?[0-9]+$' then btrim(a.sessao)
      else (regexp_match(coalesce(a.detalhe, ''), '(?:^|[^[:alpha:]])[Ss]ess[ãa]o:?[[:space:]]+([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}|session_[A-Za-z0-9]+|cse_[A-Za-z0-9]+)'))[1]
      end, '^(session|cse)_', '') as sid,
    a.fase = 'retomada' and a.por <> 'central' and exists (select 1 from pts_hml.ordem_atividade i where i.ordem = a.ordem and i.fase = 'impedimento' and i.id < a.id) as reabre,
    a.por <> 'central' and a.fase in ('recebida', 'sessao_iniciada', 'execucao', 'conclusao', 'impedimento') as do_agente
  from pts_hml.ordem_atividade a join o on o.id = a.ordem),
g as (select f.*, count(*) filter (where reabre) over (partition by ordem order by id) as ciclo from f),
k as (select g.ordem, g.ciclo,
    count(distinct sid) filter (where do_agente) as sessoes,
    count(*) filter (where do_agente and sid is null) as sem_nome,
    count(*) filter (where do_agente) as fases
  from g group by g.ordem, g.ciclo),
r as (select o.*,
    (select count(*) from pts_hml.acionamentos_central c where c.ordem = o.id) as pedidos,
    (select count(*) from pts_hml.acionamentos_central c where c.ordem = o.id and c.status_http between 200 and 299) as aceitos,
    (select max(c.em) from pts_hml.acionamentos_central c where c.ordem = o.id) as ultimo,
    (select count(*) from g where g.ordem = o.id and g.fase = 'retomada' and not g.reabre) as retomadas,
    (select count(*) from g where g.ordem = o.id and g.reabre) as reaberturas,
    coalesce((select max(k.sessoes) from k where k.ordem = o.id), 0) as sessoes,
    coalesce((select sum(k.sem_nome) from k where k.ordem = o.id), 0) as fases_sem_sessao,
    coalesce((select sum(k.fases) from k where k.ordem = o.id), 0) as fases
  from o)
select ordem_id, para, estado, pedidos, aceitos, retomadas, reaberturas, sessoes, fases_sem_sessao,
  case when aceitos > 1 + retomadas + reaberturas then 'ACIONADA A MAIS'
       when sessoes > 1 then 'SESSÃO A MAIS'
       when fases_sem_sessao > 0 then 'conferir: sessão não identificada'
       when aceitos = 0 and fases > 0 then 'conferir: sessão sem acionamento registrado'
       when aceitos = 0 then 'sem acionamento aceito'
       when fases = 0 and ultimo < now() - interval '20 minutes' then 'aceita sem sessão'
       when fases = 0 then 'acionada, aguardando a sessão'
       else 'ok' end as veredito
from r order by id;

-- A9. Ordem duplicada = DUAS ordens (dois códigos) para o mesmo desenvolvedor, tarefa e finalidade, sem a segunda citar a primeira com [continua: código].
-- Não é duplicada: a mesma ordem acionada ou retomada de novo (isso é a A8), nem a continuação que cita a anterior. Precisa voltar ZERO linhas.
select b.para, b.tarefa, a.ordem_id as primeira, a.estado as estado_primeira, b.ordem_id as segunda, b.estado as estado_segunda, b.criada_em at time zone 'America/Bahia' as criada_segunda
from pts_hml.ordens b join pts_hml.ordens a on a.id < b.id and a.para = b.para and a.tarefa = b.tarefa and a.tipo <> 'controle'
  and pts_hml.d4_finalidade(a.texto, a.tipo) = pts_hml.d4_finalidade(b.texto, b.tipo)
where b.tipo <> 'controle' and b.criada_em > now() - interval '24 hours' and a.criada_em > b.criada_em - interval '7 days'
  and a.estado <> 'cancelada' and b.estado <> 'cancelada' and position('[continua: ' || a.ordem_id in b.texto) = 0 order by b.id;

-- A9b. Todas as ordens de uma tarefa. Trocar o número da tarefa. Serve quando o texto muda e a A9 não pega a repetição.
select ordem_id, para, estado, criada_em at time zone 'America/Bahia' as criada from pts_hml.ordens where tarefa::text = 'TAREFA' and tipo <> 'controle' order by id;

-- A10. Conversa Estúdio e Joana sem o texto: tempo de resposta e o que ficou aberto.
select tipo, count(*) as mensagens, count(respondido_em) as respondidas,
  count(*) filter (where exige_resposta and respondido_em is null and tratado_em is null) as abertas,
  round(percentile_cont(0.5) within group (order by extract(epoch from respondido_em - disponivel_em))::numeric, 1) as seg_mediana
from estudio_joana.recebimento where disponivel_em > now() - interval '24 hours' group by tipo order by tipo;

-- A11. Conector da Joana: uso por hora e falhas. Teto atual: 60 por hora.
select date_trunc('hour', quando) at time zone 'America/Bahia' as hora, count(*) as chamadas, count(*) filter (where not ok) as falhas
from public.mcp_log where quando > now() - interval '24 hours' group by 1 order by 1;

-- A12. Agendas que falharam. Precisa voltar ZERO linhas.
select j.jobname, count(*) as falhas, max(d.start_time) at time zone 'America/Bahia' as ultima from cron.job_run_details d join cron.job j using (jobid)
where d.status = 'failed' and d.start_time > now() - interval '24 hours' group by 1;

-- A13. Credenciais que vencem em 30 dias. Sem segredo.
select agentes, expira_em at time zone 'America/Bahia' as vence, date_trunc('minute', expira_em - now()) as falta
from pts_hml.emissores where ativo and expira_em between now() and now() + interval '30 days' order by expira_em;

-- A14. Renovação da assinatura pelo ChatGPT durante a noite do teste.
select em at time zone 'America/Bahia' as quando, metodo from prova_eventos.registro
where metodo = 'events/subscribe' and em > now() - interval '48 hours' order by em;

-- A15. Ensaio: o que a vigia 00b87bf avisaria se fosse ligada AGORA. Mesmas regras dela, sem gravar nada. Rodar logo antes de vigia_ligar.sql.
with cred as (select distinct c.agente, e.expira_em from pts_hml.canais c join pts_hml.emissores e on e.id in (c.emissor, case when c.agente = 'desenvolvedor-3' then pts_hml.cfg('d3_direto')->>'emissor' end)
    where e.expira_em is not null and not coalesce((pts_hml._central_politica(c.agente)->>'bloqueado')::boolean, true)),
  jan as (select * from pts_hml.janelas order by id desc limit 1),
  uso as (select coalesce(max(n), 0) as n from (select count(*) as n from public.mcp_log where quando > now() - interval '1 hour' and ferramenta not in ('estado_operacional', '_conexao') group by user_id) z)
select 'credencial ' || agente as alerta, 'vence em ' || round(extract(epoch from expira_em - now()) / 86400, 1) || ' dias' as detalhe, expira_em <= now() + interval '7 days' as sai from cred
union all select 'janela perto do fim', to_char(fim at time zone 'America/Bahia', 'DD/MM HH24:MI'), encerrada_em is null and fim between now() and now() + interval '60 minutes' from jan
union all select 'sem janela', to_char(coalesce(encerrada_em, fim) at time zone 'America/Bahia', 'DD/MM HH24:MI'), least(coalesce(encerrada_em, fim), fim) < now() - interval '10 minutes' from jan
union all select 'ordem em andamento vencendo', count(*)::text, count(*) > 0 from pts_hml.ordens where tipo <> 'controle' and estado in ('recebida', 'em_execucao') and expira_em between now() and now() + interval '30 minutes'
union all select t.nome, count(o.id)::text, count(o.id) > 0 from (values ('ordem vencida sem começar', false), ('ordem já recebida que voltou à fila e venceu', true)) t(nome, ja) left join pts_hml.ordens o on t.ja = exists (select 1 from pts_hml.ordem_atividade r where r.ordem = o.id and r.fase = 'recebida') and o.tipo <> 'controle' and o.estado in ('pendente', 'acionada') and o.expira_em > now() - interval '24 hours'
    and o.expira_em <= now() - case when o.estado = 'acionada' or o.reacionar then interval '60 minutes' else interval '10 minutes' end
    and not exists (select 1 from pts_hml.ordem_atividade a where a.ordem = o.id and a.fase in ('recebida', 'sessao_iniciada', 'execucao') and a.id > coalesce((select max(b.id) from pts_hml.ordem_atividade b where b.ordem = o.id and b.fase in ('retomada', 'impedimento')), 0))
    and not exists (select 1 from pts_hml.ordens s where s.id > o.id and s.para = o.para and s.tarefa = o.tarefa and s.tipo <> 'controle' and pts_hml.d4_finalidade(s.texto, s.tipo) = pts_hml.d4_finalidade(o.texto, o.tipo)) group by t.nome
union all select 'aviso sem confirmação', count(*)::text, count(*) > 0 from prova_eventos.dev_fila where tratada_em is null and entrou_em between now() - interval '48 hours' and now() - interval '1 hour'
union all select 'conector perto do limite (cota única de 60)', n || ' na última hora', n >= 42 from uso;

-- ===== PARTE B =====

-- B1. Depois do canal contínuo (passo 02 do conjunto). Função de leitura.
select jsonb_pretty(public.prova_eventos_canal('situacao'));

-- B2. Depois da vigia do D7: retrato e alertas gravados.
select jsonb_pretty(pts_hml.d7_situacao());
select id, chave, tipo, agente, em at time zone 'America/Bahia' as quando from pts_hml.alertas where chave like 'd7:%' and em > now() - interval '24 hours' order by id;

-- B3. Depois dos alertas do D8: casos e avisos por canal. Um aviso por caso, etapa, lembrete e canal/aparelho.
select p.id, p.assunto, p.etapa, p.aberto_em at time zone 'America/Bahia' as aberto, p.resolvido_em at time zone 'America/Bahia' as resolvido, p.motivo,
  p.ciente_renato is not null as ciente_renato, p.ciente_joana is not null as ciente_joana,
  count(e.id) filter (where e.canal = 'joana') as avisos_joana, count(e.id) filter (where e.canal = 'tablet') as avisos_tablet,
  max(extract(epoch from e.entregue_em - p.etapa_em)) filter (where e.canal = 'tablet' and e.lembrete = 0 and e.etapa = p.etapa)::int as seg_ate_tablet
from vigia_d8.episodios p left join vigia_d8.envios e on e.episodio = p.id group by p.id order by p.id;

-- B4. Aviso repetido no mesmo canal. Precisa voltar ZERO linhas.
select episodio, etapa, lembrete, canal, aparelho, count(*) from vigia_d8.envios group by 1, 2, 3, 4, 5 having count(*) > 1;

-- B5. Aparelhos ligados e último ciclo. Sem endereço nem chave.
select nome, ligado_em at time zone 'America/Bahia' as ligado, desligado_em, motivo from vigia_d8.aparelhos;
select ciclo_em at time zone 'America/Bahia' as ciclo, resultado from vigia_d8.estado;
