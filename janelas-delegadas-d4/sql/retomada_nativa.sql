-- D4 · OPCIONAL, depois de janelas_delegadas.sql e da função nativa com o encaixe. Pedido do titular que ficou parado (teto de 24 h, D1 ocupado) sai sozinho
-- quando a Central volta a aceitar: o banco chama a Joana nativa, que emite a ordem já pedida, pelas mesmas travas do D1. Sem modelo, sem custo de IA.
begin;
do $$ begin
  if to_regprocedure('public.joana_janelas(text,jsonb)') is null then raise exception 'PARAR: instalar janelas_delegadas.sql antes'; end if;
  if to_regprocedure('public.joana_encaminhar(text,jsonb)') is null then raise exception 'PARAR: falta a v1.8.3 da Joana nativa'; end if;
  if to_regprocedure('public.joana_janelas_retomada(text)') is not null then raise exception 'PARAR: já instalado'; end if;
end $$;
create function public.joana_janelas_retomada(segredo text) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select to_jsonb(exists (select 1 from vault.decrypted_secrets where name = 'joana_integral_segredo' and decrypted_secret = joana_janelas_retomada.segredo)) $$;
revoke all on function public.joana_janelas_retomada(text) from public, anon, authenticated; grant execute on function public.joana_janelas_retomada(text) to service_role;
create function pts_hml.jd_chamar_nativa() returns text language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare u text; n int; begin
  if not pts_hml._jd_ligado() then return 'desligado'; end if;
  if exists (select 1 from pts_hml.jd_eventos where tipo = 'nativa_chamada' and em > now() - interval '3 minutes') then return 'recente'; end if;
  -- só um sinal barato, para não chamar à toa; quem decide o que sai é a porta do D1 (retomaveis), chamada pela função nativa
  select count(*) into n from joana_memoria.intencoes i where i.estado in ('aguardando', 'emitindo', 'emitida') and i.tarefa is not null and to_jsonb(i)->>'suspensa_em' is null and i.em > now() - interval '72 hours' and coalesce(i.reserva_ate, '-infinity') < clock_timestamp()
    and case when i.estado = 'emitida' then (joana_memoria._enc_redisparo(i.ordem_id)->>'pode')::boolean else (joana_memoria._enc_elegivel(i.tarefa)->>'pode')::boolean end;
  if n = 0 then return 'nada'; end if;
  select valor #>> '{}' into u from joana_memoria.config where chave = 'url_funcao'; if u is null then return 'sem url'; end if;
  perform net.http_post(url := u, body := '{"rodada":"janelas"}'::jsonb, headers := jsonb_build_object('Content-Type', 'application/json', 'x-joana-segredo', (select decrypted_secret from vault.decrypted_secrets where name = 'joana_integral_segredo')), timeout_milliseconds := 5000);
  perform pts_hml._jd_evento('nativa_chamada', 'dev1-claude', null, null, 'rotina', n || ' pedido(s) parado(s) que a Central aceita agora'); return 'chamada'; end $$;
revoke all on function pts_hml.jd_chamar_nativa() from public, anon, authenticated, service_role;
select cron.schedule('pts-hml-janelas-retomada', '* * * * *', $c$select pts_hml.jd_chamar_nativa()$c$);
commit;
