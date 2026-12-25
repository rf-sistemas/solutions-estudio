-- E-1 · fila das auditorias do D3 (D1, parecer D5 sobre 1bf281d). LABORATÓRIO, NÃO APLICADO. Instala e volta sozinha (independente de pn05b.sql e pn10.sql).
-- Defeito: a guarda do despertar do D3 (76db4fc, A-2) só acordava o D3 se a ordem fosse a ÚNICA válida aberta. Com uma 2ª auditoria pendente, a retomada
-- da 1ª era recusada; a Edge já tinha limpado a marca, e a 1ª ficava pendente, sem marca, sem alerta e sem nova tentativa.
-- Correção, em duas partes:
--   1) A-2: só não acorda se houver outra ordem ATIVA do D3 ou outra PENDENTE MAIS ANTIGA. A mais nova espera (a rotina trata a mais antiga primeiro).
--      Muda só a consulta do A-2 em _d3_despertar_recusa; o resto da função é o de 76db4fc, conferido por hash antes de trocar.
--   2) Ordem do D3 em retomada nunca fica parada calada: se o despertar vai recusar, a limpeza da marca é desfeita. A ordem segue "retomada automática
--      pendente" (visível, tentada a cada ciclo); se vencer, o ciclo da Edge a impede com nota à Joana, como hoje.
-- Aditivo além da troca da consulta: 1 função e 1 gatilho em ordens. Volta: e1_d3_fila_volta.sql (põe de volta o texto exato de 76db4fc).
begin;
do $$ begin
  if to_regprocedure('pts_hml.d1_d3_mantem_marca()') is not null then raise exception 'PARAR: E-1 já instalada'; end if;
  if to_regprocedure('pts_hml._d3_despertar_recusa(bigint)') is null then raise exception 'PARAR: falta o despertar do D3 (76db4fc)'; end if;
  if (select md5(prosrc) from pg_proc where oid = 'pts_hml._d3_despertar_recusa(bigint)'::regprocedure) <> '618792a38c538e239b73dae1d386cca8' then
    raise exception 'PARAR: _d3_despertar_recusa não é a de 76db4fc (hash diferente)'; end if;
end $$;
create or replace function pts_hml._d3_despertar_recusa(p_ordem bigint) returns text language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare c jsonb := pts_hml.cfg('d3_despertar'); d jsonb := pts_hml.cfg('d3_direto'); vm int := coalesce((c->>'validade_min')::int, 60); outra text; o pts_hml.ordens; j pts_hml.janelas; em text; n int; r int;
begin
  if (c->'ativo') is distinct from 'true'::jsonb then return 'interruptor d3_despertar desligado'; end if;
  select * into o from pts_hml.ordens where id = p_ordem;
  if o.id is null or o.para <> 'desenvolvedor-3' then return 'ordem inexistente ou de outro agente'; end if;
  if o.tipo <> 'auditar' then return 'só ordem do tipo auditar desperta o D3 (esta é ' || o.tipo || ')'; end if;
  if o.estado <> 'pendente' then return 'a ordem não está pendente (' || o.estado || ')'; end if;
  if o.ord is null or coalesce(jsonb_typeof(o.assinatura), 'null') = 'null' then return 'ordem sem assinatura guardada'; end if;
  if (o.ord->>'ordem_id', o.ord->>'para', o.ord->>'tipo', o.ord->>'tarefa', o.ord->>'texto', o.ord->>'emissor', (o.ord->>'expira_em')::timestamptz)
     is distinct from (o.ordem_id, o.para, o.tipo, o.tarefa, o.texto, o.emissor_ord, o.expira_em) then return 'a linha da ordem difere do conteúdo assinado'; end if;
  if not coalesce(c->'emissores' ? o.emissor_ord, false) then return 'emissor ' || coalesce(o.emissor_ord, '?') || ' não desperta o auditor'; end if;
  if o.expira_em is null or o.expira_em <= now() then return 'ordem sem validade ou vencida'; end if;
  -- A-3: a sessão pode levar 40 min; vencida no meio, a conclusão seria recusada
  if o.expira_em < now() + make_interval(mins => vm) then return 'validade insuficiente: a ordem precisa de pelo menos ' || vm || ' min para a sessão concluir'; end if;
  -- A-2: a rotina lê até 2 ordens válidas, da mais antiga para a mais nova.
  -- E-1 (parecer D5 sobre 1bf281d): só não acorda se houver outra ATIVA (acionada, recebida, em execução) ou outra PENDENTE MAIS ANTIGA.
  -- Uma auditoria mais nova, pendente, espera na fila e não segura a primeira (antes: a 2ª pendente travava a retomada da 1ª, que ficava parada).
  select x.ordem_id into outra from pts_hml.ordens x where x.para = o.para and x.id <> o.id and x.tipo <> 'controle' and x.estado in ('pendente','acionada','recebida','em_execucao')
     and (x.estado <> 'pendente' or x.id < o.id)
     and (x.expira_em is null or x.expira_em > now()) order by x.id limit 1;
  if outra is not null then return 'há outra ordem válida do D3 aberta (' || outra || '); a sessão leria as duas'; end if;
  if not exists (select 1 from pts_hml.tarefas t where t.id = o.tarefa and t.ambiente = 'homologacao' and c->'projetos' ? t.projeto) then return 'tarefa fora dos projetos liberados ou da homologação'; end if;
  select * into j from pts_hml.janelas where encerrada_em is null and fim > now() and agentes ? o.para;
  if j.id is null or not coalesce(j.escopo ? o.tarefa, false) then return 'a janela precisa listar a tarefa no escopo assinado (escopo * não vale para o D3)'; end if;
  -- só acorda quem consegue devolver parecer assinado: canal direto ligado, chave Ed25519 ativa e emissor dentro da validade
  select cc.emissor into em from pts_hml.canais cc join pts_hml.emissores e on e.id = cc.emissor and e.ativo and (e.expira_em is null or e.expira_em > now()) where cc.agente = o.para;
  if em is null or em is distinct from d->>'emissor' or (d->'ativo') is distinct from 'true'::jsonb or (pts_hml.d3_chave_ativa(em)).seq is null then
    return 'canal direto do D3 sem condição de devolver parecer assinado (ligado, chave ativa, emissor válido)'; end if;
  -- idempotência por ordem: 1 despertar + 1 por 'retomada' REGISTRADA (a automática da Central, limitada a 1, ou reabertura assinada)
  select count(*) into n from pts_hml.acionamentos_central x where x.ordem = o.id;
  select count(*) into r from pts_hml.ordem_atividade a where a.ordem = o.id and a.fase = 'retomada';
  if n > r then return 'esta ordem já despertou o D3 neste ciclo (' || n || ')'; end if;
  return null;
end $$;

do $$ begin
  if (select md5(prosrc) from pg_proc where oid = 'pts_hml._d3_despertar_recusa(bigint)'::regprocedure) <> 'c99c845339298ada4141542cfecdbbea' then raise exception 'PARAR: texto da troca inesperado'; end if;
end $$;
create function pts_hml.d1_d3_mantem_marca() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext('central-acionamento:' || new.para));
  if pts_hml._d3_despertar_recusa(new.id) is not null then new.reacionar := true; end if;
  return new;
end $$;
revoke all on function pts_hml.d1_d3_mantem_marca() from public, anon, authenticated;
create trigger d1_d3_mantem_marca before update of reacionar on pts_hml.ordens for each row
  when (old.reacionar and not new.reacionar and new.estado = 'pendente' and new.para = 'desenvolvedor-3') execute function pts_hml.d1_d3_mantem_marca();
commit;
