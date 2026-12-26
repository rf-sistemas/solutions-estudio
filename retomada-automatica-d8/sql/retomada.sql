-- D8 · LABORATÓRIO, NÃO APLICADO. Evento de retomada automática da coordenação da Joana (solutions.estudio.retomada).
-- Motivo: a Joana só acorda por evento, e o fim do intervalo de um desenvolvedor não gerava nenhum. Em 26/12 a operação parou às 0h55 com a janela aberta
-- e quatro acionamentos sem uso, porque o D3 só ficaria liberado à 1h13.
-- O QUE FAZ: um ciclo de 1 minuto lê a Central. Com trabalho autorizado parado, desenvolvedor livre, janela aberta, saldo e intervalo vencido, acorda a Joana
-- UMA vez, pelo canal de eventos que já existe (prova_eventos.envios → mcp-eventos-prova/despachar → ChatGPT; confirmação pelo estudio_confirmar).
-- O QUE NÃO FAZ: não emite, não reaciona, não cancela e não assina ordem; não chama canal de desenvolvedor; não muda janela, saldo, política nem tarefa.
-- ADITIVO: tudo mora no esquema retomada_d8. Fora dele, só grava linhas próprias em prova_eventos.envios. Nasce DESLIGADO (retomada_ligar.sql).
-- Volta: retomada_desligar.sql e retomada_volta.sql.
begin;
do $$ declare f text; begin
  if to_regnamespace('retomada_d8') is not null then raise exception 'PARAR: retomada automática já instalada'; end if;
  if to_regclass('prova_eventos.dev_fila') is null then raise exception 'PARAR: falta o despertar da Joana v0.3'; end if;
  if to_regclass('public.mcp_log') is null then raise exception 'PARAR: falta public.mcp_log (registro do conector da Joana)'; end if;
  foreach f in array array['pts_hml._central_saldo(text)', 'pts_hml.d4_finalidade(text,text)', 'pts_hml._d3_despertar_recusa(bigint)'] loop
    if to_regprocedure(f) is null then raise exception 'PARAR: falta %', f; end if; end loop;
  -- a guarda dos pedidos suspensos lê estas colunas: com outra estrutura ela se calaria sem avisar
  foreach f in array array['estado', 'tarefa', 'ordem_id', 'suspensa_em'] loop
    if to_regclass('joana_memoria.intencoes') is not null and not exists (select 1 from pg_attribute where attrelid = to_regclass('joana_memoria.intencoes') and attname = f and not attisdropped) then
      raise exception 'PARAR: joana_memoria.intencoes sem a coluna % (esperada a Joana nativa r9.1)', f; end if; end loop;
end $$;
create schema retomada_d8;
revoke all on schema retomada_d8 from public, anon, authenticated, service_role;

-- instalacao entra no código do evento: o histórico do canal guarda os códigos das instalações anteriores e não aceita repetição
create table retomada_d8.estado (id int primary key check (id = 1), instalacao uuid not null default gen_random_uuid(), ciclo_em timestamptz, resultado jsonb);
insert into retomada_d8.estado (id) values (1);
create table retomada_d8.avisos (id bigserial primary key, criado_em timestamptz not null default clock_timestamp(), dados jsonb not null, encerrado_em timestamptz, motivo text);
-- a trava contra repetição: a mesma situação (janela, desenvolvedor, marca) entra uma vez, para sempre. marca muda só quando há ordem, conclusão ou impedimento novo
create table retomada_d8.chaves (janela bigint not null, agente text not null, marca text not null, aviso bigint not null references retomada_d8.avisos(id), primary key (janela, agente, marca));
create table retomada_d8.envios (event_id text primary key, aviso bigint not null references retomada_d8.avisos(id), lembrete int not null check (lembrete in (0, 1)),
  pedido_em timestamptz not null default clock_timestamp());
do $$ declare t text; begin foreach t in array array['estado', 'avisos', 'chaves', 'envios'] loop
  execute format('alter table retomada_d8.%I enable row level security', t); execute format('revoke all on retomada_d8.%I from public, anon, authenticated, service_role', t); end loop; end $$;

create function retomada_d8.cfg(k text) returns jsonb language sql stable set search_path = pg_catalog, pg_temp as $$ select pts_hml.cfg('d8_retomada')->k $$;
create function retomada_d8.ligado() returns boolean language sql stable set search_path = pg_catalog, pg_temp as $$ select coalesce(retomada_d8.cfg('ligado') = 'true'::jsonb, false) $$;
-- prazos em minutos, mudam em d8_retomada.prazos sem reinstalar
create function retomada_d8.prazo(k text) returns int language sql stable set search_path = pg_catalog, pg_temp as $$
  select coalesce((retomada_d8.cfg('prazos')->>k)::int, case k
    when 'carencia' then 2         -- espera depois que tudo ficou liberado
    when 'ativa' then 3            -- a Joana usou o conector há menos que isto: está acordada, não interromper
    when 'parada' then 30          -- ninguém trabalhando e a Joana já sabia que podia seguir: avisa uma vez depois disto
    when 'entre' then 10           -- distância mínima entre dois avisos
    when 'lembrete' then 15        -- entregue e não confirmado: um lembrete, só um
    when 'evento_aberto' then 45   -- conclusão ou impedimento ainda sem confirmação: quem acorda é o evento do D1
    when 'folga' then 10 end) $$;  -- fim da janela perto demais: não acorda

-- C-1: a última sessão terminou com conclusão comprovada? A mesma função com que a Central dispensa o intervalo (ritmo do D1)
create function retomada_d8.encerrada(p_agente text) returns boolean language plpgsql stable set search_path = pg_catalog, pg_temp as $$ declare r boolean; begin
  if to_regprocedure('pts_hml.d1_sessao_encerrada(text)') is null then return false; end if;
  execute 'select pts_hml.d1_sessao_encerrada($1)' into r using p_agente; return coalesce(r, false); end $$;
-- C-3: a janela delegada recusaria esta tarefa agora (prontidão, limite do dia, 429, projeto)?
create function retomada_d8.recusada(p_agente text, p_tarefa text) returns boolean language plpgsql stable set search_path = pg_catalog, pg_temp as $$ declare r jsonb; begin
  if to_regprocedure('pts_hml._jd_recusa(text,text)') is null then return false; end if;
  execute 'select pts_hml._jd_recusa($1, $2)' into r using p_agente, p_tarefa; return r is not null; end $$;
-- C-2: o titular suspendeu ou cancelou o pedido desta ordem? Vale em qualquer janela
create function retomada_d8.suspensa(p_ordem text) returns boolean language plpgsql stable set search_path = pg_catalog, pg_temp as $$ declare r boolean := false; begin
  if to_regclass('joana_memoria.intencoes') is null then return false; end if;
  execute $q$select exists (select 1 from joana_memoria.intencoes i where i.ordem_id = $1 and (i.estado = 'cancelada' or to_jsonb(i)->>'suspensa_em' is not null))$q$ into r using p_ordem; return r; end $$;
-- C-2 (acréscimo do D8): na r9.1 o pedido suspenso ou cancelado pode ainda não ter ordem, ou a ordem dele pode ter vencido. A tarefa dele também não é oferecida
create function retomada_d8.tarefa_suspensa(p_tarefa text) returns boolean language plpgsql stable set search_path = pg_catalog, pg_temp as $$ declare r boolean := false; begin
  if to_regclass('joana_memoria.intencoes') is null then return false; end if;
  execute $q$select exists (select 1 from joana_memoria.intencoes i where to_jsonb(i)->>'tarefa' = $1 and (i.estado = 'cancelada' or to_jsonb(i)->>'suspensa_em' is not null))$q$ into r using p_tarefa; return r; end $$;
-- C-4 e C-5: a delegação de que a janela veio (nulo = janela assinada pelo Renato)
create function retomada_d8.delegacao(p_janela bigint) returns bigint language plpgsql stable set search_path = pg_catalog, pg_temp as $$ declare r bigint; begin
  if to_regclass('pts_hml.jd_janelas') is null then return null; end if;
  execute 'select delegacao from pts_hml.jd_janelas where janela = $1' into r using p_janela; return r; end $$;

-- C-7 (R-1 do D5 sobre 10912a4; 200 em 24 h): na delegação do D4 a janela fecha sozinha, por ociosidade ou limite usado, e abre de novo quando há ordem. Sem janela aberta, o agente
-- delegado continua disponível: o trabalho interrompido dele não some do retrato. Ordem válida à espera não entra aqui: a rodada do D4 abre a janela e a solta
create function retomada_d8.sem_janela() returns table (deleg bigint, agente text, inicio timestamptz, ate timestamptz, projetos jsonb, s jsonb) language plpgsql stable set search_path = pg_catalog, pg_temp as $$ begin
  if to_regclass('pts_hml.jd_delegacoes') is null or pts_hml.cfg('jd_delegacao')->'ligado' is distinct from 'true'::jsonb then return; end if;
  return query execute $q$ select d.id, c.agente, coalesce((select max(x.em) from pts_hml.jd_janelas x where x.delegacao = d.id and x.agente = c.agente), d.registrada_em), d.ate,
      case when jsonb_typeof(d.corpo->'projetos') = 'array' then d.corpo->'projetos' end, jsonb_build_object('pode', m.motivo is null, 'motivo', m.motivo, 'saldo', (l.x->>'cabe')::int, 'teto_24h', (l.x->>'dia')::int)
    from pts_hml.jd_delegacoes d join pts_hml.canais c on d.corpo->'agentes' ? c.agente
      cross join lateral (select pts_hml._jd_limites(c.agente, d.corpo->'agentes'->c.agente) x) l
      cross join lateral (select case when exists (select 1 from pts_hml.jd_agentes g where g.agente = c.agente and g.pausado_em is not null) then 'pausado'
          when d.ate < now() + make_interval(mins => pts_hml._jd_num('antecedencia_min', 30, 26, 180)) then 'delegacao_no_fim' when (l.x->>'cabe')::int < 1 then 'teto_24h'
          when pts_hml._jd_recurso_ate(c.agente) > now() then 'plano_sem_recurso' when pts_hml._jd_impedido(c.agente) is not null then 'prontidao' end motivo) m
    where d.encerrada_em is null and d.ate > now() and not exists (select 1 from pts_hml.janelas j where j.encerrada_em is null and j.fim > now() and j.agentes ? c.agente) $q$; end $$;
-- C-8 (R-2 do D5 e retorno nativo do D1): a Joana nativa já conduz esta tarefa sem o ChatGPT? Então o evento não a oferece: duas vias na mesma tarefa param o ciclo nativo
--   (a) retorno nativo do D1 ligado: conclusão ou impedimento depois da ativação, sem ordem mais nova, ou evento dele ainda em curso; (b) pedido do titular que a retomada nativa do D4 emite sozinha
create function retomada_d8.nativa_cuida(p_tarefa text) returns boolean language plpgsql stable set search_path = pg_catalog, pg_temp as $$ declare r boolean := false; begin
  if to_regclass('joana_memoria.intencoes') is null then return false; end if;
  if to_regprocedure('joana_memoria._ret_ligado()') is not null then
    execute $q$select joana_memoria._ret_ligado() and exists (select 1 from joana_memoria.intencoes i where i.tarefa = $1) and (
        exists (select 1 from joana_memoria.retornos y join joana_memoria.intencoes i on i.id = y.intencao where i.tarefa = $1 and y.estado not in ('feito', 'encerrado'))
        or exists (select 1 from pts_hml.ordem_atividade a where a.ordem = (select max(o.id) from pts_hml.ordens o where o.tarefa = $1 and o.tipo <> 'controle') and a.fase in ('conclusao', 'impedimento') and a.id > coalesce(joana_memoria._ret_cfg('retorno_desde')::bigint, 0)))$q$ into r using p_tarefa;
    if r then return true; end if; end if;
  if to_regclass('cron.job') is not null and to_regclass('joana_memoria.config') is not null and pts_hml.cfg('jd_delegacao')->'ligado' is distinct from 'false'::jsonb then   -- R-2 do D5
    execute $q$select exists (select 1 from cron.job where jobname = 'pts-hml-janelas-retomada') and exists (select 1 from joana_memoria.config where chave = 'encaminhar' and valor = 'true'::jsonb)
      and exists (select 1 from joana_memoria.intencoes i where i.tarefa = $1 and i.estado in ('registrada', 'aguardando', 'emitindo') and i.em > now() - interval '72 hours')$q$ into r using p_tarefa; end if;
  return coalesce(r, false); end $$;

-- C-9 (200 em 24 h): as ordens pendentes que a fila do D4 chama de "pendente_valida", pela mesma regra e só para as que esperam. d4_fila_classificada classifica todo o
-- histórico e o custo cresce com o quadrado dele (1,6 s com 236 ordens no HML): não pode rodar a cada minuto. Ordem com sessão em curso na mesma chave não é olhada aqui: nesse caso o
-- desenvolvedor já está "ocupado". O teste CP-06 compara as duas
create function retomada_d8.fila() returns table (id bigint) language sql stable set search_path = pg_catalog, pg_temp as $$
  with o as materialized (select x.id, x.para, x.tarefa, pts_hml.d4_finalidade(x.texto, x.tipo) fin from pts_hml.ordens x
      where x.estado = 'pendente' and x.tipo <> 'controle' and coalesce(x.classe, '') not in ('reabrir', 'cancelar') and x.expira_em > now())
  select o.id from o where not exists (select 1 from o y where y.id > o.id and y.para is not distinct from o.para and y.tarefa is not distinct from o.tarefa and y.fin = o.fin)
    and not exists (select 1 from pts_hml.ordens c where c.tarefa is not distinct from o.tarefa and c.para is not distinct from o.para and c.id > o.id and c.estado = 'concluida' and c.tipo <> 'controle' and pts_hml.d4_finalidade(c.texto, c.tipo) = o.fin) $$;

-- RETRATO: uma linha por desenvolvedor listado numa janela aberta, ou delegado e sem janela no momento (janela nula). Só leitura. "motivo" nulo = pode ser acionado agora.
create function retomada_d8.situacao() returns table (janela bigint, agente text, motivo text, liberado_em timestamptz, saldo int, ordens jsonb, tarefas jsonb, marca text, chave bigint)
language sql stable set search_path = pg_catalog, pg_temp as $$
  with ag as (
    select * from (select distinct on (c.agente) j.id janela, j.inicio, j.fim, j.escopo, c.agente, c.ativo, c.intervalo_min, c.limite_dia, c.emissor, pts_hml._central_saldo(c.agente) s,
        (select max(a.em) from pts_hml.acionamentos_central a where a.agente = c.agente) ult, retomada_d8.encerrada(c.agente) enc, retomada_d8.delegacao(j.id) deleg, null::jsonb projetos
      from pts_hml.janelas j join pts_hml.canais c on j.agentes ? c.agente
     where j.encerrada_em is null and j.fim > now() and coalesce(retomada_d8.cfg('agentes'), '["dev1-claude", "desenvolvedor-3"]') ? c.agente
     order by c.agente, j.id desc) w
    union all
    select null, v.inicio, v.ate, null, v.agente, true, c.intervalo_min, c.limite_dia, c.emissor, v.s, (select max(a.em) from pts_hml.acionamentos_central a where a.agente = v.agente), retomada_d8.encerrada(v.agente), v.deleg, v.projetos
      from retomada_d8.sem_janela() v join pts_hml.canais c on c.agente = v.agente where coalesce(retomada_d8.cfg('agentes'), '["dev1-claude", "desenvolvedor-3"]') ? v.agente
  ), pode as (
    select g.*, case
        when g.fim <= now() + make_interval(mins => retomada_d8.prazo('folga')) then 'janela_no_fim'
        when not coalesce((g.s->>'pode')::boolean, false) then coalesce(g.s->>'motivo', 'saldo')
        when g.janela is not null and (select count(*) from pts_hml.acionamentos_central a where a.agente = g.agente and a.em >= g.inicio) >= g.limite_dia then 'limite_do_canal'
        when not g.ativo then 'canal_desligado'
        when not exists (select 1 from pts_hml.emissores e where e.id = g.emissor and e.ativo and (e.expira_em is null or e.expira_em > now())) then 'credencial'
        when exists (select 1 from pts_hml.ordens o where o.para = g.agente and o.tipo <> 'controle' and o.estado in ('acionada', 'recebida', 'em_execucao')) then 'ocupado'
        when exists (select 1 from pts_hml.ordens o where o.para = g.agente and o.tipo <> 'controle' and o.estado = 'pendente' and coalesce(o.expira_em, 'infinity') > now()
                        and (o.reacionar or o.criada_em > now() - interval '2 minutes')) then 'a_caminho'
        -- o intervalo cheio, sem a dispensa por conclusão: é a leitura mais dura das duas que a Central faz hoje, e nela as duas concordam
        when g.ult > now() - make_interval(mins => g.intervalo_min) and not g.enc then 'intervalo' end motivo,
      greatest(g.inicio, case when not g.enc then g.ult + make_interval(mins => g.intervalo_min) end, (select max(o.atualizada_em) from pts_hml.ordens o where o.para = g.agente and o.tipo <> 'controle' and o.estado in ('concluida', 'cancelada', 'impedida')),
        -- quando o teto de 24 h voltou a ter vaga
        (select a.em + interval '24 hours' from pts_hml.acionamentos_central a where a.agente = g.agente and a.em > now() - interval '48 hours' and pts_hml._janela_consome(a)
          order by a.em desc offset greatest(coalesce((g.s->>'teto_24h')::int, 1), 1) - 1 limit 1)) livre_em
      from ag g
  ), 
  -- (a) ordem que a Joana já assinou, válida, dentro da janela, que ninguém aciona sozinho: retomar a MESMA
  ord as (
    select p.agente, jsonb_agg(o.ordem_id order by o.id) lista, min(o.criada_em) desde from pode p join pts_hml.ordens o on o.para = p.agente join retomada_d8.fila() f on f.id = o.id
     where p.janela is not null and o.ord is not null and not o.reacionar and o.emissor_ord = 'joana' and o.tipo <> 'controle' and (p.escopo is null or p.escopo ? o.tarefa)
       and o.expira_em >= now() + make_interval(mins => coalesce(pts_hml.cfg('central_validade_min_min')::text::int, 25))
       and (p.agente <> 'desenvolvedor-3' or pts_hml._d3_despertar_recusa(o.id) is null)
       and not retomada_d8.suspensa(o.ordem_id) and not retomada_d8.tarefa_suspensa(o.tarefa) and not retomada_d8.recusada(p.agente, o.tarefa) group by 1
  -- (b) tarefa que o Renato assinou no escopo desta janela, aberta e sem nenhuma ordem viva: decidir o próximo passo. Escopo "*" não identifica trabalho: não conta
  ), tar as (
    select p.agente, jsonb_agg(t.id order by t.id) lista, min(greatest(t.criado_em, u.fim)) desde
      from pode p join pts_hml.tarefas t on p.escopo ? t.id or (p.escopo is null and p.deleg is not null and exists (select 1 from pts_hml.ordens w where w.tarefa = t.id and w.para = p.agente and w.tipo <> 'controle' and w.emissor_ord = 'joana'
            -- a ordem interrompida conta até vencer: a janela delegada pode ter sido renovada ou fechada nesse meio tempo
            and greatest(w.atualizada_em, case when w.estado in ('pendente', 'impedida') then least(w.expira_em, now()) end) >= p.inicio) and (p.projetos is null or p.projetos ? t.projeto))
      left join lateral (select max(o.atualizada_em) fim, max(o.criada_em) nova from pts_hml.ordens o where o.tarefa = t.id and o.tipo <> 'controle') u on true
     where t.ambiente = 'homologacao' and t.estado in ('atribuida', 'em_execucao', 'executada', 'em_teste') and t.bloqueio is null and not retomada_d8.tarefa_suspensa(t.id) and not retomada_d8.nativa_cuida(t.id) and not retomada_d8.recusada(p.agente, t.id)
       and not exists (select 1 from pts_hml.ordens o where o.tarefa = t.id and o.tipo <> 'controle'
             and (o.estado in ('acionada', 'recebida', 'em_execucao') or (o.estado in ('pendente', 'impedida') and coalesce(o.expira_em, 'infinity') > now())))
       -- decisão do Renato em aberto segura a tarefa. A de impedimento anterior à última ordem já foi superada; "agente parado" é aviso do motor, não decisão
       and not exists (select 1 from pts_hml.decisoes d where d.tarefa = t.id and d.decidido_em is null
             and (d.motivo in ('aprovacao', 'limite_tentativas', 'limite_custo', 'sem_revisor') or (d.motivo = 'impedimento' and d.criado_em > coalesce(u.nova, '-infinity'))))
       and (p.agente <> 'desenvolvedor-3' or coalesce(pts_hml.cfg('d3_despertar')->'projetos' ? t.projeto and pts_hml.cfg('d3_despertar')->'ativo' = 'true'::jsonb, false))
       -- com ordem válida dele esperando, o caminho é aquela ordem, não uma nova
       and not exists (select 1 from pts_hml.ordens o where o.para = p.agente and o.tipo <> 'controle' and o.estado = 'pendente' and coalesce(o.expira_em, 'infinity') > now())
     group by 1)
  select p.janela, p.agente, p.motivo, greatest(p.livre_em, least(ord.desde, tar.desde)), (p.s->>'saldo')::int, coalesce(ord.lista, '[]'), coalesce(tar.lista, '[]'),
      (select coalesce(max(o.id), 0) || '.' || coalesce(max(a.id), 0) from pts_hml.ordens o left join pts_hml.ordem_atividade a on a.ordem = o.id and a.fase in ('conclusao', 'impedimento')
        where o.para = p.agente or p.escopo ? o.tarefa)
      || '.' || (select coalesce(max(o.id), 0) from pts_hml.ordens o where o.para = p.agente and o.tipo <> 'controle' and o.estado in ('pendente', 'impedida') and o.expira_em <= now()), coalesce(-p.deleg, p.janela)
    from pode p left join ord using (agente) left join tar using (agente) $$;

-- a última vez em que a Joana viu ou mexeu na fila (p_tudo = false), ou usou o conector para qualquer coisa (true)
create function retomada_d8.joana_em(p_tudo boolean) returns timestamptz language sql stable set search_path = pg_catalog, pg_temp as $$
  select greatest(
    (select max(l.quando) from public.mcp_log l join public.mcp_acessos m on m.user_id = l.user_id and m.papel = 'joana' where l.quando > now() - interval '48 hours' and l.ferramenta <> '_conexao'
        and (p_tudo or (l.ok and l.ferramenta in ('estado_operacional', 'central_fila', 'central_janela', 'central_retomaveis', 'ordem_emitir', 'ordem_retomar_pendente', 'ordem_cancelar')))),
    case when p_tudo then (select max(q.tratada_em) from prova_eventos.dev_fila q) end, '-infinity') $$;

-- quem pode seguir agora, tem trabalho e ainda não foi avisado desta situação
--   liberado: algo ficou livre DEPOIS da última vez em que ela olhou a fila; é o caso de 26/12
--   parado:   ela já podia seguir, ninguém está trabalhando nos assuntos da janela e passaram 30 min
create function retomada_d8.prontos() returns table (janela bigint, agente text, porque text) language sql stable set search_path = pg_catalog, pg_temp as $$
  select s.janela, s.agente, case when s.liberado_em > v.em then 'liberado' else 'parado' end
    from retomada_d8.situacao() s cross join (select retomada_d8.joana_em(false) em) v
   where s.motivo is null and (s.ordens <> '[]' or s.tarefas <> '[]')
     and not exists (select 1 from retomada_d8.chaves c where c.janela = s.chave and c.agente = s.agente and c.marca = s.marca)
     and case when s.liberado_em > v.em then s.liberado_em <= now() - make_interval(mins => retomada_d8.prazo('carencia'))
         else v.em <= now() - make_interval(mins => retomada_d8.prazo('parada'))
           and not exists (select 1 from pts_hml.ordens o join pts_hml.janelas j on j.id = s.janela where o.tipo <> 'controle' and o.estado in ('acionada', 'recebida', 'em_execucao') and (j.agentes ? o.para or j.escopo ? o.tarefa)) end $$;

-- o aviso ainda vale? Vale enquanto pelo menos um dos avisados continua livre, com trabalho e na mesma situação
create function retomada_d8.vale(p_aviso bigint) returns boolean language sql stable set search_path = pg_catalog, pg_temp as $$
  select exists (select 1 from retomada_d8.situacao() s join retomada_d8.chaves c on c.janela = s.chave and c.agente = s.agente and c.marca = s.marca
    where c.aviso = p_aviso and s.motivo is null and (s.ordens <> '[]' or s.tarefas <> '[]')) $$;

-- fatos do momento. Só códigos conferidos no formato e textos fixos: nada escrito por agente entra no evento
create function retomada_d8.dados(p_aviso bigint, p_porque text) returns jsonb language sql stable set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('aviso', p_aviso, 'porque', p_porque, 'texto', 'Há trabalho autorizado parado e desenvolvedor liberado. Este evento não autoriza nada e não é uma ordem. '
      || 'Leia estado_operacional antes de agir. Código em "ordens": retomar essa mesma ordem com ordem_retomar_pendente, nunca emitir outra. Código em "tarefas": dar o próximo passo só se ele já estiver definido e autorizado; uma ordem por passo. '
      || 'Sem próximo passo, não emitir nada. Em qualquer caso, confirmar com estudio_confirmar.',
    'desenvolvedores', (select jsonb_agg(jsonb_build_object('agente', s.agente, 'saldo', s.saldo, 'liberado_em', to_char(s.liberado_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
        'janela', (select case when j.ordem_id ~ '^ORD-\d{8}-[0-9A-Z]{8}$' then j.ordem_id end from pts_hml.janelas j where j.id = s.janela),
        'janela_ate', (select to_char(j.fim at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') from pts_hml.janelas j where j.id = s.janela),
        'ordens', (select coalesce(jsonb_agg(x), '[]') from jsonb_array_elements_text(s.ordens) x where x ~ '^ORD-\d{8}-[0-9A-Z]{8}$'),
        'tarefas', (select coalesce(jsonb_agg(x), '[]') from jsonb_array_elements_text(s.tarefas) x where x ~ '^TSK-\d{8}-[0-9A-Z]{6}$')) order by s.agente)
      from retomada_d8.situacao() s join retomada_d8.chaves c on c.janela = s.chave and c.agente = s.agente and c.marca = s.marca where c.aviso = p_aviso and s.motivo is null and (s.ordens <> '[]' or s.tarefas <> '[]'))) $$;

create function retomada_d8.token() returns text language sql volatile set search_path = pg_catalog, pg_temp as $$ select encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'utf8')), 'hex') $$;
create function retomada_d8.sha(t text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$ select encode(sha256(convert_to(t, 'utf8')), 'hex') $$;

-- entrega: só para quem assinou solutions.estudio.retomada; com duas conversas assinadas, só a mais recente. Devolve o número de pedidos feitos (0 ou 1)
create function retomada_d8.enviar(p_aviso bigint, p_lembrete int) returns int language plpgsql set search_path = pg_catalog, pg_temp as $$
declare a prova_eventos.assinaturas; v prova_eventos.envios; m record; eid text; tok text := retomada_d8.token(); d jsonb; begin
  -- já entregue, ou nas mãos da nova tentativa do D1 (1 a 4 tentativas) enquanto o endereço vale: nada a fazer
  for m in select e.event_id, e.pedido_em, x.id, x.tentativas, x.status_http, x.entregue_em, s.cancelada_em is null and s.refresh_before > now() viva
             from retomada_d8.envios e join prova_eventos.envios x on x.event_id = e.event_id join prova_eventos.assinaturas s on s.id = x.assinatura where e.aviso = p_aviso and e.lembrete = p_lembrete loop
    if m.entregue_em is not null then return 0; end if;
    if not m.viva or m.tentativas >= 5 or coalesce(m.status_http, 0) in (410, 413) then continue; end if;
    if m.tentativas > 0 or m.pedido_em > clock_timestamp() - interval '3 minutes' then return 0; end if;
    update prova_eventos.envios set token_sha = retomada_d8.sha(tok) where id = m.id; update retomada_d8.envios set pedido_em = clock_timestamp() where event_id = m.event_id;   -- pedido que se perdeu: o mesmo código
    perform retomada_d8.chamar(m.id, tok); return 1;
  end loop;
  select * into a from prova_eventos.assinaturas s where s.nome = 'solutions.estudio.retomada' and s.cancelada_em is null and s.verificada_em is not null and s.refresh_before > now() order by s.verificada_em desc, s.criada_em desc, s.id limit 1;
  if a.id is null then return 0; end if;
  eid := 'evt_est_' || left(retomada_d8.sha('retomada|' || (select instalacao from retomada_d8.estado) || '|' || a.id || '|' || p_aviso || '|' || p_lembrete), 24);
  d := retomada_d8.dados(p_aviso, (select dados->>'porque' from retomada_d8.avisos where id = p_aviso)) || jsonb_build_object('lembrete', p_lembrete);
  insert into prova_eventos.envios (event_id, assinatura, corpo, token_sha) values (eid, a.id, jsonb_build_object('eventId', eid, 'name', a.nome,
      'timestamp', to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'data', d, 'cursor', null)::text, retomada_d8.sha(tok)) on conflict (event_id) do nothing returning * into v;
  if v.id is null then   -- este endereço esgotou as tentativas: o mesmo código, no máximo de hora em hora, enquanto o aviso valer
    update retomada_d8.envios set pedido_em = clock_timestamp() where event_id = eid and pedido_em < clock_timestamp() - interval '1 hour';
    if not found then return 0; end if;
    update prova_eventos.envios set token_sha = retomada_d8.sha(tok) where event_id = eid returning * into v; perform retomada_d8.chamar(v.id, tok); return 1; end if;
  insert into retomada_d8.envios (event_id, aviso, lembrete) values (eid, p_aviso, p_lembrete);
  perform retomada_d8.chamar(v.id, tok); return 1; end $$;
create function retomada_d8.chamar(p_envio bigint, p_tok text) returns void language plpgsql set search_path = pg_catalog, pg_temp as $$ begin
  perform net.http_post(url := (retomada_d8.cfg('funcoes') #>> '{}') || '/mcp-eventos-prova/despachar', body := jsonb_build_object('envio', p_envio, 'token', p_tok),
    headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 15000); end $$;

-- para os envios destes avisos que ainda não chegaram, inclusive a nova tentativa do D1 (5 tentativas é como ele marca o que não se repete) e o pedido a caminho (o token muda)
create function retomada_d8.encerrar(p_aviso bigint, p_motivo text) returns void language plpgsql set search_path = pg_catalog, pg_temp as $$ begin
  update prova_eventos.envios v set tentativas = greatest(v.tentativas, 5), token_sha = retomada_d8.sha(retomada_d8.token()), erro = 'encerrado: ' || p_motivo
    from retomada_d8.envios e where e.event_id = v.event_id and e.aviso = p_aviso and v.entregue_em is null;
  update retomada_d8.avisos set encerrado_em = clock_timestamp(), motivo = p_motivo where id = p_aviso and encerrado_em is null; end $$;

create function retomada_d8.ciclo() returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r jsonb := '{"ligado": true}'; w record; e record; n int := 0; id_ bigint; pq text; espera text; begin
  if not pg_try_advisory_xact_lock(hashtext('d8-retomada')) then return jsonb_build_object('ocupado', true); end if;
  if not retomada_d8.ligado() then return jsonb_build_object('ligado', false); end if;   -- depois da trava: o ciclo seguinte ao desligamento já não envia
  -- 1. o aviso aberto (no máximo um): confirmado, perdeu o sentido, pede nova entrega ou o único lembrete
  for w in select * from retomada_d8.avisos where encerrado_em is null order by id for update loop
    select bool_or(x.confirmado_em is not null) conf, min(x.entregue_em) filter (where z.lembrete = 0) primeira, max(z.lembrete) lemb, bool_or(z.lembrete = 1 and x.entregue_em is not null) lembrado
      into e from retomada_d8.envios z join prova_eventos.envios x on x.event_id = z.event_id where z.aviso = w.id;
    if e.conf then perform retomada_d8.encerrar(w.id, 'confirmado pela Joana');
    elsif not retomada_d8.vale(w.id) then perform retomada_d8.encerrar(w.id, 'a situação mudou');
    elsif e.primeira is null then n := n + retomada_d8.enviar(w.id, 0);
    elsif e.lembrado then if w.criado_em < now() - interval '1 hour' then perform retomada_d8.encerrar(w.id, 'sem confirmação depois do lembrete'); end if;
    elsif retomada_d8.joana_em(false) > e.primeira then perform retomada_d8.encerrar(w.id, 'a Joana já olhou a fila depois do aviso');
    elsif e.primeira < now() - make_interval(mins => retomada_d8.prazo('lembrete')) then n := n + retomada_d8.enviar(w.id, 1); end if;
  end loop;
  -- 2. aviso novo
  espera := case
    when not exists (select 1 from retomada_d8.prontos()) then 'nada parado'
    when exists (select 1 from retomada_d8.avisos where encerrado_em is null) then 'aviso anterior aberto'
    when exists (select 1 from retomada_d8.avisos where criado_em > now() - make_interval(mins => retomada_d8.prazo('entre'))) then 'aviso recente'
    when retomada_d8.joana_em(true) > now() - make_interval(mins => retomada_d8.prazo('ativa')) then 'Joana em atividade'
    when exists (select 1 from prova_eventos.dev_fila q where q.tratada_em is null and q.entrou_em > now() - make_interval(mins => retomada_d8.prazo('evento_aberto'))) then 'evento de desenvolvedor aberto'
    when not exists (select 1 from prova_eventos.assinaturas s where s.nome = 'solutions.estudio.retomada' and s.cancelada_em is null and s.verificada_em is not null and s.refresh_before > now()) then 'Joana sem assinatura' end;
  if espera is null then
    select case when bool_or(p.porque = 'liberado') then 'liberado' else 'parado' end into pq from retomada_d8.prontos() p;
    insert into retomada_d8.avisos (dados) values (jsonb_build_object('porque', pq)) returning id into id_;
    -- entram todos os que podem seguir agora, não só quem disparou: quem já está neste aviso não gera outro
    insert into retomada_d8.chaves (janela, agente, marca, aviso) select s.chave, s.agente, s.marca, id_ from retomada_d8.situacao() s where s.motivo is null and (s.ordens <> '[]' or s.tarefas <> '[]') on conflict do nothing;
    update retomada_d8.avisos set dados = retomada_d8.dados(id_, pq) where id = id_;
    n := n + retomada_d8.enviar(id_, 0); r := r || jsonb_build_object('aviso', id_);
  end if;
  r := r || jsonb_build_object('pedidos', n, 'espera', espera);
  update retomada_d8.estado set ciclo_em = clock_timestamp(), resultado = r where id = 1; return r; end $$;

do $$ declare f regprocedure; begin for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'retomada_d8'::regnamespace loop
  execute format('revoke all on function %s from public, anon, authenticated, service_role', f); end loop; end $$;
commit;
