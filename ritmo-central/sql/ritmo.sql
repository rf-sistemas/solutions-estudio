-- Ritmo da Central (D1, ORD-20261225-XUBALDK6) · LABORATÓRIO, NÃO APLICADO. Passo 1 de 2. Nasce DESLIGADO: aplicar isto não muda nenhum acionamento.
-- O intervalo do canal deixa de segurar o agente cuja última sessão terminou com conclusão comprovada. Em qualquer dúvida vale o intervalo de hoje.
-- É a parte 2 de protocolo/continuacao-eventos/sql/continuacao_eventos.sql (57f3741), com os MESMOS nomes e a MESMA chave, sem depender do pacote do D4.
-- Quando aquele pacote for aplicado: antes, ritmo_volta.sql (ele recusa instalar por cima). Volta: ritmo_volta.sql. Ligar: ligar.sql.
begin;
do $$ begin
  if exists (select 1 from pts_hml.janelas where encerrada_em is null) then raise exception 'PARAR: há janela aberta; encerre antes'; end if;
  if to_regprocedure('pts_hml.d1_no_intervalo(text,timestamptz,integer)') is not null or to_regprocedure('pts_hml.d1_sessao_encerrada(text)') is not null
     or pts_hml.cfg('d1_intervalo_por_conclusao') is not null then raise exception 'PARAR: já instalado (por esta peça ou pela continuação por eventos)'; end if;
  if to_regprocedure('public.pts_central_d4(text,jsonb)') is null then raise exception 'PARAR: falta pts_central_d4'; end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'pts_hml.acionamentos_central'::regclass and tgname = 'acionamento_guarda' and tgenabled = 'O') then raise exception 'PARAR: falta a guarda da JANELA/2 (acionamento_guarda)'; end if;
end $$;
insert into pts_hml.config (chave, valor) values ('d1_intervalo_por_conclusao', 'false'::jsonb);

-- A sessão do ÚLTIMO acionamento terminou bem? Só com tudo provado no banco. VOLATILE de propósito: cada leitura vê o que já foi gravado (ver d1_no_intervalo).
create function pts_hml.d1_sessao_encerrada(p_agente text) returns boolean language plpgsql volatile security definer set search_path = pts_hml, pg_temp as $$
declare ac acionamentos_central; o ordens; a ordem_atividade; m text[];
begin
  if pts_hml.cfg('d1_intervalo_por_conclusao') is distinct from 'true'::jsonb then return false; end if;
  select * into ac from acionamentos_central where agente = p_agente order by em desc, id desc limit 1;
  if ac.id is null or ac.resultado <> 'aceito' then return false; end if;                          -- falhou ou sem resposta: estado incerto
  if (select count(*) from acionamentos_central x where x.ordem = ac.ordem) > 1 then return false; end if;   -- foi reenvio: pode haver outra sessão viva
  select * into o from ordens where id = ac.ordem;
  if o.estado <> 'concluida' then return false; end if;                                             -- em curso, impedida, cancelada
  if exists (select 1 from ordens x where x.para = p_agente and x.estado in ('acionada', 'recebida', 'em_execucao')) then return false; end if;   -- agente ocupado
  select * into a from ordem_atividade where ordem = o.id and fase = 'conclusao' order by id desc limit 1;
  if a.id is null or a.em < ac.em or a.agente <> p_agente then return false; end if;                -- a conclusão é desta sessão
  if not exists (select 1 from canais c join emissores e on e.id = c.emissor and e.ativo where c.agente = p_agente and c.emissor = a.por) then return false; end if;
  if p_agente = 'desenvolvedor-3' or o.tipo = 'auditar' then                                        -- parecer: só pelo canal direto Ed25519
    return coalesce((public.pts_central_d4('parecer_autenticado', jsonb_build_object('codigo', o.ordem_id))->>'autenticado')::boolean, false);
  elsif o.tipo = 'executar' then                                                                    -- entrega: uma só linha ENTREGA, no ramo desta ordem
    if array_length(string_to_array(a.detalhe, 'ENTREGA:'), 1) <> 2 then return false; end if;
    m := regexp_match(a.detalhe, '(?n)^[ \t]*ENTREGA:[ \t]*repo=(rf-sistemas/[\w.-]+)[ \t]+ramo=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t\r]*$');
    return coalesce(right(m[2], length(o.ordem_id) + 1) in ('/' || lower(o.ordem_id), '-' || lower(o.ordem_id)), false);
  end if;
  return true;
end $$;

-- A trava é a mesma da guarda do acionamento. Sem ela, duas chamadas juntas logo depois de uma conclusão veriam as duas o agente livre.
create function pts_hml.d1_no_intervalo(p_agente text, p_ultimo timestamptz, p_min int) returns boolean language plpgsql volatile security definer set search_path = pts_hml, pg_temp as $$
begin
  if p_ultimo is null or p_ultimo <= now() - make_interval(mins => p_min) then return false; end if;
  if pts_hml.cfg('d1_intervalo_por_conclusao') is distinct from 'true'::jsonb then return true; end if;
  perform pg_advisory_xact_lock(hashtext('central-acionamento:' || p_agente));
  return not pts_hml.d1_sessao_encerrada(p_agente);
end $$;

-- As ÚNICAS mudanças em função existente: a comparação do intervalo (1 vez em pts_central, 4 em pts_central_d4) e o intervalo que o painel informa
-- (é dele que o central_janela do MCP tira o "não emitir agora: intervalo"). Texto diferente do esperado = nada é aplicado.
do $$ declare x record; d text; begin
  for x in select * from (values
      ('public.pts_central(text,jsonb)', 1, 'ult > now() - make_interval(mins => c.intervalo_min)', 'pts_hml.d1_no_intervalo(c.agente, ult, c.intervalo_min)'),
      ('public.pts_central(text,jsonb)', 1, $a$'intervalo_min',cc.intervalo_min$a$, $b$'intervalo_min',case when pts_hml.d1_sessao_encerrada(cc.agente) then 0 else cc.intervalo_min end$b$),
      ('public.pts_central_d4(text,jsonb)', 4, 'ult > now() - make_interval(mins => c.intervalo_min)', 'pts_hml.d1_no_intervalo(c.agente, ult, c.intervalo_min)')) v(f, n, a, b) loop
    d := pg_get_functiondef(x.f::regprocedure);
    if (length(d) - length(replace(d, x.a, ''))) / length(x.a) <> x.n then raise exception 'PARAR: % não tem o trecho esperado % vez(es)', x.f, x.n; end if;
    execute replace(d, x.a, x.b);
  end loop; end $$;
revoke all on function pts_hml.d1_sessao_encerrada(text), pts_hml.d1_no_intervalo(text, timestamptz, int) from public, anon, authenticated, service_role;
commit;
