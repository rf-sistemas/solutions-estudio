-- VOLTA da v5.11 (ORD-20261215-Z22CPK2T). Só homologação. Roda em UMA transação; se algo falhar, nada muda.
-- ANTES: voltar a função pts-hml para a versão do od015 (sem central_v511.ts), senão as rotas novas chamam a porta que some aqui.
-- O que volta: porta pts_central_v511, gatilhos e funções novas, _central_impedir (texto exato da v5.10) e central_ciclo (texto exato
-- da v5.7). A tabela de travas (estado operacional) é apagada: a v5.10 não tem trava.
-- O que FICA (inerte, para não perder registro): colunas novas de ordens/acionamentos (com padrão), as linhas de atividade com as fases
-- novas (imutáveis — por isso o check de fase continua aceitando 'aguardando','sinal','trava'), mensagens, histórico, âncoras e tokens
-- usados (tabelas fechadas, sem rota), e as chaves novas de config. A fórmula do hash das fases não mudou na v5.11, então a conferência
-- da v5.7 (pts_central_v57 'conferir_fases') continua valendo para ordens criadas sob a v5.11.
begin;
do $$ begin
  if exists (select 1 from pts_hml.ordens where estado in ('acionada','recebida','em_execucao')) then
    raise exception 'há ordem em andamento; encerre ou espere antes da volta (a trava some na volta)'; end if;
end $$;
-- as cascas somem e as portas anteriores voltam ao nome original (mesmas permissões)
do $$ begin
  if to_regprocedure('public.pts_central_v510(text,jsonb)') is not null then
    drop function public.pts_central(text, jsonb); alter function public.pts_central_v510(text, jsonb) rename to pts_central; end if;
  if to_regprocedure('public.pts_central_v57_base(text,jsonb)') is not null then
    drop function public.pts_central_v57(text, jsonb); alter function public.pts_central_v57_base(text, jsonb) rename to pts_central_v57; end if;
end $$;
drop function if exists public.pts_central_v511(text, jsonb);
drop function if exists pts_hml._central_ciclo_v511();
drop function if exists pts_hml._central_resultado(bigint, int, text);
drop function if exists pts_hml._central_ancorar(bigint);
drop function if exists pts_hml._central_quem(jsonb);
drop trigger if exists ordens_central_trava on pts_hml.ordens;
drop trigger if exists ordens_central_ancora on pts_hml.ordens;
drop trigger if exists ordem_atividade_a_ancora on pts_hml.ordem_atividade;
drop function if exists pts_hml._central_trava_ordem();
drop function if exists pts_hml._central_ancora_ordem();
drop function if exists pts_hml._fase_ancora();
drop table if exists pts_hml.central_travas;
update pts_hml.ordens set proxima_em = null, aviso_espera = null where proxima_em is not null or aviso_espera is not null;

-- texto exato da v5.10
create or replace function pts_hml._central_impedir(o pts_hml.ordens, p_motivo text, p_detalhe text) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare t pts_hml.tarefas; nota boolean := false;
begin
  perform pts_hml._fase(o.id, o.para, 'impedimento', 'central: ' || p_detalhe, null, 'central');
  update pts_hml.ordens set reacionar = false where id = o.id;
  insert into pts_hml.alertas (chave, tipo, agente, ordem, detalhe) values ('impedida:' || o.id || ':' || p_motivo || ':' || o.reacionamentos, 'ordem_impedida', o.para, o.id,
    'ordem ' || o.ordem_id || ' impedida pela central (' || p_motivo || '): ' || p_detalhe) on conflict (chave) do nothing;
  begin   -- a nota não pode derrubar a central: se o registro recusar, o impedimento e o alerta já ficaram gravados
    select * into t from pts_hml.tarefas where id = o.tarefa;
    if t.id is not null then
      perform pts_hml.registrar_evento('solutions-estudio', t.id, t.seq + 1, 'orquestrador', now(), jsonb_build_object('tipo','nota','texto',
        'Central → Joana: a ordem ' || o.ordem_id || ' para ' || o.para || ' foi IMPEDIDA (' || p_motivo || '): ' || p_detalhe ||
        '. Não houve acionamento. Para tentar de novo: nova ordem assinada dentro de uma janela aberta.'), null);
      nota := true;
    end if;
  exception when others then nota := false;
  end;
  return jsonb_build_object('acionar', false, 'motivo', p_motivo, 'impedida', true, 'nota_joana', nota);
end $$;
revoke all on function pts_hml._central_impedir(pts_hml.ordens, text, text) from public, anon, authenticated;

-- texto exato da v5.7
create or replace function pts_hml.central_ciclo() returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare r record; n_imp int := 0; n_rea int := 0; n_falha int := 0; n_al int := 0; prazo int := coalesce((pts_hml.cfg('central_prazo_sessao_min'))::text::int, 20);
  v jsonb := coalesce(pts_hml.cfg('vigia_universal_min'), '{}'::jsonb);
begin
  for r in select * from pts_hml.acionamentos_central where resultado = 'pendente' and em < now() - interval '2 minutes' loop
    update pts_hml.acionamentos_central set resultado = 'falhou', resposta = 'sem resultado registrado em 2 min', concluido_em = now() where id = r.id;
    perform pts_hml._fase(r.ordem, r.agente, 'acionamento_falhou', 'sem resultado do acionamento em 2 min', null, 'central');
    n_falha := n_falha + 1;
  end loop;
  -- (4) retomada automática limitada a 1
  for r in select o.* from pts_hml.ordens o where o.estado = 'acionada' and o.atualizada_em < now() - make_interval(mins => prazo) loop
    if r.reacionamentos < 1 then
      perform pts_hml._fase(r.id, r.para, 'retomada', 'sem sessão em ' || prazo || ' min: reacionamento automático 1 de 1', null, 'central');
      update pts_hml.ordens set reacionamentos = reacionamentos + 1, reacionar = true, estado = 'pendente' where id = r.id;
      n_rea := n_rea + 1;
    else
      perform pts_hml._fase(r.id, r.para, 'impedimento', 'sem sessão depois do reacionamento automático; precisa do Renato', null, 'central');
      if not exists (select 1 from pts_hml.decisoes where tarefa = r.tarefa and motivo = 'agente_parado' and decidido_em is null) then
        insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (r.tarefa, 'agente_parado', 'Ordem ' || r.ordem_id || ' para ' || r.para || ' ficou sem sessão mesmo após reacionar.');
      end if;
      n_imp := n_imp + 1;
    end if;
  end loop;
  -- (3) vigia universal
  for r in select o.* from pts_hml.ordens o left join pts_hml.canais c on c.agente = o.para
            where o.estado = 'pendente' and o.tipo <> 'controle' and not coalesce(c.ativo, false) and o.criada_em < now() - make_interval(mins => coalesce((v->>'pendente_sem_canal')::int, 30)) loop
    insert into pts_hml.alertas (chave, tipo, agente, ordem, detalhe) values ('pendente:' || r.id, 'pendente_sem_canal', r.para, r.id,
      'ordem ' || r.ordem_id || ' pendente há mais de ' || coalesce((v->>'pendente_sem_canal')::int, 30) || ' min e o canal do agente está desligado') on conflict (chave) do nothing;
    if found then n_al := n_al + 1; end if;
  end loop;
  for r in select o.* from pts_hml.ordens o where o.estado = 'acionada'
             and o.atualizada_em < now() - make_interval(mins => coalesce((v->>'sem_recebida')::int, 5)) loop
    insert into pts_hml.alertas (chave, tipo, agente, ordem, detalhe) values ('semrecebida:' || r.id || ':' || r.reacionamentos, 'sem_recebida', r.para, r.id,
      'ordem ' || r.ordem_id || ' acionada há mais de ' || coalesce((v->>'sem_recebida')::int, 5) || ' min sem "recebida"') on conflict (chave) do nothing;
    if found then n_al := n_al + 1; end if;
  end loop;
  for r in select cx.* from pts_hml.caixa cx join pts_hml.agentes a on a.id = cx.agente and a.modo = 'manual'
            where cx.recebido_em is null and cx.criado_em < now() - make_interval(mins => coalesce((v->>'recado_parado')::int, 30)) loop
    insert into pts_hml.alertas (chave, tipo, agente, caixa, detalhe) values ('recado:' || r.id, 'recado_parado', r.agente, r.id,
      'recado ' || r.motivo || ' na caixa de ' || r.agente || ' (tarefa ' || r.tarefa || ') parado: nota não desperta agente; para acionar, use ordem assinada') on conflict (chave) do nothing;
    if found then n_al := n_al + 1; end if;
  end loop;
  return jsonb_build_object('impedidas', n_imp, 'reacionar', n_rea, 'acionamentos_sem_resultado', n_falha, 'alertas', n_al);
end $$;
revoke all on function pts_hml.central_ciclo() from public, anon, authenticated;
notify pgrst, 'reload schema';
commit;
