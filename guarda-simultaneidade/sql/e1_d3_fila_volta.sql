-- Volta de e1_d3_fila.sql (só ela): tira os gatilhos, as funções e o cron novos e devolve _d3_despertar_recusa ao texto exato de 76db4fc.
-- ORDEM OBRIGATÓRIA (E1-5): este arquivo ANTES de d3_despertar_volta.sql. Ao contrário, a volta do despertar é recusada pelo banco e nada muda.
-- E1-4: só volta a versão que este pacote instalou. Função ausente ou de versão diferente (mais nova): PARAR, sem tocar em nada.
begin;
do $$ declare x record; h text; begin
  for x in select * from (values ('pts_hml.d1_d3_mantem_marca()', '8faa634c0e55c78fc5bed24f02966b71'), ('pts_hml.d1_d3_tira_marca()', 'e9e2056278f18cc5783d429816d103e7'), ('pts_hml.d1_d3_espera_ciclo()', 'd22eae9c7c607f1325981d8f17e64bd1'),
      ('pts_hml._d3_despertar_recusa(bigint)', 'c99c845339298ada4141542cfecdbbea')) z(f, md5) loop
    select md5(prosrc) into h from pg_proc where oid = to_regprocedure(x.f);
    if h is distinct from x.md5 then raise exception 'PARAR: % %; nada foi desfeito', x.f, case when h is null then 'não existe (E-1 não instalada ou incompleta)' else 'não é a versão desta E-1 (há outra por cima)' end; end if;
  end loop;
end $$;
select cron.unschedule(jobid) from cron.job where jobname = 'pts-hml-d1-d3-espera';
drop trigger d1_d3_mantem_marca on pts_hml.ordens;
drop trigger d1_d3_tira_marca on pts_hml.ordens;
drop function pts_hml.d1_d3_mantem_marca();
drop function pts_hml.d1_d3_tira_marca();
drop function pts_hml.d1_d3_espera_ciclo();
drop function pts_hml.d1_d3_recusa(bigint);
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
  -- A-2: a rotina lê até 2 ordens válidas, da mais antiga para a mais nova; só acorda se esta for a única
  select x.ordem_id into outra from pts_hml.ordens x where x.para = o.para and x.id <> o.id and x.tipo <> 'controle' and x.estado in ('pendente','acionada','recebida','em_execucao')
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
  if (select md5(prosrc) from pg_proc where oid = 'pts_hml._d3_despertar_recusa(bigint)'::regprocedure) <> '618792a38c538e239b73dae1d386cca8' then raise exception 'PARAR: a volta não devolveu o texto de 76db4fc'; end if;
end $$;
commit;
