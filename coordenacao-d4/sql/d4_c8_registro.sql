-- D4 · registro automático de estados e trava única (C-8, P-9) — LABORATÓRIO, NÃO APLICADO NO HML.
-- Adotado da proposta do D1 @93cb811 (custodia/integracao-d4/c8_registro_regra_unica.sql), sem mudar o código. Substitui proposta-d1/c8_estados_pts.sql, retirada.
-- Quem chama é o coordenador, a cada rodada (pts_d4_coordenacao 'estados').
-- Uma regra só: pts_hml.d1_fato_estado (custodia/sql/d1_custodia_estados.sql, do D1). Aqui ficam só o que é do D4:
--   d4_c8_motivo     = o erro da regra do D1 (sem regra própria; d4_c8_fatos deixa de existir)
--   d4_c8_trava      = a mesma regra em QUALQUER gravação de estado (fecha P-9 / DE-06)
--   d4_c8_registrar  = a Central registra, pelos fatos que a regra devolve (ordem, commit, parecer, arquivo, sha256)
-- O registrar_evento NÃO recebe trecho do D4: a checagem já está lá pela troca do D1 (e o estado gravado cita o fato).
-- Ordem: decisão segura → coordenação → D1 (d1_custodia_estados.sql) → este. Volta: d4_c8_registro_volta.sql, antes da volta do D1.
begin;
create or replace function pts_hml.d4_c8_motivo(p_tarefa text, p_para text) returns text language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select case when f ? 'erro' then 'C-8: ' || (f->>'erro') end from (select pts_hml.d1_fato_estado(p_tarefa, p_para) f) x $$;
create or replace function pts_hml.d4_c8_trava() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare m text;
begin
  if new.tipo = 'estado' and coalesce(new.dados->>'estado', '') in ('em_execucao', 'executada', 'em_teste', 'aguardando_aprovacao') then
    m := pts_hml.d4_c8_motivo(new.tarefa, new.dados->>'estado');
    if m is not null then raise exception '%', m using errcode = '42501'; end if;
  end if;
  return new;
end $$;
drop trigger if exists d4_c8_trava on pts_hml.eventos;
create trigger d4_c8_trava before insert on pts_hml.eventos for each row execute function pts_hml.d4_c8_trava();
-- a Central registra: para no primeiro estado sem fato e devolve o que gravou e o que falta. Item de revisão (N-6) para em 'executada'.
create or replace function pts_hml.d4_c8_registrar(p_tarefa text) returns jsonb language plpgsql security definer set search_path = pts_hml, extensions, pg_temp as $$
declare t pts_hml.tarefas; f jsonb; ev jsonb; r jsonb; por text; em text; feitos jsonb := '[]'::jsonb; obs text; para text; ent jsonb;
begin
  if not exists (select 1 from pts_hml.d4_co_itens where tarefa = p_tarefa) then return jsonb_build_object('status',404,'erro','tarefa fora da coordenação'); end if;
  for k in 1..8 loop
    select * into t from pts_hml.tarefas where id = p_tarefa for update;
    para := case t.estado when 'atribuida' then 'em_execucao' when 'em_execucao' then 'executada' when 'executada' then 'em_teste' when 'em_teste' then 'aguardando_aprovacao' end;
    exit when para is null;
    f := pts_hml.d1_fato_estado(p_tarefa, para);
    if f ? 'erro' then return jsonb_build_object('status',200,'gravados',feitos,'falta','C-8: ' || (f->>'erro')); end if;
    obs := 'Central: ' || concat_ws(', ', 'ordem ' || (f#>>'{fato,ordem}'), 'commit ' || (f#>>'{fato,commit}'), 'parecer ' || (f#>>'{fato,parecer}'));
    por := case when para in ('em_execucao','executada') then t.executor else t.revisor end;
    ev := jsonb_build_object('tipo','estado','estado',para,'obs',obs);
    if para = 'aguardando_aprovacao' then   -- R-PTS-03: teste e evidência da entrega atual = o próprio parecer autenticado do D3
      ent := pts_hml._entrega_atual(p_tarefa);
      if (ent->>'teste_revisor') is distinct from 'aprovado' then ev := jsonb_build_object('tipo','teste','testes',jsonb_build_object('resultado','aprovado','obs',obs));
      elsif coalesce((ent->>'evidencias')::int, 0) = 0 then ev := jsonb_build_object('tipo','evidencia','evidencia',jsonb_build_object('ref',f#>>'{fato,arquivo}','sha256',f#>>'{fato,sha256}')); end if;
    end if;
    select e.id into em from pts_hml.emissores e where por = any (e.agentes) and e.ativo and t.projeto = any (e.projetos) order by e.id limit 1;
    if em is null then return jsonb_build_object('status',200,'gravados',feitos,'falta','C-8: nenhum emissor de ' || coalesce(por, '?') || ' está autorizado no projeto ' || t.projeto || ' (decisão do Renato)'); end if;
    r := pts_hml.registrar_evento(em, p_tarefa, t.seq + 1, por, now(), ev, null);
    if (r->>'status')::int <> 201 then return jsonb_build_object('status',200,'gravados',feitos,'falta',r->>'erro'); end if;
    feitos := feitos || jsonb_build_object('tipo', ev->>'tipo', 'estado', ev->>'estado', 'obs', obs);
  end loop;
  return jsonb_build_object('status',200,'gravados',feitos);
end $$;
drop function if exists pts_hml.d4_c8_fatos(text);
revoke all on function pts_hml.d4_c8_motivo(text, text), pts_hml.d4_c8_trava(), pts_hml.d4_c8_registrar(text) from public, anon, authenticated, service_role;
commit;
