-- PTS 1.2 · registro de homologação — o que estava implantado e não versionado (E-N4, OD 008). Versionado na OD 009.
-- Origem: migrations pts_hml_ferramentas_teste (OD 005), pts_hml_v2_agentes_teste e pts_hml_v2_motor_agendado (OD 007),
-- copiadas do banco implantado (pg_get_functiondef e supabase_migrations). Aplicar depois de pts_hml_v2_complementos.sql.

-- ---------- ferramentas da bateria de homologação (OD 005) ----------
create table if not exists pts_hml._teste (n serial primary key, caso text, req bigint, esperado int, criado timestamptz default now());
create table if not exists pts_hml._teste2 (n serial primary key, caso text, req bigint, esperado text, criado timestamptz default now());
create or replace function pts_hml._chamar(p_metodo text, p_rota text, p_emissor text, p_corpo jsonb default null, p_idem text default null, p_token text default null)
returns bigint language plpgsql security definer set search_path = pts_hml, extensions, pg_catalog as $$
declare tok text; h jsonb; url text := 'https://lxotkjkthjviuectamtl.supabase.co/functions/v1/pts-hml' || p_rota;
begin
  if p_token is not null then tok := p_token;
  elsif p_emissor is not null then select decrypted_secret into tok from vault.decrypted_secrets where name = 'pts_hml_token:' || p_emissor; end if;
  h := jsonb_build_object('Content-Type','application/json');
  if tok is not null then h := h || jsonb_build_object('Authorization','Bearer ' || tok); end if;
  if p_idem is not null then h := h || jsonb_build_object('Idempotency-Key', p_idem); end if;
  if p_metodo = 'GET' then return net.http_get(url := url, headers := h, timeout_milliseconds := 20000); end if;
  return net.http_post(url := url, body := coalesce(p_corpo,'{}'::jsonb), headers := h, timeout_milliseconds := 20000);
end $$;
create or replace function pts_hml._env(p_id text, p_idem text, p_exec text default 'motor-solutions', p_rev text default 'ia-propria')
returns jsonb language sql set search_path = pts_hml, extensions, pg_catalog as $$
select jsonb_build_object(
 'protocolo','PTS/1.2',
 'tarefa', jsonb_build_object('id',p_id,'titulo','Homologação OD 005 — teste automático','tipo','teste','criada_em',to_char(now() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),'chave_idempotencia',p_idem),
 'projeto', jsonb_build_object('id','teste','codigo','TST','ambiente','homologacao','dados_sensiveis',false),
 'autoria', jsonb_build_object('autor',jsonb_build_object('tipo','agente','id','orquestrador'),
     'agente_responsavel',jsonb_build_object('tipo','agente','id',p_exec,'papel','desenvolvedor'),
     'revisor',case when p_rev is null then 'null'::jsonb else jsonb_build_object('tipo','agente','id',p_rev,'papel','revisor') end),
 'execucao', jsonb_build_object('camada','externa','processamento','nenhum','provedor','solutions','modelo','nenhum','modelos','[]'::jsonb),
 'complexidade', jsonb_build_object('nivel',2,'peso',2,'risco','baixo'),
 'versao', jsonb_build_object('revisao',1),
 'permissoes', jsonb_build_object('nivel','executar_homologacao','concedida_por','renato.couto'),
 'status', jsonb_build_object('atual','atribuida','historico',jsonb_build_array(
     jsonb_build_object('seq',1,'estado','criada','em',to_char(now() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),'por','orquestrador'),
     jsonb_build_object('seq',2,'estado','atribuida','em',to_char(now() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),'por','orquestrador'))),
 'custo', jsonb_build_object('usd',0,'brl',0),
 'evidencias','[]'::jsonb,
 'testes', jsonb_build_object('resultado','nao_executado'),
 'decisao', jsonb_build_object('resultado','pendente'),
 'integridade', jsonb_build_object('alg','HMAC-SHA256','emissor','solutions-estudio','assinatura','x'))
$$;
create or replace function pts_hml._ev(p_tarefa text, p_seq int, p_por text, p_evento jsonb)
returns jsonb language sql set search_path = pts_hml, extensions, pg_catalog as $$
 select jsonb_build_object('tarefa',p_tarefa,'seq_esperada',p_seq,'por',p_por,'em',to_char(now() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),'evento',p_evento) $$;

-- ---------- agentes de teste do Estúdio (OD 007, migration pts_hml_v2_agentes_teste) ----------
-- token e chave HMAC gerados no próprio banco, direto no Vault; o banco guarda só o SHA-256 do token.
do $$
declare em text; tok text; k text;
begin
  foreach em in array array['teste-executor','teste-revisor'] loop
    if not exists (select 1 from pts_hml.emissores where id = em) then
      tok := 'hml_' || replace(em,'-','_') || '_' || encode(extensions.gen_random_bytes(32),'hex');
      k := encode(extensions.gen_random_bytes(32),'hex');
      perform vault.create_secret(tok, 'pts_hml_token:' || em, 'Agente de teste do motor (OD 007) — só projeto teste');
      perform vault.create_secret(k, 'pts_hml_hmac:' || em || ':k1', 'Chave HMAC do agente de teste do motor (OD 007)');
      insert into pts_hml.emissores (id, nome, token_sha256, ativo, agentes, projetos, pode_humano, pode_orquestrar)
        values (em, 'Agente de teste do motor (OD 007)', encode(extensions.digest(tok,'sha256'),'hex'), true,
                array[case em when 'teste-executor' then 'exec-teste' else 'rev-teste' end], array['teste'], false, false);
      insert into pts_hml.chaves (emissor, chave_id, vault_nome, ativa) values (em, 'k1', 'pts_hml_hmac:' || em || ':k1', true);
    end if;
  end loop;
end $$;
insert into pts_hml.agentes (id, emissor, modo, endpoint, ativo, prazo_aceite_min, prazo_execucao_min, max_acionamentos, obs) values
 ('exec-teste','teste-executor','webhook','https://lxotkjkthjviuectamtl.supabase.co/functions/v1/pts-agente-teste',true,5,15,3,'Agente de teste do Estúdio — executa tarefas do projeto teste'),
 ('rev-teste','teste-revisor','webhook','https://lxotkjkthjviuectamtl.supabase.co/functions/v1/pts-agente-teste',true,5,15,3,'Agente de teste do Estúdio — revisa tarefas do projeto teste'),
 ('ia-propria','ia-propria','pts_envelope',null,false,10,120,3,'IAP do D2 (POST /ia/v1/tarefas). Inativo: IAP não implantada e chaves não trocadas.'),
 ('desenvolvedor-2','ia-propria','manual',null,true,60,240,3,'D2 humano/assistido: consulta GET /pts/v1/caixa'),
 ('desenvolvedor-3','d3-hml','github_dispatch','rf-sistemas/solutions-tests',false,60,240,3,'Auditoria independente via repository_dispatch. Inativo: falta token do GitHub.'),
 ('motor-solutions','solutions-estudio','manual',null,false,30,120,3,'Motor do Estúdio (Claude): acionamento gera custo de API — só com autorização'),
 ('fantasma-teste','teste-executor','webhook','https://lxotkjkthjviuectamtl.supabase.co/functions/v1/agente-que-nao-existe',true,5,15,3,'Agente de teste propositalmente fora do ar (prova a detecção de indisponível)'),
 ('lento-teste','teste-executor','manual',null,true,1,1,3,'Agente de teste manual que não responde (prova a detecção de agente parado)')
on conflict (id) do nothing;

-- motor a cada minuto: agendamento idempotente (pts_hml_v2_complementos.sql já cria; aqui só garante um único job)
select cron.unschedule(jobid) from cron.job where jobname = 'pts-hml-motor' and jobid <> (select min(jobid) from cron.job where jobname = 'pts-hml-motor');

revoke all on all functions in schema pts_hml from public, anon, authenticated;
revoke all on all tables in schema pts_hml from public, anon, authenticated;
