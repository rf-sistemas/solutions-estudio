-- PTS 1.2 · registro de homologação — v2 (OD 007, Entrega 2: motor de automação). 12/12/2026.
-- O registro guarda a tarefa; o MOTOR aciona o agente de verdade (chamada HTTP ao endpoint do agente),
-- confere se ele aceitou, cobra quem parou e leva ao Renato só o que é decisão.

create table if not exists pts_hml.agentes (
  id text primary key,                         -- id do ator no PTS (ia-propria, motor-solutions, teste-executor…)
  emissor text not null references pts_hml.emissores(id),
  modo text not null check (modo in ('pts_envelope','webhook','github_dispatch','manual')),
  endpoint text,                               -- URL do agente (pts_envelope/webhook) ou owner/repo (github_dispatch)
  ativo boolean not null default true,
  prazo_aceite_min int not null default 10,    -- sem aceite nesse prazo: agente parado
  prazo_execucao_min int not null default 120, -- em execução sem nenhum evento nesse prazo: agente parado
  max_acionamentos int not null default 3,     -- falhas seguidas até marcar indisponível
  ultimo_batimento timestamptz,
  situacao text not null default 'desconhecido' check (situacao in ('desconhecido','disponivel','indisponivel','parado')),
  obs text, criado_em timestamptz not null default now());

create table if not exists pts_hml.acionamentos (
  id bigint generated always as identity primary key,
  caixa_id bigint not null references pts_hml.caixa(id), agente text not null, tarefa text not null, tentativa int not null,
  req_id bigint, enviado_em timestamptz not null default now(),
  resultado text not null default 'pendente' check (resultado in ('pendente','aceito','falhou')),
  status_http int, resposta text, concluido_em timestamptz);
create index if not exists acion_pend on pts_hml.acionamentos (resultado) where resultado = 'pendente';

create table if not exists pts_hml.motor_log (
  id bigint generated always as identity primary key, em timestamptz not null default clock_timestamp(), resumo jsonb not null);
drop trigger if exists motor_log_imutavel on pts_hml.motor_log;
create trigger motor_log_imutavel before update or delete or truncate on pts_hml.motor_log for each statement execute function pts_hml.imutavel();

insert into pts_hml.config values ('motor_base_pts', '"https://lxotkjkthjviuectamtl.supabase.co/functions/v1/pts-hml"'),
  ('motor_timeout_s', '120') on conflict (chave) do nothing;

-- batimento: toda chamada autenticada de um emissor conta como sinal de vida dos agentes dele
create or replace function pts_hml.batimento_no_log() returns trigger language plpgsql as $$
begin
  if new.emissor is not null and coalesce(new.status, 0) < 500 then
    update pts_hml.agentes set ultimo_batimento = new.em,
      situacao = case when situacao in ('indisponivel','desconhecido') then 'disponivel' else situacao end
     where emissor = new.emissor;
  end if;
  return new;
end $$;
drop trigger if exists batimento_no_log on pts_hml.api_log;
create trigger batimento_no_log after insert on pts_hml.api_log for each row execute function pts_hml.batimento_no_log();

-- mensagem que o motor entrega ao agente (selada pelo Estúdio, R-PTS-07)
create or replace function pts_hml._mensagem(c pts_hml.caixa, a pts_hml.agentes, p_tentativa int) returns jsonb language plpgsql as $$
declare t pts_hml.tarefas;
begin
  select * into t from pts_hml.tarefas where id = c.tarefa;
  if a.modo = 'pts_envelope' then
    -- compatível com a IAP (POST /ia/v1/tarefas): o envelope PTS 1.2 da tarefa, selado pelo Estúdio
    return pts_hml._selar('solutions-estudio', t.envelope);
  end if;
  return pts_hml._selar('solutions-estudio', jsonb_build_object(
    'tipo','pts.caixa', 'protocolo','PTS/1.2', 'item', c.id, 'motivo', c.motivo, 'agente', c.agente, 'tentativa', p_tentativa,
    'dados', c.dados, 'tarefa', jsonb_build_object('id', t.id, 'projeto', t.projeto, 'estado', t.estado, 'proximo_seq', t.seq + 1,
       'executor', t.executor, 'revisor', t.revisor, 'titulo', t.envelope #>> '{tarefa,titulo}', 'descricao', t.envelope #>> '{tarefa,descricao}'),
    'registro', pts_hml.cfg('motor_base_pts') #>> '{}',
    'em', to_char(now() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')));
end $$;

create or replace function pts_hml._acionar(c pts_hml.caixa, a pts_hml.agentes, p_tentativa int) returns bigint language plpgsql security definer as $$
declare corpo jsonb := pts_hml._mensagem(c, a, p_tentativa); req bigint; tok text; url text;
  h jsonb := jsonb_build_object('Content-Type','application/json','X-PTS-Item', c.id::text, 'Idempotency-Key', 'caixa-' || c.id || '-' || p_tentativa);
begin
  if a.modo = 'pts_envelope' then
    url := rtrim(a.endpoint, '/') || '/ia/v1/tarefas';
  elsif a.modo = 'webhook' then
    url := a.endpoint;
  elsif a.modo = 'github_dispatch' then
    select decrypted_secret into tok from vault.decrypted_secrets where name = 'pts_motor_github_token';
    if tok is null then return null; end if;     -- sem token do GitHub: o acionamento falha e vira pendência do Renato
    url := 'https://api.github.com/repos/' || a.endpoint || '/dispatches';
    h := h || jsonb_build_object('Authorization','Bearer ' || tok, 'Accept','application/vnd.github+json', 'User-Agent','solutions-estudio-motor');
    corpo := jsonb_build_object('event_type','pts-caixa','client_payload', corpo);
  else return null; end if;
  select net.http_post(url := url, body := corpo, headers := h, timeout_milliseconds := 15000) into req;
  return req;
end $$;

-- um ciclo do motor: confere respostas, aciona o que está esperando, cobra quem parou
create or replace function pts_hml.motor_ciclo() returns jsonb language plpgsql security definer as $$
declare r record; c pts_hml.caixa; a pts_hml.agentes; n_resp int := 0; n_env int := 0; n_falha int := 0; n_indisp int := 0; n_parado int := 0;
  tent int; ult pts_hml.acionamentos; req bigint; resumo jsonb; timeout_s int := (pts_hml.cfg('motor_timeout_s'))::text::int;
begin
  -- 1) respostas dos acionamentos
  for r in select ac.*, hr.status_code, left(hr.content, 500) conteudo, hr.error_msg
             from pts_hml.acionamentos ac left join net._http_response hr on hr.id = ac.req_id
            where ac.resultado = 'pendente' loop
    if r.status_code is not null or r.error_msg is not null then
      update pts_hml.acionamentos set status_http = r.status_code, resposta = coalesce(r.conteudo, r.error_msg), concluido_em = now(),
        resultado = case when r.status_code between 200 and 299 or r.status_code = 409 then 'aceito' else 'falhou' end where id = r.id;
      n_resp := n_resp + 1;
      if r.status_code between 200 and 299 or r.status_code = 409 then
        update pts_hml.caixa set recebido_em = now(), encerrado = 'aceito pelo agente (motor, HTTP ' || r.status_code || ')'
         where id = r.caixa_id and recebido_em is null;
        update pts_hml.agentes set situacao = 'disponivel', ultimo_batimento = now() where id = r.agente;
      else n_falha := n_falha + 1; end if;
    elsif r.enviado_em < now() - make_interval(secs => timeout_s) then
      update pts_hml.acionamentos set resultado = 'falhou', resposta = 'sem resposta em ' || timeout_s || ' s', concluido_em = now() where id = r.id;
      n_falha := n_falha + 1;
    end if;
  end loop;
  -- 2) itens da caixa esperando agente automático
  for c in select cx.* from pts_hml.caixa cx join pts_hml.agentes ag on ag.id = cx.agente
            where cx.recebido_em is null and ag.ativo and ag.modo <> 'manual' order by cx.id loop
    select * into a from pts_hml.agentes where id = c.agente;
    select * into ult from pts_hml.acionamentos where caixa_id = c.id order by id desc limit 1;
    select count(*) into tent from pts_hml.acionamentos where caixa_id = c.id;
    continue when ult.id is not null and ult.resultado = 'pendente';
    if tent >= a.max_acionamentos then
      if a.situacao <> 'indisponivel' then update pts_hml.agentes set situacao = 'indisponivel' where id = a.id; end if;
      if not exists (select 1 from pts_hml.decisoes where tarefa = c.tarefa and motivo = 'agente_indisponivel' and decidido_em is null) then
        insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (c.tarefa, 'agente_indisponivel',
          'O agente ' || a.id || ' não aceitou o item ' || c.id || ' (' || c.motivo || ') em ' || tent || ' acionamentos. Última resposta: ' || coalesce(ult.status_http::text, '-') || ' ' || coalesce(left(ult.resposta, 120), ''));
        n_indisp := n_indisp + 1;
      end if;
      continue;
    end if;
    -- espera crescente entre tentativas: 1, 2, 4… minutos
    continue when ult.id is not null and ult.concluido_em > now() - make_interval(mins => power(2, tent - 1)::int);
    req := pts_hml._acionar(c, a, tent + 1);
    insert into pts_hml.acionamentos (caixa_id, agente, tarefa, tentativa, req_id, resultado, resposta, concluido_em)
      values (c.id, a.id, c.tarefa, tent + 1, req, case when req is null then 'falhou' else 'pendente' end,
              case when req is null then 'sem meio de acionamento configurado (ex.: token do GitHub)' end, case when req is null then now() end);
    n_env := n_env + 1;
  end loop;
  -- 3) agente parado: item aceito/esperando além do prazo, ou execução sem eventos além do prazo
  for r in select t.id tarefa, t.estado, t.executor, t.revisor, ag.id agente, ag.prazo_aceite_min, ag.prazo_execucao_min,
                  (select max(gravado_em) from pts_hml.eventos ev where ev.tarefa = t.id) ultimo_evento
             from pts_hml.tarefas t join pts_hml.agentes ag on ag.id = case when t.estado in ('executada','em_teste') then t.revisor else t.executor end
            where t.estado in ('atribuida','em_execucao','executada','em_teste') and t.bloqueio is null and ag.ativo loop
    if (r.estado in ('atribuida','executada') and r.ultimo_evento < now() - make_interval(mins => r.prazo_aceite_min + r.prazo_execucao_min))
       or (r.estado in ('em_execucao','em_teste') and r.ultimo_evento < now() - make_interval(mins => r.prazo_execucao_min)) then
      if not exists (select 1 from pts_hml.decisoes where tarefa = r.tarefa and motivo = 'agente_parado' and decidido_em is null) then
        insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (r.tarefa, 'agente_parado',
          'O agente ' || r.agente || ' está sem atividade na tarefa (estado ' || r.estado || ') desde ' || to_char(r.ultimo_evento at time zone 'America/Bahia', 'DD/MM HH24:MI') || '.');
        update pts_hml.agentes set situacao = 'parado' where id = r.agente;
        n_parado := n_parado + 1;
      end if;
    end if;
  end loop;
  resumo := jsonb_build_object('respostas', n_resp, 'acionados', n_env, 'falhas', n_falha, 'indisponiveis', n_indisp, 'parados', n_parado);
  if n_resp + n_env + n_falha + n_indisp + n_parado > 0 then insert into pts_hml.motor_log (resumo) values (resumo); end if;
  return resumo;
end $$;

do $$ declare f record; begin
 for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='pts_hml' loop
   execute format('alter function %s set search_path = pts_hml, extensions, pg_catalog', f.sig);
 end loop; end $$;
revoke all on all functions in schema pts_hml from public, anon, authenticated;
revoke all on all tables in schema pts_hml from public, anon, authenticated;
