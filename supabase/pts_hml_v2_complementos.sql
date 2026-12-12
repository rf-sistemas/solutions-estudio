-- PTS 1.2 · registro de homologação — v2, complementos aplicados em 12/12/2026 (OD 007)
-- (migrations pts_hml_v2_agentes_teste, pts_hml_v2_motor_agendado, pts_hml_v2_batimento_por_agente)

-- caixa: item novo substitui só o item aberto do MESMO agente; entrega para revisão também avisa a auditoria independente
create or replace function pts_hml.caixa_substitui() returns trigger language plpgsql set search_path = pts_hml, pg_catalog as $$
begin
  update pts_hml.caixa set recebido_em = now(), encerrado = 'substituido pelo item ' || new.id
   where tarefa = new.tarefa and agente = new.agente and recebido_em is null and id <> new.id;
  if new.motivo = 'auditar' and pts_hml.cfg('agente_auditoria') is not null and (pts_hml.cfg('agente_auditoria') #>> '{}') <> new.agente then
    insert into pts_hml.caixa (agente, tarefa, motivo, dados) values (pts_hml.cfg('agente_auditoria') #>> '{}', new.tarefa, 'informar',
      jsonb_build_object('aviso','entrega pronta para auditoria independente', 'item_revisor', new.id));
  end if;
  return new;
end $$;
insert into pts_hml.config values ('agente_auditoria', '"desenvolvedor-3"') on conflict (chave) do nothing;

-- agentes de teste do Estúdio: emissores teste-executor (exec-teste) e teste-revisor (rev-teste), só projeto teste;
-- token e chave HMAC gerados no próprio banco (Vault pts_hml_token:<emissor>, pts_hml_hmac:<emissor>:k1)
-- cadastro de agentes: exec-teste e rev-teste (webhook → functions/v1/pts-agente-teste), ia-propria (pts_envelope, inativo),
-- desenvolvedor-2 (manual), desenvolvedor-3 (github_dispatch, inativo), motor-solutions (manual, inativo — custo de API),
-- fantasma-teste (webhook para endpoint inexistente) e lento-teste (manual com prazo de 1 min) para provar indisponível e parado.

-- motor a cada minuto (pg_cron)
create extension if not exists pg_cron;
select cron.schedule('pts-hml-motor', '* * * * *', $$select pts_hml.motor_ciclo()$$);

-- sinal de vida por agente (quem assinou o evento), não por emissor
drop trigger if exists batimento_no_log on pts_hml.api_log;
create or replace function pts_hml.batimento_no_evento() returns trigger language plpgsql set search_path = pts_hml, pg_catalog as $$
begin
  update pts_hml.agentes set ultimo_batimento = new.gravado_em,
    situacao = case when situacao in ('indisponivel','desconhecido','parado') then 'disponivel' else situacao end
   where id = new.por;
  return new;
end $$;
create trigger batimento_no_evento after insert on pts_hml.eventos for each row execute function pts_hml.batimento_no_evento();
