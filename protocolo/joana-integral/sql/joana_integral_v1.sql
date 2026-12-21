-- Joana integral no Solutions · v1 (D1, 21/12/2026) — PROPOSTA, NÃO APLICADA NO HML.
-- Uma Joana só, dentro do Estúdio: responde na hora (gatilho imediato → função → modelo com streaming → Realtime na tela), com
-- memória persistente e centralizada no próprio Solutions. Reaproveita a conversa e a cadeia que já existem (estudio_joana.eventos,
-- op 'responder' do public.estudio_joana): a resposta final entra pela MESMA porta da Joana de hoje; nada novo escreve na cadeia.
--
-- Peças:
--   joana_memoria.config       chave liga/desliga (começa DESLIGADA), modelo, teto de gasto por dia, URL da função, quem é o Renato
--   joana_memoria.itens        memória (regras, decisões, contexto, preferências, fatos) por escopo: global | projeto:<x> | demanda:<DEM-…>
--   joana_memoria.decisoes     aprovar / recusar / revogar cada item — SÓ o Renato; item sem aprovação não entra no contexto
--   joana_memoria.lotes        transferência autorizada da memória do ChatGPT (texto colado pelo Renato → itens PENDENTES)
--   joana_memoria.rascunhos    a resposta enquanto é escrita (streaming) — publicada no Realtime; RLS: só o solicitante do pedido lê
--   joana_memoria.chamadas     uma chamada por mensagem (idempotência do gatilho)
--   joana_memoria.uso          tokens, custo e tempos de cada resposta (o teto diário lê daqui)
--   public.joana_integral(op, p)  porta única (security definer). Operações de serviço só com o papel service_role (a função do Estúdio).

create schema if not exists joana_memoria;
revoke all on schema joana_memoria from public;

create table joana_memoria.config (chave text primary key, valor jsonb not null, por text not null default 'instalacao', em timestamptz not null default clock_timestamp());
insert into joana_memoria.config (chave, valor) values
  ('ligada', 'false'),                                   -- só o Renato liga (op 'ligar'); desligada, o gatilho não chama nada
  ('modelo', '"gpt-5-mini"'),
  ('esforco', '"low"'),                                  -- raciocínio curto: é o que cabe na meta de 10–15 s (bancada D1)
  ('teto_dia_usd', '1.00'),                              -- gasto máximo por dia; passou, a função não chama o modelo
  ('preco_usd_por_milhao', '{"gpt-5-mini": {"entrada": 0.25, "saida": 2.00}}'),
  ('historico_max', '30'),                               -- últimas mensagens da demanda que vão no contexto
  ('url_funcao', 'null'),                                -- https://<ref>.supabase.co/functions/v1/joana-integral (definida na implantação)
  ('renato_uid', 'null')                                 -- auth.uid() do Renato (definido na implantação)
on conflict do nothing;

create table joana_memoria.itens (
  id bigserial primary key,
  escopo text not null check (escopo ~ '^(global|projeto:[a-z0-9_-]{1,40}|demanda:DEM-[0-9]{8}-[0-9A-Z]{8})$'),
  tipo text not null check (tipo in ('regra', 'decisao', 'contexto', 'preferencia', 'fato')),
  texto text not null check (length(btrim(texto)) between 3 and 2000),
  origem text not null check (origem in ('conversa', 'transferencia', 'manual', 'decisao_pts')),
  origem_ref text,                                       -- seq da conversa, id do lote, id da decisão PTS…
  proposto_por text not null,                            -- 'joana' (proposta no meio da conversa) | 'renato' | 'transferencia'
  em timestamptz not null default clock_timestamp(),
  sha256 text not null);
create table joana_memoria.decisoes (
  id bigserial primary key,
  item bigint not null references joana_memoria.itens(id),
  acao text not null check (acao in ('aprovar', 'recusar', 'revogar')),
  por uuid not null, assinatura jsonb, em timestamptz not null default clock_timestamp());
create table joana_memoria.lotes (
  id bigserial primary key, origem text not null check (origem in ('chatgpt', 'arquivo')), texto text not null, sha256 text not null,
  recebido_por uuid not null, em timestamptz not null default clock_timestamp());
create table joana_memoria.rascunhos (
  protocolo text not null, seq_origem bigint not null, solicitante uuid not null,
  texto text not null default '', final boolean not null default false, erro text,
  atualizado_em timestamptz not null default clock_timestamp(), primary key (protocolo, seq_origem));
create table joana_memoria.chamadas (protocolo text not null, seq_origem bigint not null, req bigint, em timestamptz not null default clock_timestamp(), primary key (protocolo, seq_origem));
create table joana_memoria.uso (
  id bigserial primary key, protocolo text, seq_origem bigint, modelo text, tokens_entrada int, tokens_saida int, custo_usd numeric(12, 6),
  ms_primeiro int, ms_total int, em timestamptz not null default clock_timestamp());

-- itens, decisões, lotes e uso só recebem INSERT (histórico de memória e de custo não se reescreve)
create function joana_memoria._so_insercao() returns trigger language plpgsql as $$
begin raise exception 'joana_memoria.%: só inserção (histórico imutável)', tg_table_name using errcode = '42501'; end $$;
create trigger itens_imutaveis before update or delete on joana_memoria.itens for each row execute function joana_memoria._so_insercao();
create trigger decisoes_imutaveis before update or delete on joana_memoria.decisoes for each row execute function joana_memoria._so_insercao();
create trigger lotes_imutaveis before update or delete on joana_memoria.lotes for each row execute function joana_memoria._so_insercao();
create trigger uso_imutavel before update or delete on joana_memoria.uso for each row execute function joana_memoria._so_insercao();

-- estado vigente de cada item: a ÚLTIMA decisão manda; sem decisão = pendente
create view joana_memoria.estado as
  select i.*, coalesce((select case d.acao when 'aprovar' then 'ativa' when 'recusar' then 'recusada' else 'revogada' end
                          from joana_memoria.decisoes d where d.item = i.id order by d.id desc limit 1), 'pendente') as situacao
    from joana_memoria.itens i;

-- Realtime: a tela do solicitante recebe o rascunho enquanto a resposta é escrita (RLS: só o dono do pedido)
alter table joana_memoria.rascunhos enable row level security;
create policy rascunho_do_solicitante on joana_memoria.rascunhos for select using (solicitante = auth.uid());
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant usage on schema joana_memoria to authenticated'; execute 'grant select on joana_memoria.rascunhos to authenticated'; end if;
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    execute 'alter publication supabase_realtime add table joana_memoria.rascunhos'; end if;
end $$;
alter table joana_memoria.itens enable row level security; alter table joana_memoria.decisoes enable row level security;
alter table joana_memoria.lotes enable row level security; alter table joana_memoria.uso enable row level security;
alter table joana_memoria.config enable row level security; alter table joana_memoria.chamadas enable row level security;

create function joana_memoria.cfg(k text) returns jsonb language sql stable as $$ select valor from joana_memoria.config where chave = k $$;
create function joana_memoria._sha(t text) returns text language sql immutable as $$ select encode(extensions.digest(convert_to(t, 'UTF8'), 'sha256'), 'hex') $$;
create function joana_memoria._servico() returns boolean language sql stable as $$
  -- coalesce no todo: 'false or null' dá null, e 'not null' deixaria passar quem não é serviço (achado no JI-7)
  select coalesce(current_setting('request.jwt.claim.role', true) = 'service_role', false)
      or coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role' = 'service_role', false) $$;
create function joana_memoria._renato() returns boolean language sql stable as $$
  select coalesce(auth.uid()::text = joana_memoria.cfg('renato_uid') #>> '{}', false) $$;
create function joana_memoria._gasto_hoje() returns numeric language sql stable as $$
  select coalesce(sum(custo_usd), 0) from joana_memoria.uso where em >= date_trunc('day', clock_timestamp() at time zone 'America/Bahia') at time zone 'America/Bahia' $$;

-- GATILHO IMEDIATO: cada mensagem do solicitante chama a função do Estúdio na hora (pg_net, assíncrono, não segura a transação)
create function joana_memoria._ao_mensagem() returns trigger language plpgsql security definer set search_path = joana_memoria, public, pg_temp as $$
declare url text; r bigint;
begin
  if new.tipo not in ('pedido', 'mensagem_solicitante', 'correcao_solicitada') or new.autor <> 'solicitante' then return null; end if;
  if coalesce((cfg('ligada') #>> '{}')::boolean, false) is not true then return null; end if;
  url := cfg('url_funcao') #>> '{}'; if url is null then return null; end if;
  insert into chamadas (protocolo, seq_origem) values (new.protocolo, new.seq) on conflict do nothing;
  if not found then return null; end if;
  select net.http_post(url := url, body := jsonb_build_object('protocolo', new.protocolo, 'seq', new.seq),
    headers := jsonb_build_object('content-type', 'application/json',
      'x-joana-segredo', (select decrypted_secret from vault.decrypted_secrets where name = 'joana_integral_segredo')),
    timeout_milliseconds := 60000) into r;
  update chamadas set req = r where protocolo = new.protocolo and seq_origem = new.seq;
  return null;
end $$;
create trigger joana_integral_imediato after insert on estudio_joana.eventos for each row execute function joana_memoria._ao_mensagem();

create function public.joana_integral(op text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = joana_memoria, estudio_joana, public, pg_temp as $$
declare pd estudio_joana.pedidos; e estudio_joana.eventos; n int; l text; m text[]; lote bigint; ids bigint[]; x jsonb; esc text; tp text; txt text; v numeric; preco jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return jsonb_build_object('status', 400, 'erro', 'parâmetros devem ser um objeto'); end if;

  -- ---------- operações de serviço (só a função do Estúdio, com service_role) ----------
  if op in ('contexto', 'rascunho', 'uso', 'propor') and not _servico() then return jsonb_build_object('status', 403, 'erro', 'só a função do Estúdio'); end if;

  if op = 'contexto' then
    select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
    if pd.protocolo is null then return jsonb_build_object('status', 404, 'erro', 'protocolo inexistente'); end if;
    select * into e from estudio_joana.eventos where seq = (p->>'seq')::bigint and protocolo = pd.protocolo;
    if e.seq is null or e.autor <> 'solicitante' then return jsonb_build_object('status', 404, 'erro', 'mensagem inexistente'); end if;
    if exists (select 1 from estudio_joana.eventos where protocolo = pd.protocolo and seq > e.seq and tipo = 'resposta_joana') then
      return jsonb_build_object('status', 409, 'erro', 'já respondida'); end if;
    v := _gasto_hoje();
    return jsonb_build_object('status', 200, 'ligada', coalesce((cfg('ligada') #>> '{}')::boolean, false),
      'modelo', cfg('modelo') #>> '{}', 'esforco', cfg('esforco') #>> '{}', 'teto_dia_usd', (cfg('teto_dia_usd') #>> '{}')::numeric, 'gasto_hoje_usd', v,
      'preco', cfg('preco_usd_por_milhao') -> (cfg('modelo') #>> '{}'),
      'protocolo', pd.protocolo, 'projeto', pd.projeto, 'solicitante', pd.solicitante, 'solicitante_nome', pd.solicitante_nome, 'seq', e.seq,
      'situacao', estudio_joana._situacao(pd.protocolo),
      'tarefas', coalesce((select jsonb_agg(tarefa order by em) from estudio_joana.encaminhamentos where protocolo = pd.protocolo), '[]'::jsonb),
      'memoria', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'escopo', s.escopo, 'tipo', s.tipo, 'texto', s.texto) order by (s.escopo = 'global') desc, s.tipo, s.id)
                             from estado s where s.situacao = 'ativa' and s.escopo in ('global', 'projeto:' || pd.projeto, 'demanda:' || pd.protocolo)), '[]'::jsonb),
      'conversa', coalesce((select jsonb_agg(jsonb_build_object('seq', h.seq, 'autor', h.autor, 'tipo', h.tipo, 'texto', h.texto, 'em', h.em) order by h.seq)
                              from (select * from estudio_joana.eventos where protocolo = pd.protocolo and seq <= e.seq
                                      and tipo in ('pedido', 'mensagem_solicitante', 'correcao_solicitada', 'resposta_joana', 'entrega', 'impedimento', 'andamento')
                                    order by seq desc limit (cfg('historico_max') #>> '{}')::int) h), '[]'::jsonb));

  elsif op = 'rascunho' then   -- o texto só cresce (o final pode vir aparado); depois de final, não muda
    insert into rascunhos (protocolo, seq_origem, solicitante, texto, final, erro)
      select p->>'protocolo', (p->>'seq')::bigint, pd2.solicitante, left(coalesce(p->>'texto', ''), 4000), coalesce((p->>'final')::boolean, false), p->>'erro'
        from estudio_joana.pedidos pd2 where pd2.protocolo = p->>'protocolo'
    on conflict (protocolo, seq_origem) do update set texto = excluded.texto, final = excluded.final, erro = excluded.erro, atualizado_em = clock_timestamp()
      where not rascunhos.final and (excluded.final or length(excluded.texto) >= length(rascunhos.texto) or excluded.erro is not null);
    return jsonb_build_object('status', 200);

  elsif op = 'uso' then
    preco := cfg('preco_usd_por_milhao') -> (p->>'modelo');
    if preco is null then return jsonb_build_object('status', 422, 'erro', 'modelo sem preço cadastrado: não registra custo inventado'); end if;
    insert into uso (protocolo, seq_origem, modelo, tokens_entrada, tokens_saida, custo_usd, ms_primeiro, ms_total)
      values (p->>'protocolo', (p->>'seq')::bigint, p->>'modelo', (p->>'tokens_entrada')::int, (p->>'tokens_saida')::int,
              round(((p->>'tokens_entrada')::numeric * (preco->>'entrada')::numeric + (p->>'tokens_saida')::numeric * (preco->>'saida')::numeric) / 1e6, 6),
              (p->>'ms_primeiro')::int, (p->>'ms_total')::int);
    return jsonb_build_object('status', 201, 'gasto_hoje_usd', _gasto_hoje());

  elsif op = 'propor' then     -- a Joana PROPÕE memória no meio da conversa; vira item pendente, nunca ativo
    esc := p->>'escopo'; tp := p->>'tipo'; txt := btrim(coalesce(p->>'texto', ''));
    insert into itens (escopo, tipo, texto, origem, origem_ref, proposto_por, sha256) values (esc, tp, txt, 'conversa', p->>'origem_ref', 'joana', _sha(esc || '|' || tp || '|' || txt)) returning id into n;
    return jsonb_build_object('status', 201, 'item', n, 'situacao', 'pendente');

  -- ---------- operações do Renato (login dele no Estúdio) ----------
  elsif op in ('transferir', 'decidir', 'memoria', 'ligar', 'desligar', 'registrar') then
    if not _renato() then return jsonb_build_object('status', 403, 'erro', 'só o Renato'); end if;
    if op = 'transferir' then   -- texto colado da Joana do ChatGPT; cada linha "[escopo] tipo: texto" vira item PENDENTE
      txt := coalesce(p->>'texto', ''); if length(txt) not between 3 and 200000 then return jsonb_build_object('status', 422, 'erro', 'texto de 3 a 200000 caracteres'); end if;
      insert into lotes (origem, texto, sha256, recebido_por) values (coalesce(p->>'origem', 'chatgpt'), txt, _sha(txt), auth.uid()) returning id into lote;
      ids := '{}'; x := '[]'::jsonb;
      foreach l in array regexp_split_to_array(txt, E'\r?\n') loop
        m := regexp_match(btrim(l), '^\[(global|projeto:[a-z0-9_-]{1,40}|demanda:DEM-[0-9]{8}-[0-9A-Z]{8})\]\s*(regra|decisao|contexto|preferencia|fato)\s*:\s*(.{3,})$');
        if m is null or length(btrim(m[3])) > 2000 then if btrim(l) <> '' then x := x || to_jsonb(left(btrim(l), 120)); end if; continue; end if;
        insert into itens (escopo, tipo, texto, origem, origem_ref, proposto_por, sha256) values (m[1], m[2], btrim(m[3]), 'transferencia', 'lote:' || lote, 'transferencia', _sha(m[1] || '|' || m[2] || '|' || btrim(m[3]))) returning id into n;
        ids := ids || n;
      end loop;
      return jsonb_build_object('status', 201, 'lote', lote, 'itens_pendentes', to_jsonb(ids), 'linhas_ignoradas', x);
    elsif op = 'registrar' then   -- o Renato dita uma memória direto
      esc := p->>'escopo'; tp := p->>'tipo'; txt := btrim(coalesce(p->>'texto', ''));
      insert into itens (escopo, tipo, texto, origem, proposto_por, sha256) values (esc, tp, txt, 'manual', 'renato', _sha(esc || '|' || tp || '|' || txt)) returning id into n;
      insert into decisoes (item, acao, por, assinatura) values (n, 'aprovar', auth.uid(), p->'assinatura');
      return jsonb_build_object('status', 201, 'item', n, 'situacao', 'ativa');
    elsif op = 'decidir' then
      if coalesce(p->>'acao', '') not in ('aprovar', 'recusar', 'revogar') then return jsonb_build_object('status', 422, 'erro', 'acao: aprovar, recusar ou revogar'); end if;
      select array_agg(v2::bigint) into ids from jsonb_array_elements_text(coalesce(p->'itens', '[]'::jsonb)) v2;
      if ids is null or cardinality(ids) = 0 then return jsonb_build_object('status', 422, 'erro', 'itens vazio'); end if;
      if exists (select 1 from unnest(ids) i where not exists (select 1 from itens where id = i)) then return jsonb_build_object('status', 404, 'erro', 'item inexistente'); end if;
      insert into decisoes (item, acao, por, assinatura) select i, p->>'acao', auth.uid(), p->'assinatura' from unnest(ids) i;
      return jsonb_build_object('status', 201, 'decididos', cardinality(ids));
    elsif op = 'memoria' then
      return jsonb_build_object('status', 200, 'itens', coalesce((select jsonb_agg(to_jsonb(s) - 'sha256' order by s.id) from estado s
        where p->>'situacao' is null or s.situacao = p->>'situacao'), '[]'::jsonb), 'gasto_hoje_usd', _gasto_hoje());
    else   -- ligar / desligar (chave geral)
      insert into config (chave, valor, por) values ('ligada', to_jsonb(op = 'ligar'), auth.uid()::text) on conflict (chave) do update set valor = excluded.valor, por = excluded.por, em = clock_timestamp();
      return jsonb_build_object('status', 200, 'ligada', op = 'ligar');
    end if;
  end if;
  return jsonb_build_object('status', 400, 'erro', 'operação desconhecida');
end $$;
revoke all on function public.joana_integral(text, jsonb) from public;
do $$ begin if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'grant execute on function public.joana_integral(text, jsonb) to authenticated, service_role'; end if; end $$;
