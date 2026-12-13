-- PTS registro v5.2 (OD 016 · M-09, lado do registro): item aceito pelo revisor não é dado como atendido sem resposta.
-- Se o revisor/auditor aceitou o item (HTTP 2xx ou "recebido") e não gravou nenhum evento na tarefa depois disso,
-- e a tarefa continua esperando a revisão (executada), o registro reabre o item (novo item na caixa, com reenvio_de),
-- no máximo 'vigia_reenvios_max' vezes por tarefa. Esgotado, abre decisão 'agente_parado' para o Renato.
-- Não altera motor_ciclo nem nenhuma função existente; roda no próprio cron do motor (job separado, a cada 5 min).
insert into pts_hml.config (chave, valor) values ('vigia_sem_resposta_min', '15'::jsonb), ('vigia_reenvios_max', '2'::jsonb)
  on conflict (chave) do nothing;

create or replace function pts_hml.vigia_sem_resposta() returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare r record; n_reab int := 0; n_dec int := 0; nreenv int;
  espera int := coalesce((pts_hml.cfg('vigia_sem_resposta_min'))::text::int, 15);
  maxr int := coalesce((pts_hml.cfg('vigia_reenvios_max'))::text::int, 2);
begin
  for r in select distinct on (cx.tarefa, cx.agente) cx.*
             from pts_hml.caixa cx join pts_hml.tarefas t on t.id = cx.tarefa
            where cx.motivo in ('auditar','revisar') and cx.recebido_em is not null
              and t.estado = 'executada' and t.bloqueio is null and t.revisor = cx.agente
            order by cx.tarefa, cx.agente, cx.id desc loop
    continue when r.recebido_em > now() - make_interval(mins => espera);
    continue when r.encerrado like 'substituido%' or r.encerrado like 'tarefa em%';
    continue when exists (select 1 from pts_hml.eventos ev where ev.tarefa = r.tarefa and ev.por = r.agente and ev.gravado_em >= r.recebido_em);
    continue when exists (select 1 from pts_hml.caixa x where x.tarefa = r.tarefa and x.agente = r.agente and x.recebido_em is null);
    select count(*) into nreenv from pts_hml.caixa x where x.tarefa = r.tarefa and x.agente = r.agente and x.dados ? 'reenvio_de';
    if nreenv < maxr then
      insert into pts_hml.caixa (agente, tarefa, motivo, dados) values (r.agente, r.tarefa, r.motivo,
        coalesce(r.dados, '{}'::jsonb) || jsonb_build_object('reenvio_de', r.id, 'aviso',
          'o item ' || r.id || ' foi aceito em ' || to_char(r.recebido_em at time zone 'America/Bahia', 'DD/MM HH24:MI') ||
          ' e ficou sem resposta; responda com a revisão ou com nota/"impedido" (M-09)'));
      n_reab := n_reab + 1;
    elsif not exists (select 1 from pts_hml.decisoes where tarefa = r.tarefa and motivo = 'agente_parado' and decidido_em is null) then
      insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (r.tarefa, 'agente_parado',
        'O revisor ' || r.agente || ' aceitou o item ' || r.id || ' e não respondeu, mesmo após ' || nreenv || ' reenvio(s).');
      n_dec := n_dec + 1;
    end if;
  end loop;
  if n_reab + n_dec > 0 then insert into pts_hml.motor_log (resumo) values (jsonb_build_object('vigia_reabertos', n_reab, 'vigia_decisoes', n_dec)); end if;
  return jsonb_build_object('reabertos', n_reab, 'decisoes', n_dec);
end $$;
revoke all on function pts_hml.vigia_sem_resposta() from public, anon, authenticated;
-- agenda (pg_cron), separada do motor
select cron.unschedule('pts-hml-vigia') where exists (select 1 from cron.job where jobname = 'pts-hml-vigia');
select cron.schedule('pts-hml-vigia', '*/5 * * * *', $c$select pts_hml.vigia_sem_resposta()$c$);
