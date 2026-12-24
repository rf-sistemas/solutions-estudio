-- Despertar automático do D3 · ORD-20261224-Q1P47VZH · LABORATÓRIO, NÃO APLICADO. Nasce DESLIGADO e com o D3 ainda bloqueado na política.
-- Não cria despachante: quem dispara continua sendo acionar() (pts-hml e MCP), depois da cancela pts_central('acionar_checar').
-- Este arquivo só ACRESCENTA uma guarda no ponto por onde todo disparo passa (INSERT em acionamentos_central), e só para o D3.
-- Não altera função, política, canal, janela, credencial nem o canal direto. Volta: d3_despertar_volta.sql.
-- A guarda confere ESTRUTURA e ESTADO. Ed25519 da ordem: Edge (antes) e rotina do D3 (antes de agir). Quem administra o banco pode
-- retirar um gatilho: isto não é barreira contra o administrador.
begin;
do $$ begin
  if to_regprocedure('pts_hml._d3_despertar_recusa(bigint)') is not null then raise exception 'PARAR: já instalado'; end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'pts_hml.acionamentos_central'::regclass and tgname = 'acionamento_guarda' and tgenabled = 'O') then
    raise exception 'PARAR: falta a guarda geral da JANELA/2 (acionamento_guarda)'; end if;
  if to_regprocedure('pts_hml.d3_chave_ativa(text)') is null or pts_hml.cfg('d3_direto') is null then raise exception 'PARAR: falta o canal direto do D3'; end if;
  if (pts_hml._central_politica('desenvolvedor-3')->>'bloqueado')::boolean is distinct from true then raise exception 'PARAR: o D3 deveria estar bloqueado na política antes da instalação'; end if;
end $$;

insert into pts_hml.config (chave, valor) values ('d3_despertar', '{"ativo": false, "projetos": ["teste"], "emissores": ["joana", "renato.couto"], "validade_min": 60}'::jsonb);

-- null = pode despertar; senão, o motivo. Só leitura: serve também de ensaio (select pts_hml._d3_despertar_recusa(<id>)).
create function pts_hml._d3_despertar_recusa(p_ordem bigint) returns text language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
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

-- roda DEPOIS de acionamento_guarda (ordem alfabética), que já pegou a trava por agente e conferiu política, janela, saldo e orçamento.
-- O prefixo "central: " faz acionar() devolver "não acionou" com o motivo; a ordem continua pendente e visível ao D3 (Modo M).
create function pts_hml._d3_despertar_guarda() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare m text;
begin
  perform pg_advisory_xact_lock(hashtext('central-acionamento:' || new.agente));
  m := pts_hml._d3_despertar_recusa(new.ordem);
  if m is not null then raise exception 'central: despertar do D3 recusado: %', m using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger d3_despertar_guarda before insert on pts_hml.acionamentos_central for each row when (new.agente = 'desenvolvedor-3') execute function pts_hml._d3_despertar_guarda();
revoke all on function pts_hml._d3_despertar_recusa(bigint), pts_hml._d3_despertar_guarda() from public, anon, authenticated;
commit;
