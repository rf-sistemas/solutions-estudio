-- CONTINUAÇÃO POR EVENTOS (D1, ORD-20261224-TT7KRC11) — LABORATÓRIO, NÃO APLICADO. Duas peças, as duas nascem DESLIGADAS:
--   1. consumo de prova_eventos.dev_fila (despertar v0.3) pelo coordenador do D4: cada conclusão ou impedimento de ordem de proposta
--      COORDENA/1 pede UMA rodada do coordenador que já existe. O evento é só referência: não autoriza, não escolhe nem escreve ordem.
--   2. intervalo mínimo do canal: deixa de segurar o agente cuja última ordem acionada terminou com conclusão autêntica.
-- Não toca no aviso da Joana: tratada_em, lembretes e estudio_confirmar continuam só dela. Não cria despachante, fila de ordens nem agenda.
-- Antes: despertar v0.3 (e085645), autonomia-d4/sql, coordenacao-d4/sql. Volta: continuacao_eventos_volta.sql.
-- Interruptores (config): d1_continuacao = {"ligado": true, "url": "https://…"} e d1_intervalo_por_conclusao = true. Ausentes = desligado.
begin;
do $$ begin
  if to_regclass('prova_eventos.dev_fila') is null then raise exception 'falta o despertar v0.3 (prova_eventos.dev_fila)'; end if;
  if to_regclass('pts_hml.d4_co_ordens') is null then raise exception 'falta a coordenação do D4 (d4_co_ordens)'; end if;
  if to_regprocedure('public.pts_central_d4(text,jsonb)') is null then raise exception 'falta a central segura do D4 (pts_central_d4)'; end if;
  if to_regclass('pts_hml.d1_ce_eventos') is not null then raise exception 'a continuação já está instalada'; end if;
  if exists (select 1 from pts_hml.config where chave in ('d1_continuacao', 'd1_intervalo_por_conclusao')) then raise exception 'a continuação tem de nascer desligada: já há chave na config'; end if;
end $$;

-- ---------- 1. consumo dos eventos ----------
create table pts_hml.d1_ce_eventos (   -- uma linha por atividade: repetição, lembrete e recuperação do mesmo fato não criam outra
  atividade bigint primary key, ordem text not null, proposta text not null, tarefa text not null, fase text not null,
  situacao text not null default 'pendente' check (situacao in ('pendente', 'em_rodada', 'tratada', 'falhou')),
  tentativas int not null default 0, dono text, reservada_ate timestamptz, proxima_em timestamptz not null default now(),
  motivo text, resultado jsonb, criada_em timestamptz not null default now(), tratada_em timestamptz);
alter table pts_hml.d1_ce_eventos enable row level security;
revoke all on pts_hml.d1_ce_eventos from public, anon, authenticated, service_role;

create function pts_hml.d1_ce_ligado() returns boolean language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select coalesce(pts_hml.cfg('d1_continuacao')->'ligado' = 'true'::jsonb, false) $$;

create function public.pts_d1_continuacao(op text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare n int; r jsonb; lim constant int := 6; ids bigint[];
begin
  if op = 'estado' then
    return jsonb_build_object('ligado', pts_hml.d1_ce_ligado(), 'intervalo_por_conclusao', coalesce(pts_hml.cfg('d1_intervalo_por_conclusao') = 'true'::jsonb, false),
      'eventos', coalesce((select jsonb_agg(to_jsonb(e) - 'dono' order by e.atividade) from (select * from d1_ce_eventos order by atividade desc limit 100) e), '[]'::jsonb)); end if;
  if op = 'pegar' and not pts_hml.d1_ce_ligado() then return jsonb_build_object('ligado', false, 'eventos', '[]'::jsonb); end if;
  if op in ('pegar', 'devolver', 'concluir') and length(coalesce(p->>'dono', '')) < 8 then return jsonb_build_object('status', 422, 'erro', 'dono ausente'); end if;

  if op = 'pegar' then   -- entram só fatos que a Central confirma: a linha da fila tem de bater com a atividade gravada e a ordem com a proposta
    insert into d1_ce_eventos (atividade, ordem, proposta, tarefa, fase)
      select f.atividade, o.ordem_id, c.proposta, o.tarefa, a.fase
        from prova_eventos.dev_fila f join ordem_atividade a on a.id = f.atividade and a.ordem = f.ordem and a.fase = f.fase and a.agente = f.agente
        join ordens o on o.id = a.ordem and o.para = a.agente join d4_co_ordens c on c.codigo = o.ordem_id
       where a.fase in ('conclusao', 'impedimento') and f.entrou_em > now() - interval '48 hours'
      on conflict (atividade) do nothing;
    update d1_ce_eventos set situacao = 'falhou', dono = null, motivo = left('limite de ' || lim || ' tentativas: ' || coalesce(motivo, 'a rodada caiu'), 400)
      where tentativas >= lim and (situacao = 'pendente' or (situacao = 'em_rodada' and reservada_ate <= now()));
    with alvo as (select atividade from d1_ce_eventos where (situacao = 'pendente' and proxima_em <= now()) or (situacao = 'em_rodada' and reservada_ate <= now())
                   order by atividade limit 50 for update skip locked),
         u as (update d1_ce_eventos e set situacao = 'em_rodada', dono = p->>'dono', tentativas = e.tentativas + 1, reservada_ate = now() + interval '5 minutes'
                 from alvo where e.atividade = alvo.atividade returning e.*)
      select coalesce(jsonb_agg(jsonb_build_object('atividade', atividade, 'ordem', ordem, 'proposta', proposta, 'tarefa', tarefa, 'fase', fase, 'tentativa', tentativas) order by atividade), '[]'::jsonb) into r from u;
    return jsonb_build_object('ligado', true, 'eventos', r);

  elsif op = 'devolver' then   -- sem rodada: volta à fila. espera_s informado = nada falhou (vez ocupada, sem janela): não gasta tentativa
    select array_agg(x::bigint) into ids from jsonb_array_elements_text(p->'atividades') x;
    update d1_ce_eventos set situacao = 'pendente', dono = null, reservada_ate = null, motivo = left(p->>'motivo', 400),
        tentativas = tentativas - case when p ? 'espera_s' then 1 else 0 end,
        proxima_em = now() + case when p ? 'espera_s' then make_interval(secs => least(greatest((p->>'espera_s')::int, 0), 3600)) else make_interval(mins => (2 ^ tentativas)::int) end
      where atividade = any(ids) and dono = p->>'dono' and situacao = 'em_rodada';
    get diagnostics n = row_count; return jsonb_build_object('status', 200, 'devolvidas', n);

  elsif op = 'concluir' then   -- resultados: {"<atividade>": {...}}; só quem reservou conclui
    update d1_ce_eventos e set situacao = 'tratada', dono = null, reservada_ate = null, motivo = null, resultado = x.value, tratada_em = now()
      from jsonb_each(p->'resultados') x where e.atividade = x.key::bigint and e.dono = p->>'dono' and e.situacao = 'em_rodada';
    get diagnostics n = row_count; return jsonb_build_object('status', 200, 'tratadas', n);
  end if;
  return jsonb_build_object('status', 400, 'erro', 'operação desconhecida');
end $$;

-- campainha: chama a rodada na hora. Vai sem dado nenhum; quem atende lê a fila. Erro aqui nunca derruba a gravação da Central nem o aviso da Joana
create function pts_hml.d1_ce_campainha() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare u text := pts_hml.cfg('d1_continuacao')->>'url';
begin
  if pts_hml.d1_ce_ligado() and u ~ '^https://[a-z0-9]{20}\.supabase\.co/functions/v1/[a-z0-9-]+$' and exists (select 1 from d4_co_ordens where codigo = new.ordem_codigo) then
    perform net.http_post(url := u, body := '{}'::jsonb, headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 15000); end if;
  return null;
exception when others then return null; end $$;
create trigger d1_ce_campainha after insert on prova_eventos.dev_fila for each row execute function pts_hml.d1_ce_campainha();

-- ---------- 2. intervalo mínimo ----------
-- A sessão do ÚLTIMO acionamento terminou bem? Verdadeiro só com tudo provado no banco; qualquer dúvida = falso = vale o intervalo de hoje.
create function pts_hml.d1_sessao_encerrada(p_agente text) returns boolean language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare ac acionamentos_central; o ordens; a ordem_atividade; m text[]; k int;
begin
  if pts_hml.cfg('d1_intervalo_por_conclusao') is distinct from 'true'::jsonb then return false; end if;
  select * into ac from acionamentos_central where agente = p_agente order by em desc, id desc limit 1;
  if ac.id is null or ac.resultado <> 'aceito' then return false; end if;                        -- falhou ou sem resposta: recuperação de hoje
  select * into o from ordens where id = ac.ordem;
  if o.estado <> 'concluida' then return false; end if;                                           -- em curso, impedida, cancelada
  if exists (select 1 from ordens x where x.para = p_agente and x.estado in ('acionada', 'recebida', 'em_execucao')) then return false; end if;
  select * into a from ordem_atividade where ordem = o.id and fase = 'conclusao' order by id desc limit 1;
  if a.id is null or a.em < ac.em or a.agente <> p_agente then return false; end if;              -- a conclusão é desta sessão, não de antes
  if not exists (select 1 from canais c join emissores e on e.id = c.emissor and e.ativo where c.agente = p_agente and c.emissor = a.por) then return false; end if;
  if o.tipo = 'executar' then       -- uma só linha ENTREGA, no ramo desta ordem e em repositório do projeto da tarefa
    if array_length(string_to_array(a.detalhe, 'ENTREGA:'), 1) <> 2 then return false; end if;
    m := regexp_match(a.detalhe, '(?n)^[ \t]*ENTREGA:[ \t]*repo=([\w.-]+/[\w.-]+)[ \t]+ramo=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t\r]*$');
    if m is null or right(m[2], length(o.ordem_id) + 1) not in ('/' || lower(o.ordem_id), '-' || lower(o.ordem_id)) then return false; end if;
    return coalesce((select m[1] = any(pts_hml.d4_repos_do_projeto(t.projeto)) from tarefas t where t.id = o.tarefa), false);
  elsif o.tipo = 'auditar' then     -- parecer vinculado à ordem e ao commit, pelo canal Ed25519 (a leitura única do D4)
    return coalesce((pts_hml.d4_co_parecer(o.ordem_id)->>'valido')::boolean, false);
  end if;
  return true;
end $$;
create function pts_hml.d1_no_intervalo(p_agente text, p_ultimo timestamptz, p_min int) returns boolean language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select p_ultimo > now() - make_interval(mins => p_min) and not pts_hml.d1_sessao_encerrada(p_agente) $$;

-- a ÚNICA mudança em função existente: a mesma comparação, nos cinco lugares em que ela aparece. Texto diferente do esperado = nada é aplicado
do $$ declare x record; d text; a text := 'ult > now() - make_interval(mins => c.intervalo_min)'; b text := 'pts_hml.d1_no_intervalo(c.agente, ult, c.intervalo_min)';
begin
  for x in select * from (values ('public.pts_central(text,jsonb)', 1), ('public.pts_central_d4(text,jsonb)', 4)) v(f, n) loop
    d := pg_get_functiondef(x.f::regprocedure);
    if (length(d) - length(replace(d, a, ''))) / length(a) <> x.n then raise exception 'continuação: % não tem a comparação do intervalo % vez(es)', x.f, x.n; end if;
    execute replace(d, a, b);
  end loop; end $$;

revoke all on function pts_hml.d1_ce_ligado(), pts_hml.d1_ce_campainha(), pts_hml.d1_sessao_encerrada(text), pts_hml.d1_no_intervalo(text, timestamptz, int) from public, anon, authenticated, service_role;
revoke all on function public.pts_d1_continuacao(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_d1_continuacao(text, jsonb) to service_role;   -- a única porta
commit;
