-- PN-10 · uma sessão efetiva por ordem (D1, parecer D5 S-1 a S-4). LABORATÓRIO, NÃO APLICADO. Instala e volta sozinha (independente de pn05b.sql).
-- S-1 sessão REAL: d1_sessao_chave(sessao, detalhe) = o campo sessão quando ele é a sessão (D3: session_…; D1 com a ponte nova: CLAUDE_CODE_SESSION_ID);
--     quando o campo traz a EXECUÇÃO do GitHub (…/actions/runs/N, ou só o número: N, gha-N; muda a cada fase), vale a sessão escrita no detalhe
--     ("sessão <uuid>"); senão, nenhuma. session_X e cse_X são a mesma sessão. Mesma leitura da A8 do D8 (e3ecde0; ORD-20261225-82DWY2KC).
-- S-2 vínculo desde o recebimento: a dona da ordem é a primeira sessão identificada desde a última reabertura (com a ponte nova, já na recebida).
--     Depois disso, TODA fase de agente (recebida repetida, sessão iniciada, execução, impedimento, conclusão) tem de ser da dona; sem sessão
--     identificada ou de outra sessão: recusada com "central: …", nada é gravado. Antes de haver dona (ponte antiga sem sessão), fase sem sessão passa.
--     Segunda recebida de outra sessão (ou sem sessão): recusada.
-- S-3 concorrência: trava por ordem; duas recebidas ao mesmo tempo decidem uma de cada vez (a segunda vê a primeira).
-- Retomadas legítimas preservadas: a retomada automática só existe sem recebida (nada a vincular); a reabertura de ordem impedida
--     (retomada por quem não é a Central depois de um impedimento) começa um ciclo novo, com nova dona.
-- Aditivo: 2 funções + 1 gatilho em ordem_atividade. Fases da Central (por = 'central') não mudam. Volta: pn10_volta.sql.
begin;
do $$ begin
  if to_regprocedure('pts_hml.d1_sessao_efetiva()') is not null or to_regprocedure('pts_hml.d1_sessao_chave(text,text)') is not null then raise exception 'PARAR: PN-10 já instalada'; end if;
  if to_regclass('pts_hml.ordem_atividade') is null then raise exception 'PARAR: Central ausente'; end if;
end $$;
create function pts_hml.d1_sessao_chave(p_sessao text, p_detalhe text) returns text language sql immutable set search_path = pg_catalog as $$
  select regexp_replace(case when nullif(btrim(p_sessao), '') is not null and p_sessao !~* '/actions/runs/' and btrim(p_sessao) !~ '^(gha-)?[0-9]+$' then btrim(p_sessao)
    else (regexp_match(coalesce(p_detalhe, ''), '(?:^|[^[:alpha:]])[Ss]ess[ãa]o:?[[:space:]]+([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}|session_[A-Za-z0-9]+|cse_[A-Za-z0-9]+)'))[1] end, '^(session|cse)_', '') $$;
create function pts_hml.d1_sessao_efetiva() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare lim bigint; k text; dona text; tem_rec boolean;
begin
  if new.por = 'central' or new.fase not in ('recebida', 'sessao_iniciada', 'execucao', 'conclusao', 'impedimento') then return new; end if;
  perform pg_advisory_xact_lock(hashtext('central-sessao:' || new.ordem));
  k := d1_sessao_chave(new.sessao, new.detalhe);
  select max(r.id) into lim from ordem_atividade r where r.ordem = new.ordem and r.fase = 'retomada' and r.por <> 'central'
     and exists (select 1 from ordem_atividade i where i.ordem = new.ordem and i.fase = 'impedimento' and i.id < r.id);
  select d1_sessao_chave(a.sessao, a.detalhe) into dona from ordem_atividade a where a.ordem = new.ordem and a.id > coalesce(lim, 0) and a.por <> 'central'
     and a.fase in ('recebida', 'sessao_iniciada', 'execucao', 'conclusao', 'impedimento') and d1_sessao_chave(a.sessao, a.detalhe) is not null order by a.id limit 1;
  select exists (select 1 from ordem_atividade a where a.ordem = new.ordem and a.id > coalesce(lim, 0) and a.por <> 'central' and a.fase = 'recebida') into tem_rec;
  if new.fase = 'recebida' and tem_rec then
    if k is not null and k = dona then return new; end if;
    raise exception 'central: a ordem já foi recebida por outra sessão (uma sessão por ordem); nada foi gravado' using errcode = 'P0001'; end if;
  if k is null then
    if new.fase = 'recebida' or dona is null then return new; end if;   -- nada vinculado ainda (ponte antiga): não há "outra" sessão a recusar
    raise exception 'central: fase % sem a sessão real (informe a sessão, não a execução); nada foi gravado', new.fase using errcode = 'P0001'; end if;
  if dona is not null and k <> dona then
    raise exception 'central: fase de outra sessão: esta ordem está vinculada à sessão que a recebeu; nada foi gravado' using errcode = 'P0001'; end if;
  return new;
end $$;
revoke all on function pts_hml.d1_sessao_efetiva(), pts_hml.d1_sessao_chave(text, text) from public, anon, authenticated;
create trigger d1_sessao_efetiva before insert on pts_hml.ordem_atividade for each row execute function pts_hml.d1_sessao_efetiva();
commit;
