-- Joana nativa · REGISTROS REAIS por tarefa (D1, 26/12/2026, ORD-20261226-SPK1M337, TSK-20261226-CN5MWS / TSK-20261225-WR6XAD). LABORATÓRIO, NÃO APLICADO.
-- O estado da tarefa no Maestro (PTS) não anda com a ordem: "atribuida" continua "atribuida" depois de o D1 concluir e o D3 aprovar. A nativa lia o painel
-- (só o PTS) e as 2 últimas concluídas por desenvolvedor, sem nada que ligasse a tarefa às ordens dela. Esta porta entrega, por tarefa, as duas fontes juntas.
-- SÓ LEITURA e aditivo: uma função nova; nenhuma tabela, gatilho, configuração ou função existente muda. Volta: registros_reais_volta.sql.
-- Só service_role, e só quando quem abriu o PEDIDO é o titular (mesma regra de joana_integral_estado). Texto de ordem ou de agente não sai daqui: só campos fechados.
begin;
do $$ begin
  if to_regprocedure('public.joana_integral_registros(jsonb)') is not null then raise exception 'PARAR: registros reais já instalados'; end if;
  if to_regprocedure('public.joana_integral_estado(jsonb)') is null or to_regprocedure('joana_memoria._servico()') is null or to_regprocedure('pts_hml._joana_nome(text)') is null
     or to_regclass('estudio_joana.encaminhamentos') is null or to_regclass('pts_hml.ordem_atividade') is null or to_regclass('pts_hml.acionamentos_central') is null then
    raise exception 'PARAR: falta a base da nativa (v1.8.2) ou da Central'; end if;
end $$;
-- p = {protocolo, seq, tarefas?: [TSK-…]}   (tarefas: as que a ferramenta consultar_maestro devolveu; ordena na frente, não dá acesso a mais nada)
-- L-2 (parecer D3 d9f3e1f): motivo do retorno automático em espera desta tarefa, se o retorno nativo estiver instalado (sem ele, nulo)
create or replace function joana_memoria._reg_ciclo(p_tarefa text) returns text language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $f$
declare m text; begin
  if to_regclass('joana_memoria.retornos') is null then return null; end if;
  execute 'select left(r.motivo, 300) from joana_memoria.retornos r where r.tarefa = $1 and r.estado = ''aguardando'' order by r.atividade desc limit 1' into m using p_tarefa;
  return m;
end $f$;
revoke all on function joana_memoria._reg_ciclo(text) from public, anon, authenticated;
create function public.joana_integral_registros(p jsonb) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $f$
declare pd estudio_joana.pedidos; ev estudio_joana.eventos; titular text; agora timestamptz := now(); saida jsonb; n_total int; t jsonb; o jsonb; ts jsonb := '[]'; os jsonb; ok boolean;
begin
  if not joana_memoria._servico() then return jsonb_build_object('status', 403, 'erro', 'só a função do Estúdio'); end if;
  select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
  if pd.protocolo is null then return jsonb_build_object('status', 404, 'erro', 'protocolo inexistente'); end if;
  select * into ev from estudio_joana.eventos where protocolo = pd.protocolo and seq = (p->>'seq')::bigint;
  if ev.seq is null or ev.autor <> 'solicitante' then return jsonb_build_object('status', 404, 'erro', 'mensagem inexistente'); end if;
  select valor #>> '{}' into titular from joana_memoria.config where chave = 'renato_uid';
  if titular is null or pd.solicitante is null or pd.solicitante::text <> titular then return jsonb_build_object('status', 200, 'autorizado', false, 'lido_em', agora); end if;

  with cit as (select distinct m[1] cod from regexp_matches(upper(coalesce(ev.texto, '')), '(TSK-[0-9]{8}-[0-9A-Z]{6}|ORD-[0-9]{8}-[0-9A-Z]{8})', 'g') m
               union select x from jsonb_array_elements_text(case when jsonb_typeof(p->'tarefas') = 'array' then p->'tarefas' else '[]' end) x),
    alvo as (   -- 1 citada na mensagem · 2 encaminhada por este pedido · 3 com ordem em 48 h · 4 em execução, teste ou decisão no Maestro (o painel não lista 'executada' nem 'em_teste')
      select cod tarefa, 1 g from cit where cod like 'TSK-%'
      union all select o1.tarefa, 1 from cit join pts_hml.ordens o1 on o1.ordem_id = cit.cod where o1.tipo <> 'controle'
      union all select e.tarefa, 2 from estudio_joana.encaminhamentos e where e.protocolo = pd.protocolo
      union all select o2.tarefa, 3 from pts_hml.ordens o2 where o2.tipo <> 'controle' and o2.criada_em > agora - interval '48 hours'
      union all select t4.id, 4 from pts_hml.tarefas t4 where t4.estado in ('em_execucao', 'executada', 'em_teste', 'aguardando_aprovacao') and t4.executor !~ '-teste$'),
    uni as (select a.tarefa, min(a.g) g, bool_or(a.g = 2) do_pedido from alvo a where a.tarefa is not null group by 1),
    lig as (select u.*, tf.estado, tf.projeto, tf.executor, tf.atualizado_em, left(coalesce(tf.envelope #>> '{tarefa,titulo}', ''), 120) titulo, tf.envelope #>> '{tarefa,demanda}' demanda,
              greatest(tf.atualizado_em, (select max(o3.criada_em) from pts_hml.ordens o3 where o3.tarefa = u.tarefa and o3.tipo <> 'controle')) mexida
              from uni u join pts_hml.tarefas tf on tf.id = u.tarefa),
    num as (select l.*, row_number() over (order by l.g, l.mexida desc nulls last, l.tarefa) n from lig l)
  select (select count(*) from num), coalesce(jsonb_agg(jsonb_build_object('tarefa', n1.tarefa, 'titulo', n1.titulo, 'projeto', n1.projeto, 'executor', n1.executor, 'demanda', n1.demanda,
      'citada', n1.g = 1, 'do_pedido', n1.do_pedido, 'estado_maestro', n1.estado, 'ciclo', joana_memoria._reg_ciclo(n1.tarefa), 'atualizada_em', n1.atualizado_em,   -- L-2
      'ordens_total', (select count(*) from pts_hml.ordens c where c.tarefa = n1.tarefa and c.tipo <> 'controle'),
      'ordens', (select coalesce(jsonb_agg(q.x order by q.id desc), '[]') from (select o4.id, jsonb_build_object('codigo', o4.ordem_id, 'para', o4.para, 'tipo', o4.tipo, 'estado', o4.estado,
            'finalidade', pts_hml._joana_nome(substring(o4.texto from '^\[finalidade: *([a-z0-9-]{1,60})\]')), 'emitida_em', o4.criada_em, 'expira_em', o4.expira_em, 'vencida', coalesce(o4.expira_em <= agora, false),
            'acionada_em', (select min(ac.em) from pts_hml.acionamentos_central ac where ac.ordem = o4.id and ac.resultado = 'aceito'),
            'ultima_fase', (select jsonb_build_object('fase', f.fase, 'em', f.em) from pts_hml.ordem_atividade f where f.ordem = o4.id and f.por <> 'central' order by f.id desc limit 1),
            'concluida_em', case when o4.estado = 'concluida' then c.em end,
            -- só os cabeçalhos fechados da conclusão (linha ENTREGA e cabeçalho PARECER); o resto do texto do agente não sai
            'entrega', case when o4.estado = 'concluida' and o4.tipo = 'executar' then (select jsonb_build_object('ramo', m[1], 'commit', m[2]) from regexp_match(c.detalhe::text, 'ENTREGA: repo=[\w.-]+/[\w.-]+ ramo=(entrega/[a-z0-9-]+) commit=([0-9a-f]{40})') m where m is not null and m[1] = 'entrega/' || lower(o4.ordem_id)) end,
            'parecer', case when o4.estado = 'concluida' and o4.tipo = 'auditar' then (select jsonb_build_object('veredito', m[1], 'commit', m[3]) from regexp_match(c.detalhe::text, '^\s*PARECER:[ \t]*(APROVADO|CORRIGIR)[ \t]+ordem=(\S+)[ \t]+commit=([0-9a-f]{40})\y') m where m is not null and m[2] = o4.ordem_id) end) x
          from pts_hml.ordens o4 left join lateral (select a.em, a.detalhe from pts_hml.ordem_atividade a where a.ordem = o4.id and a.fase = 'conclusao' order by a.id desc limit 1) c on true
          where o4.tarefa = n1.tarefa and o4.tipo <> 'controle' order by o4.id desc limit 6) q)) order by n1.n), '[]')
    into n_total, saida from num n1 where n1.n <= 12;

  -- o veredito só vale se chegou pelo canal assinado do D3 (a mesma conferência do retorno nativo); sem resposta da conferência, não vale
  for t in select x from jsonb_array_elements(saida) x loop
    os := '[]';
    for o in select x from jsonb_array_elements(t->'ordens') x loop
      if jsonb_typeof(o->'parecer') = 'object' then
        begin ok := coalesce((public.pts_central_d4('parecer_autenticado', jsonb_build_object('codigo', o->>'codigo'))->>'autenticado')::boolean, false); exception when others then ok := false; end;
        o := jsonb_set(o, '{parecer,autenticado}', to_jsonb(ok)); end if;
      os := os || jsonb_build_array(o);
    end loop;
    ts := ts || jsonb_build_array(jsonb_set(t, '{ordens}', os));
  end loop;
  return jsonb_build_object('status', 200, 'autorizado', true, 'lido_em', agora, 'total', n_total, 'tarefas', ts);
end $f$;
revoke all on function public.joana_integral_registros(jsonb) from public, anon, authenticated;
grant execute on function public.joana_integral_registros(jsonb) to service_role;
commit;
