-- ---------- c8_dispensa: esta entrega já foi conferida pela auditoria nativa, e nenhum fato autenticado posterior desmentiu isso? ----------
-- Só leitura. Quem pergunta é o motor (aviso de agente parado), o vigia (reabertura do item) e c8_conciliar (antes de confirmar a gravação).
-- A PROVA, como antes: tarefa em "executada"; o item mais novo do revisor é o que c8_conciliar reteve citando este parecer; o evento da cadeia
-- cita as mesmas duas fases; as duas têm hash conferido; a da execução é a última dela, e a do parecer é APROVADO. Dúvida na prova = falsa.
-- O QUE A DERRUBA depois: entrega nova ou CORRIGIR do auditor, desde que autênticos. Ordem só emitida, em curso, vencida, impedida ou cancelada,
-- novo APROVADO e parecer inválido não são fato contra a entrega: a dispensa fica. Auditoria anterior à aprovação já foi superada por ela.
create or replace function pts_hml.c8_dispensa(p_tarefa text) returns boolean language plpgsql stable security invoker set search_path = pts_hml, extensions, pg_temp as $$
declare t pts_hml.tarefas; m text[]; obs text; a pts_hml.ordens; x pts_hml.ordens; fa pts_hml.ordem_atividade; fx pts_hml.ordem_atividade; r record;
  entrega constant text := '^[ \t]*ENTREGA:[ \t]*repo=([\w.-]+/[\w.-]+)[ \t]+ramo=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t\r]*$';
begin
  select * into t from pts_hml.tarefas where id = p_tarefa;
  if t.estado is distinct from 'executada' or t.revisor is null then return false; end if;
  select regexp_match(c.encerrado, '^C-8: retido, parecer nativo (ORD-[0-9]{8}-[0-9A-Z]{8}) fase ([0-9]{1,18}) sha256 ([0-9a-f]{64}) da entrega (ORD-[0-9]{8}-[0-9A-Z]{8})$') into m
    from pts_hml.caixa c where c.tarefa = p_tarefa and c.agente = t.revisor and c.motivo <> 'informar' order by c.id desc limit 1;
  if m is null then return false; end if;
  select * into a from pts_hml.ordens where ordem_id = m[1] and tarefa = p_tarefa and tipo = 'auditar' and estado = 'concluida';
  select * into x from pts_hml.ordens where ordem_id = m[4] and tarefa = p_tarefa and tipo = 'executar' and estado = 'concluida';
  select * into fa from pts_hml.ordem_atividade where ordem = a.id and fase = 'conclusao' and id = m[2]::bigint;   -- a fase citada; parecer refeito depois é fato novo
  select * into fx from pts_hml.ordem_atividade where ordem = x.id and fase = 'conclusao' order by id desc limit 1;
  if fa.id is null or fx.id is null or fa.hash is distinct from m[3] or fa.id < fx.id or fa.detalhe !~ '^\s*PARECER:[ \t]*APROVADO[ \t]' then return false; end if;
  if exists (select 1 from pts_hml.ordem_atividade f where f.id in (fa.id, fx.id) and f.hash is distinct from encode(extensions.digest(coalesce(f.hash_anterior, 'PTS-FASE/1') || '|' || f.ordem || '|' || f.agente || '|' || f.fase
       || '|' || coalesce(f.detalhe, '') || '|' || coalesce(f.sessao, '') || '|' || f.por || '|' || to_char(f.em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'sha256'), 'hex')) then return false; end if;
  select v.dados->>'obs' into obs from pts_hml.eventos v where v.tarefa = p_tarefa and v.tipo = 'estado' order by v.seq desc limit 1;
  if (strpos(obs, 'fase ' || fx.id || ' sha256 ' || fx.hash || ';') > 0 and strpos(obs, 'na ordem ' || a.ordem_id || ', fase ' || fa.id || ' sha256 ' || fa.hash || ',') > 0) is not true then return false; end if;
  -- fatos posteriores, do mais novo ao mais velho: conclusão com hash e selo conferidos, gravada pelo próprio agente da ordem
  for r in select o.ordem_id, o.tipo, f.detalhe from pts_hml.ordens o join pts_hml.ordem_atividade f on f.ordem = o.id and f.fase = 'conclusao' and f.agente = o.para
      where o.tarefa = p_tarefa and o.id > x.id and o.estado not in ('cancelada', 'recusada')
        and (o.tipo = 'executar' or (o.tipo = 'auditar' and f.id > fa.id and o.para in (a.para, pts_hml.cfg('agente_auditoria') #>> '{}')))
        and exists (select 1 from pts_hml.emissores s where s.id = f.por and o.para = any (s.agentes) and (o.tipo = 'executar' or not x.para = any (s.agentes)))
        and o.selo = pts_hml._selo_ordem(o)
        and f.hash = encode(extensions.digest(coalesce(f.hash_anterior, 'PTS-FASE/1') || '|' || f.ordem || '|' || f.agente || '|' || f.fase
          || '|' || coalesce(f.detalhe, '') || '|' || coalesce(f.sessao, '') || '|' || f.por || '|' || to_char(f.em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'sha256'), 'hex')
      order by o.tipo = 'executar' desc, f.id desc loop
    if r.tipo = 'executar' then   -- entrega nova: a aprovada deixou de ser a que vale. Sem uma única linha ENTREGA, não é entrega
      if (select count(*) from regexp_matches(r.detalhe, entrega, 'gn')) = 1 then return false; end if;
      continue;
    end if;
    -- parecer posterior: cabeçalho único, desta ordem e do commit desta entrega; o mais novo que for autêntico decide
    m := regexp_match(r.detalhe, '^\s*PARECER:[ \t]*(APROVADO|CORRIGIR)[ \t]+ordem=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t]+parecer=([\w.-]+/[\w.-]+@[0-9a-f]{40}/\S+)[ \t]+sha256=([0-9a-f]{64})(?:\s|$)');
    continue when m is null or array_length(string_to_array(r.detalhe, 'PARECER:'), 1) <> 2 or m[2] <> r.ordem_id or m[3] is distinct from (regexp_match(fx.detalhe, entrega, 'n'))[3];
    -- só o "não" explícito da Central descarta o parecer; sem resposta sobre a assinatura, um CORRIGIR conta
    continue when (public.pts_central_d4('parecer_autenticado', jsonb_build_object('codigo', r.ordem_id))->>'autenticado')::boolean is false;
    return m[1] = 'APROVADO';
  end loop;
  return true;
exception when others then return false;   -- o motor atende todas as tarefas: um defeito aqui não pode pará-lo
end $$;
