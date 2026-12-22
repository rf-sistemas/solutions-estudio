-- Joana integral v1.3 · consolidação das correções do D8 (dbdacd9) para a TSK-20261221-EPWFC3 — D1, 21/12/2026. PROPOSTA, NÃO APLICADA.
-- Ordem: v1.1 (implantada) → v1.2 (imagens) → v1.3. Só troca regras e acrescenta concessões; não cria credencial, não liga nada.
--   C-3  "respondida" passa a ser POR MENSAGEM. Uma resposta só conta para a mensagem a que ela responde:
--          (a) dados.responde_a = seq                                   — porta do D4 v5.2+ (a função passa responde_a: C-1)
--          (b) fonte = 'responder:' || idem determinístico da mensagem  — resposta da própria Joana integral, também no D4 v4 de hoje
--          (c) resposta antiga SEM vínculo (nem responde_a nem idem da integral): só para a ÚLTIMA mensagem do solicitante antes dela
--        Vale para a trava, a recuperação, a devolução ao caminho atual e o 409 do 'contexto' (troca só a condição, como a C-3 do D8).
--   C-1  'login_mcp' na configuração (VAZIO: nenhum login é criado aqui; o login técnico de papel joana é decisão do D4/Renato).
--        A trava devolve o login à função, que o passa à porta 'responder' com responde_a (D4 v5.1+). Vazio: segue a porta v4 de hoje.
--   C-6  EXECUTE explícito ao service_role nas funções da trava, da recuperação, das imagens e na joana_integral.
-- Volta: joana_integral_v1_3_d4_volta.sql.
begin;
do $$ begin
  if to_regprocedure('public.joana_integral_trava(text,jsonb)') is null or to_regprocedure('joana_memoria._respondida(text,bigint)') is null then
    raise exception 'v1.1 ausente: nada aplicado'; end if;
end $$;

insert into joana_memoria.config (chave, valor, por) values ('login_mcp', 'null', 'd1-v1.3') on conflict (chave) do nothing;

-- idem determinístico da resposta da Joana integral à mensagem (o mesmo do núcleo: 'jin-' + 24 primeiros hex do SHA-256 de "protocolo|seq")
create or replace function joana_memoria._idem(p_protocolo text, p_seq bigint) returns text language sql immutable as $$
  select 'jin-' || left(encode(sha256(convert_to(p_protocolo || '|' || p_seq::text, 'UTF8')), 'hex'), 24) $$;

-- C-3: respondida POR MENSAGEM
create or replace function joana_memoria._respondida(p_protocolo text, p_seq bigint) returns boolean language sql stable security definer
  set search_path = joana_memoria, public, pg_temp as $$
  select exists (
    select 1 from estudio_joana.eventos r
     where r.protocolo = p_protocolo and r.tipo = 'resposta_joana' and r.seq > p_seq
       and ( r.dados->>'responde_a' = p_seq::text
          or r.fonte = 'responder:' || joana_memoria._idem(p_protocolo, p_seq)
          or ( coalesce(r.dados->>'responde_a', '') = '' and r.fonte not like 'responder:jin-%'
               and not exists (select 1 from estudio_joana.eventos m where m.protocolo = p_protocolo and m.autor = 'solicitante'
                                 and m.tipo in ('pedido', 'mensagem_solicitante', 'correcao_solicitada') and m.seq > p_seq and m.seq < r.seq)))) $$;

-- C-3 no 'contexto' (public.joana_integral): troca só a condição do 409, o resto fica como está implantado
do $$ declare d text := pg_get_functiondef('public.joana_integral(text,jsonb)'::regprocedure);
  velho constant text := 'if exists (select 1 from estudio_joana.eventos where protocolo = pd.protocolo and seq > e.seq and tipo = ''resposta_joana'') then';
  novo constant text := 'if joana_memoria._respondida(pd.protocolo, e.seq) then';
begin
  if position(novo in d) > 0 then return; end if;
  if position(velho in d) = 0 then raise exception 'C-3: a condição do contexto não é a conferida; nada aplicado'; end if;
  execute replace(d, velho, novo);
end $$;

-- C-1: a trava devolve o login técnico configurado (null enquanto o D4/Renato não decidir)
do $$ declare d text := pg_get_functiondef('public.joana_integral_trava(text,jsonb)'::regprocedure);
  velho constant text := '''ferramentas'', coalesce((cfg(''ferramentas'') #>> ''{}'')::boolean, false)';
  novo constant text := '''login_mcp'', cfg(''login_mcp'') #>> ''{}'', ''ferramentas'', coalesce((cfg(''ferramentas'') #>> ''{}'')::boolean, false)';
begin
  if position(novo in d) > 0 then return; end if;
  if position(velho in d) = 0 then raise exception 'C-1: a trava não é a conferida (v1.1); nada aplicado'; end if;
  execute replace(d, velho, novo);
end $$;

-- C-6: concessões explícitas (não dependem do privilégio padrão do Supabase nem do lote P1 do D3)
do $$ begin
  execute 'grant execute on function public.joana_integral_trava(text, jsonb), public.joana_integral_recuperar(), public.joana_integral(text, jsonb) to service_role';
  if to_regprocedure('public.joana_integral_imagens(jsonb)') is not null then
    execute 'grant execute on function public.joana_integral_imagens(jsonb) to service_role'; end if;
end $$;
commit;
