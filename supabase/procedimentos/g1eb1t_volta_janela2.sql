-- VOLTA da janela personalizada (TSK-20261217-G1EB1T): devolve a central ao estado de 17/12/2026 (v5.10 no ar).
-- O pts_central_janela abaixo é o texto EXATO lido do banco solutions-estudio em 17/12/2026 (md5 de pg_get_functiondef
-- 1d8882fd65d8094b28a65ab310ced0e5); o _janela_imutavel é o da v5.8 (md5 b4ba97421305920bca467e6303d19b40, igual no ar).
-- As colunas novas de pts_hml.janelas (versao, escopo, teto24) e a política em pts_hml.config ficam: são aditivas e não
-- mudam nada com o código antigo. Depois da volta, reimplantar a pts-hml v2.12 (import do commit 56ce71c).
-- G-1 (parecer D3): a volta RECUSA rodar com janela aberta — o código antigo trocaria a quantidade assinada pelo limite_dia do canal.
-- Antes: select public.pts_central_janela('encerrar', '{"motivo":"volta da janela2"}');
begin;
do $$ begin
  if exists (select 1 from pts_hml.janelas where encerrada_em is null) then
    raise exception 'volta recusada: há janela aberta (%). Encerre antes: select public.pts_central_janela(''encerrar'', ''{"motivo":"volta"}'');',
      (select ordem_id from pts_hml.janelas where encerrada_em is null limit 1);
  end if;
end $$;
drop trigger if exists acionamento_guarda on pts_hml.acionamentos_central;
drop trigger if exists acionamento_imutavel on pts_hml.acionamentos_central;
drop trigger if exists acionamento_sem_truncate on pts_hml.acionamentos_central;
drop trigger if exists politica_auditada on pts_hml.config;
drop function if exists pts_hml._acionamento_guarda();
drop function if exists pts_hml._acionamento_imutavel();
drop function if exists pts_hml._politica_auditada();
drop function if exists pts_hml._central_saldo(text);
drop function if exists pts_hml._central_politica(text);
drop function if exists pts_hml._janela_consome(pts_hml.acionamentos_central);
drop function if exists pts_hml._fixture_local();

CREATE OR REPLACE FUNCTION pts_hml._janela_imutavel()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if tg_op = 'DELETE' then raise exception 'janela não se apaga'; end if;
  if old.encerrada_em is not null or new.ordem_id <> old.ordem_id or new.ord <> old.ord or new.agentes <> old.agentes or new.fim <> old.fim or new.inicio <> old.inicio
    then raise exception 'janela só muda para encerrar'; end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.pts_central_janela(op text, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pts_hml', 'pg_temp'
AS $function$
declare j pts_hml.janelas; a text; ant jsonb := '{}'::jsonb; r record; n int; feitas jsonb := '[]'::jsonb;
begin
  if op = 'abrir' then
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
      update pts_hml.ordens set reacionar = true where para = a and estado = 'pendente' and tipo <> 'controle' and ord is not null and coalesce(expira_em, now() + interval '1 day') > now();
    end loop;
    return jsonb_build_object('status',201,'janela',j.ordem_id,'agentes',j.agentes,'fim',j.fim);
  elsif op = 'encerrar' then
    select * into j from pts_hml.janelas where encerrada_em is null;
    if j.id is null then return jsonb_build_object('status',404,'erro','nenhuma janela aberta'); end if;
    return pts_hml.janela_fechar(j.id, coalesce(p->>'motivo','encerrada pelo Renato'));
  elsif op = 'ciclo' then
    for j in select * from pts_hml.janelas where encerrada_em is null loop
      if j.fim <= now() then feitas := feitas || pts_hml.janela_fechar(j.id, 'fim do prazo assinado');
      else
        n := 0;
        for a in select jsonb_object_keys(j.agentes) loop
          if (select count(*) from pts_hml.acionamentos_central x where x.agente = a and x.em >= j.inicio) < (j.agentes->>a)::int
             or exists (select 1 from pts_hml.ordens o where o.para = a and (o.estado in ('acionada','recebida','em_execucao') or (o.estado = 'pendente' and o.reacionar))) then n := n + 1; end if;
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
end $function$
;
revoke all on function public.pts_central_janela(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_central_janela(text, jsonb) to service_role;
commit;
