-- D4 · volta de janelas_delegadas.sql. Devolve as duas funções existentes ao texto exato de antes. Delegações e trilha ficam em d4_guarda, só para consulta.
-- Recusa com janela aberta (rodar desligar.sql antes) e se alguém mudou uma das funções depois da instalação.
begin;
do $$ declare x record; t text; q text := to_char(clock_timestamp(), 'YYYYMMDDHH24MISS'); begin
  if to_regclass('pts_hml.jd_original') is null then raise exception 'PARAR: não está instalado'; end if;
  perform pg_advisory_xact_lock(hashtext('central-janela'));
  if exists (select 1 from pts_hml.janelas where encerrada_em is null) then raise exception 'PARAR: há janela aberta; rodar desligar.sql e encerrar as demais antes'; end if;
  for x in select * from pts_hml.jd_original loop
    if to_regprocedure(x.funcao) is null or md5(pg_get_functiondef(x.funcao::regprocedure)) is distinct from x.md5_depois then raise exception 'PARAR: % mudou depois da instalação; voltar primeiro a peça mais nova', x.funcao; end if;
    execute x.definicao; end loop;
  -- capacidade: cada valor volta ao que era antes da primeira mudança (só os campos que a capacidade mexeu)
  for x in select distinct on (k.key) k.key ag, k.value v from pts_hml.jd_capacidades c, jsonb_each(c.anterior) k order by k.key, c.id loop
    if x.ag = '_nativa' then execute $q$update joana_memoria.config set valor = $1 where chave = 'encaminhar_max_dia'$q$ using x.v;
    elsif x.ag <> '_nivel' then
      update pts_hml.config set valor = jsonb_set(jsonb_set(valor, array[x.ag, 'teto_24h'], x.v->'teto_24h'), array[x.ag, 'max_janela'], x.v->'max_janela') where chave = 'central_politica';
      update pts_hml.canais set limite_dia = (x.v->>'limite_dia')::int where agente = x.ag and x.v->>'limite_dia' is not null; end if; end loop;
  if exists (select 1 from pts_hml.jd_delegacoes) or exists (select 1 from pts_hml.jd_capacidades) then
    create schema if not exists d4_guarda; revoke all on schema d4_guarda from public, anon, authenticated, service_role;
    foreach t in array array['jd_delegacoes', 'jd_janelas', 'jd_agentes', 'jd_eventos', 'jd_capacidades', 'jd_cadastro', 'jd_autorizados'] loop execute format('create table d4_guarda.%I as table pts_hml.%I', t || '_' || q, t); execute format('revoke all on d4_guarda.%I from public, anon, authenticated, service_role', t || '_' || q); end loop; end if;
  perform cron.unschedule(jobid) from cron.job where jobname in ('pts-hml-janelas-delegadas', 'pts-hml-janelas-retomada');
end $$;
drop trigger acionamento_jd on pts_hml.acionamentos_central; drop trigger acionamento_jd_sem_recurso on pts_hml.acionamentos_central; drop trigger jd_uma_por_agente on pts_hml.janelas;
drop trigger jd_cadastro_canal on pts_hml.canais; drop trigger jd_cadastro_emissor on pts_hml.emissores; drop trigger jd_cadastro_politica on pts_hml.config;
drop function public.joana_janelas(text, jsonb); drop function if exists public.joana_janelas_retomada(text);
drop table pts_hml.jd_autorizados, pts_hml.jd_cadastro, pts_hml.jd_verificacoes, pts_hml.jd_capacidades, pts_hml.jd_original, pts_hml.jd_pedidos, pts_hml.jd_eventos, pts_hml.jd_agentes, pts_hml.jd_janelas, pts_hml.jd_delegacoes;
do $$ declare s record; begin
  for s in select p.oid::regprocedure f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'pts_hml' and p.proname ~ '^_?jd_' loop execute 'drop function ' || s.f; end loop; end $$;
delete from pts_hml.config where chave = 'jd_delegacao';
commit;
