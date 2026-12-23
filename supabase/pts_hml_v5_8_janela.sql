-- PTS registro v5.8 (OD 016 · parecer D3 FMSYECVE): JANELA de acionamento assinada pelo Renato, com desligamento automático.
-- Sem janela aberta, nenhum canal fica ligado. A janela liga só os canais listados, com o teto dado por agente, até o fim assinado
-- (máx. 12 h). Fecha sozinha: no fim, ou quando cada agente já foi acionado o número de vezes do teto e não tem ordem em andamento.
-- Fechar (pelo painel ou pelo ciclo) desliga os canais e devolve o teto anterior. Só uma janela aberta por vez.

create table if not exists pts_hml.janelas (
  id bigserial primary key, ordem_id text unique not null, ord jsonb not null, assinatura jsonb not null, humano text not null,
  agentes jsonb not null, anterior jsonb not null, inicio timestamptz not null default now(), fim timestamptz not null,
  encerrada_em timestamptz, motivo_fim text);
alter table pts_hml.janelas enable row level security;
revoke all on pts_hml.janelas from public, anon, authenticated;
create or replace function pts_hml._janela_imutavel() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'janela não se apaga'; end if;
  if old.encerrada_em is not null or new.ordem_id <> old.ordem_id or new.ord <> old.ord or new.agentes <> old.agentes or new.fim <> old.fim or new.inicio <> old.inicio
    then raise exception 'janela só muda para encerrar'; end if;
  return new;
end $$;
drop trigger if exists janelas_imutavel on pts_hml.janelas;
create trigger janelas_imutavel before update or delete on pts_hml.janelas for each row execute function pts_hml._janela_imutavel();

create or replace function pts_hml.janela_fechar(p_id bigint, p_motivo text) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare j pts_hml.janelas; a text;
begin
  select * into j from pts_hml.janelas where id = p_id and encerrada_em is null for update;
  if j.id is null then return jsonb_build_object('status',404,'erro','janela inexistente ou já encerrada'); end if;
  for a in select jsonb_object_keys(j.agentes) loop
    update pts_hml.canais set ativo = false, limite_dia = coalesce((j.anterior->a->>'limite_dia')::int, limite_dia) where agente = a;
  end loop;
  update pts_hml.janelas set encerrada_em = now(), motivo_fim = left(p_motivo, 200) where id = p_id;
  return jsonb_build_object('status',200,'janela',j.ordem_id,'motivo',p_motivo);
end $$;

create or replace function public.pts_central_janela(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare j pts_hml.janelas; a text; ant jsonb := '{}'::jsonb; r record; n int; feitas jsonb := '[]'::jsonb;
begin
  if op = 'abrir' then   -- a função já conferiu a assinatura (passkey do Renato) e leu os agentes/tetos do texto assinado
    if exists (select 1 from pts_hml.janelas where encerrada_em is null) then return jsonb_build_object('status',409,'erro','já há uma janela aberta; encerre antes'); end if;
    if (p->>'fim')::timestamptz <= now() then return jsonb_build_object('status',409,'erro','fim da janela já passou'); end if;
    for a in select jsonb_object_keys(p->'agentes') loop
      select * into r from pts_hml.canais where agente = a;
      if r.agente is null then return jsonb_build_object('status',422,'erro','canal inexistente: ' || a); end if;
      if r.tipo <> 'claude_code_api' then return jsonb_build_object('status',422,'erro','canal ' || a || ' não é rotina por API'); end if;
      ant := ant || jsonb_build_object(a, jsonb_build_object('ativo', r.ativo, 'limite_dia', r.limite_dia));
    end loop;
    insert into pts_hml.janelas (ordem_id, ord, assinatura, humano, agentes, anterior, fim)
      values (p->'ord'->>'ordem_id', p->'ord', p->'assinatura', p->>'humano', p->'agentes', ant, (p->>'fim')::timestamptz) returning * into j;
    for a in select jsonb_object_keys(j.agentes) loop
      update pts_hml.canais set ativo = true, limite_dia = (j.agentes->>a)::int where agente = a;
    end loop;
    return jsonb_build_object('status',201,'janela',j.ordem_id,'agentes',j.agentes,'fim',j.fim);
  elsif op = 'encerrar' then
    select * into j from pts_hml.janelas where encerrada_em is null;
    if j.id is null then return jsonb_build_object('status',404,'erro','nenhuma janela aberta'); end if;
    return pts_hml.janela_fechar(j.id, coalesce(p->>'motivo','encerrada pelo Renato'));
  elsif op = 'ciclo' then   -- chamado pelo ciclo da central: fecha no fim ou quando o trabalho da janela terminou
    for j in select * from pts_hml.janelas where encerrada_em is null loop
      if j.fim <= now() then feitas := feitas || pts_hml.janela_fechar(j.id, 'fim do prazo assinado');
      else
        n := 0;
        for a in select jsonb_object_keys(j.agentes) loop
          if (select count(*) from pts_hml.acionamentos_central x where x.agente = a and x.em >= j.inicio) < (j.agentes->>a)::int
             or exists (select 1 from pts_hml.ordens o where o.para = a and o.estado in ('acionada','recebida','em_execucao')) then n := n + 1; end if;
        end loop;
        if n = 0 then feitas := feitas || pts_hml.janela_fechar(j.id, 'trabalho da janela concluído (teto atingido e nada em andamento)'); end if;
      end if;
    end loop;
    return jsonb_build_object('fechadas', feitas);
  elsif op = 'situacao' then
    return jsonb_build_object('aberta', (select jsonb_build_object('janela',ordem_id,'agentes',agentes,'inicio',inicio,'fim',fim) from pts_hml.janelas where encerrada_em is null),
      'ultimas', coalesce((select jsonb_agg(jsonb_build_object('janela',x.ordem_id,'agentes',x.agentes,'inicio',x.inicio,'fim',x.fim,'encerrada_em',x.encerrada_em,'motivo',x.motivo_fim) order by x.id desc)
                           from (select * from pts_hml.janelas order by id desc limit 5) x), '[]'::jsonb));
  end if;
  return jsonb_build_object('status',400,'erro','operação desconhecida');
end $$;
revoke all on function public.pts_central_janela(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_central_janela(text, jsonb) to service_role;
revoke all on function pts_hml.janela_fechar(bigint, text) from public, anon, authenticated;

-- rede de segurança no próprio banco: o ciclo do banco (cron da v5.5, a cada minuto) também fecha janela vencida,
-- mesmo que a função fique fora do ar
create or replace function pts_hml.central_ciclo_janela() returns jsonb language sql security definer set search_path = pts_hml, pg_temp as $$
  select public.pts_central_janela('ciclo', '{}'::jsonb) $$;
select cron.unschedule(jobid) from cron.job where jobname = 'pts-hml-janela';
select cron.schedule('pts-hml-janela', '* * * * *', $c$select pts_hml.central_ciclo_janela()$c$);
