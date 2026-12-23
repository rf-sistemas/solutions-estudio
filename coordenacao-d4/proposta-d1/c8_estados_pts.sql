-- PROPOSTA AO D1 (dono de pts_hml.registrar_evento) — NÃO APLICADA. C-8: regra de estados no PTS para as tarefas da coordenação.
-- Só atinge tarefa ligada a proposta (pts_hml.d4_co_itens); as outras seguem como hoje.
--   em_execucao                       só com a ordem de execução recebida na Central
--   executada                         só com linha ENTREGA numa conclusão; em item de REVISÃO, com a ordem de revisão concluída (N-6)
--   em_teste e aguardando_aprovacao   só com o APROVADO do D3, autenticado (Ed25519), para o commit da última entrega
-- Quem chama é o coordenador, a cada rodada (pts_d4_coordenacao 'estados'). Quem registra é a Central, a partir dos fatos dela (d4_c8_registrar), citando a ordem e o commit; repetir não duplica. Ela usa os
-- emissores que já existem, com os projetos que já têm: nenhum ganha projeto novo. Sem emissor autorizado, o estado não anda e o motivo aparece.
-- Aplicar depois de d4_coordenacao.sql. Volta: c8_estados_pts_volta.sql
begin;
create or replace function pts_hml.d4_c8_fatos(p_tarefa text) returns jsonb language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare rec text; ent record; rev text; c jsonb; pa jsonb;
begin
  if not exists (select 1 from pts_hml.d4_co_itens where tarefa = p_tarefa) then return null; end if;
  select o.ordem_id into rec from pts_hml.ordens o join pts_hml.ordem_atividade a on a.ordem = o.id and a.fase = 'recebida' where o.tarefa = p_tarefa and o.tipo in ('executar','revisar') order by a.id limit 1;
  select o.ordem_id, substring(a.detalhe from '(?n)^[ \t]*ENTREGA:.* commit=([0-9a-f]{40})[ \t\r]*$') commit into ent from pts_hml.ordens o join pts_hml.ordem_atividade a on a.ordem = o.id and a.fase = 'conclusao'
   where o.tarefa = p_tarefa and o.tipo = 'executar' and a.detalhe ~ '(?n)^[ \t]*ENTREGA:[ \t]*repo=' order by a.id desc limit 1;
  -- N-6: item de revisão não tem entrega nem auditoria; o fato é a conclusão da própria ordem
  if exists (select 1 from pts_hml.d4_co_itens it join pts_hml.d4_co_propostas y on y.codigo = it.proposta join lateral jsonb_array_elements(y.itens) v on (v->>'n')::int = it.n where it.tarefa = p_tarefa and v->>'tipo' = 'revisar') then
    select o.ordem_id into rev from pts_hml.ordens o where o.tarefa = p_tarefa and o.tipo = 'revisar' and o.estado = 'concluida' order by o.id desc limit 1;
    return jsonb_build_object('revisao', true, 'recebida', coalesce(rec, rev), 'entrega', rev, 'falta', 'item de revisão termina em executada: não há entrega para auditar nem publicar');
  end if;
  c := pts_hml.d4_conteudo_central(p_tarefa);
  pa := case when not c ? 'erro' then pts_hml.d4_co_parecer(c#>>'{parecer,ordem}') end;
  return jsonb_build_object('recebida', coalesce(rec, ent.ordem_id), 'entrega', ent.ordem_id, 'commit', ent.commit,
    'parecer', case when (pa->>'valido')::boolean and pa->>'veredito' = 'APROVADO' and pa->>'commit' = ent.commit then c#>>'{parecer,ordem}' end, 'arquivo', pa->>'parecer', 'sha256', pa->>'sha256', 'falta', coalesce(c->>'erro', pa->>'motivo'));
end $$;
create or replace function pts_hml.d4_c8_motivo(p_tarefa text, p_para text) returns text language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare f jsonb;
begin
  if p_para not in ('em_execucao','executada','em_teste','aguardando_aprovacao') then return null; end if;
  f := pts_hml.d4_c8_fatos(p_tarefa);
  if f is null then return null; end if;
  return case when p_para = 'em_execucao' and f->>'recebida' is null then 'C-8: nenhuma ordem desta tarefa foi recebida na Central'
    when p_para = 'executada' and f->>'entrega' is null then case when f ? 'revisao' then 'C-8: a ordem de revisão ainda não foi concluída' else 'C-8: não há ENTREGA desta tarefa na Central' end
    when p_para in ('em_teste','aguardando_aprovacao') and f->>'parecer' is null then 'C-8: ' || coalesce(f->>'falta', 'falta o parecer APROVADO autenticado do D3 para a última entrega') end;
end $$;
do $$ declare d text := pg_get_functiondef('pts_hml.registrar_evento(text,text,integer,text,timestamp with time zone,jsonb,text)'::regprocedure);
  a text := $a$    -- R-PTS-03 presa à entrega atual (E-N1/E-N2)$a$;
  b text := $b$    if pts_hml.d4_c8_motivo(p_tarefa, para) is not null then return jsonb_build_object('status',409,'erro',pts_hml.d4_c8_motivo(p_tarefa, para)); end if;
    -- R-PTS-03 presa à entrega atual (E-N1/E-N2)$b$;
begin
  if position('d4_c8_motivo' in d) > 0 then raise notice 'já aplicado'; return; end if;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'NÃO APLICADO: registrar_evento não é a versão esperada'; end if;
  execute replace(d, a, b);
end $$;
-- a mesma regra para qualquer outro caminho de gravação
create or replace function pts_hml.d4_c8_trava() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare m text;
begin
  if new.tipo = 'estado' then m := pts_hml.d4_c8_motivo(new.tarefa, new.dados->>'estado'); if m is not null then raise exception '%', m using errcode = '42501'; end if; end if;
  return new;
end $$;
drop trigger if exists d4_c8_trava on pts_hml.eventos;
create trigger d4_c8_trava before insert on pts_hml.eventos for each row execute function pts_hml.d4_c8_trava();
-- a Central registra. Para de avançar no primeiro estado que ainda não tem fato; devolve o que gravou e o que falta.
create or replace function pts_hml.d4_c8_registrar(p_tarefa text) returns jsonb language plpgsql security definer set search_path = pts_hml, extensions, pg_temp as $$
declare t pts_hml.tarefas; f jsonb; ev jsonb; r jsonb; por text; em text; feitos jsonb := '[]'::jsonb; obs text; para text;
begin
  select * into t from pts_hml.tarefas where id = p_tarefa for update;
  f := pts_hml.d4_c8_fatos(p_tarefa);
  if f is null then return jsonb_build_object('status',404,'erro','tarefa fora da coordenação'); end if;
  for k in 1..8 loop
    select * into t from pts_hml.tarefas where id = p_tarefa;
    para := case t.estado when 'atribuida' then 'em_execucao' when 'em_execucao' then 'executada' when 'executada' then 'em_teste' when 'em_teste' then 'aguardando_aprovacao' end;
    exit when para is null;
    if pts_hml.d4_c8_motivo(p_tarefa, para) is not null then return jsonb_build_object('status',200,'gravados',feitos,'falta',pts_hml.d4_c8_motivo(p_tarefa, para)); end if;
    obs := 'Central: ordem ' || (case para when 'em_execucao' then f->>'recebida' when 'executada' then f->>'entrega' else f->>'parecer' end) || case when para <> 'em_execucao' and f->>'commit' is not null then ', commit ' || (f->>'commit') else '' end;
    por := case when para in ('em_execucao','executada') then t.executor else t.revisor end;
    ev := jsonb_build_object('tipo','estado','estado',para,'obs',obs);
    if para = 'aguardando_aprovacao' then   -- R-PTS-03: teste e evidência da entrega atual, que são o próprio parecer do D3
      if (pts_hml._entrega_atual(p_tarefa)->>'teste_revisor') is distinct from 'aprovado' then ev := jsonb_build_object('tipo','teste','testes',jsonb_build_object('resultado','aprovado','obs',obs));
      elsif coalesce((pts_hml._entrega_atual(p_tarefa)->>'evidencias')::int, 0) = 0 then ev := jsonb_build_object('tipo','evidencia','evidencia',jsonb_build_object('ref',f->>'arquivo','sha256',f->>'sha256')); end if;
    end if;
    select e.id into em from pts_hml.emissores e where por = any (e.agentes) and e.ativo and t.projeto = any (e.projetos) order by e.id limit 1;
    if em is null then return jsonb_build_object('status',200,'gravados',feitos,'falta','C-8: nenhum emissor de ' || coalesce(por, '?') || ' está autorizado no projeto ' || t.projeto || ' (decisão do Renato)'); end if;
    r := pts_hml.registrar_evento(em, p_tarefa, t.seq + 1, por, now(), ev, null);
    if (r->>'status')::int <> 201 then return jsonb_build_object('status',200,'gravados',feitos,'falta',r->>'erro'); end if;
    feitos := feitos || jsonb_build_object('tipo', ev->>'tipo', 'estado', ev->>'estado', 'obs', obs);
  end loop;
  return jsonb_build_object('status',200,'gravados',feitos);
end $$;
revoke all on function pts_hml.d4_c8_fatos(text), pts_hml.d4_c8_motivo(text, text), pts_hml.d4_c8_trava(), pts_hml.d4_c8_registrar(text) from public, anon, authenticated, service_role;
commit;
