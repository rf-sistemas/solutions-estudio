-- D4 · Demanda nº 20 · Integração Joana × Estúdio × Maestro — PROPOSTA, NÃO APLICADA.
-- Caminho A do plano do D8 (0ccaff0, I-3): conversa assíncrona gravada na demanda; a Joana lê e responde pelo conector MCP
-- que JÁ EXISTE (51e61a1: demandas, demanda_detalhe, comentar_demanda, pts_criar_tarefa com `demanda`, ordem_emitir).
--
-- O que este arquivo cria (só objetos NOVOS; nenhuma tabela, função ou política existente é alterada):
--   schema estudio_joana: pedidos (protocolo único por pedido_id), eventos (cadeia SHA-256, só inserção), encaminhamentos
--   função public.estudio_joana(op, p) — SECURITY DEFINER, só service_role (a rota do Estúdio e o MCP; nunca o navegador).
-- O que ele ESCREVE fora do schema novo: uma linha em public.demandas e linhas em public.demanda_eventos (as mesmas tabelas que
-- a Joana já usa), para que a Joana veja o pedido com as ferramentas de hoje, sem mudar o MCP.
-- O que ele só LÊ: projetos, auth.users, pts_hml.tarefas, pts_hml.ordens, pts_hml.ordem_atividade, pts_hml.eventos.
-- Não emite ordem, não aciona agente, não chama o Motor, não publica, não usa segredo. Volta: d4_joana_estudio_volta.sql.

create schema if not exists estudio_joana;
revoke all on schema estudio_joana from public, anon, authenticated;

create table if not exists estudio_joana.pedidos (
  protocolo text primary key check (protocolo ~ '^DEM-[0-9]{8}-[0-9A-Z]{8}$'),
  pedido_id text not null unique check (pedido_id ~ '^ped-[0-9a-f]{24}$'),
  demanda bigint not null unique references public.demandas(id),
  projeto text not null,
  solicitante uuid not null,
  solicitante_nome text not null check (length(solicitante_nome) between 1 and 120),
  texto_sha256 text not null check (texto_sha256 ~ '^[0-9a-f]{64}$'),
  canal text not null default 'joana' check (canal = 'joana'),              -- este caminho nunca é o Motor
  motor_autorizado boolean not null default false,                         -- só o Renato liga, com passkey conferida pelo servidor
  criado_em timestamptz not null default now());
create index if not exists pedidos_dup on estudio_joana.pedidos (solicitante, projeto, texto_sha256, criado_em desc);

create table if not exists estudio_joana.eventos (
  seq bigint generated always as identity primary key,
  protocolo text not null references estudio_joana.pedidos(protocolo),
  tipo text not null check (tipo in ('pedido','mensagem_solicitante','resposta_joana','encaminhado','andamento','entrega',
                                     'impedimento','correcao_solicitada','motor_autorizado','motor_recusado')),
  autor text not null check (autor in ('solicitante','joana','maestro','revisor','renato','sistema')),
  por text not null,
  texto text check (length(texto) <= 4000),
  dados jsonb not null default '{}'::jsonb,
  fonte text not null unique,                                                -- idempotência: a mesma origem nunca entra duas vezes
  em timestamptz not null default clock_timestamp(),
  anterior text not null, hash text not null);
create index if not exists eventos_protocolo on estudio_joana.eventos (protocolo, seq);

create table if not exists estudio_joana.encaminhamentos (
  protocolo text not null references estudio_joana.pedidos(protocolo),
  tarefa text not null,
  em timestamptz not null default now(),
  primary key (protocolo, tarefa));

alter table estudio_joana.pedidos enable row level security;
alter table estudio_joana.eventos enable row level security;
alter table estudio_joana.encaminhamentos enable row level security;
revoke all on all tables in schema estudio_joana from public, anon, authenticated;

-- registro só de inserção: nada se altera nem se apaga (a volta derruba o schema inteiro)
create or replace function estudio_joana._imutavel() returns trigger language plpgsql as $$
begin raise exception 'estudio_joana.eventos é só de inserção'; end $$;
drop trigger if exists eventos_imutaveis on estudio_joana.eventos;
create trigger eventos_imutaveis before update or delete on estudio_joana.eventos for each row execute function estudio_joana._imutavel();

create or replace function estudio_joana._sha(t text) returns text language sql immutable as $$ select encode(sha256(convert_to(t, 'UTF8')), 'hex') $$;

-- protocolo DETERMINÍSTICO pelo pedido_id (mesmo alfabeto do idDoPedido da ec0bc55): o mesmo pedido sempre tem o mesmo protocolo
create or replace function estudio_joana._protocolo(p_pedido_id text, p_dia text) returns text language sql immutable as $$
  select 'DEM-' || p_dia || '-' || string_agg(substr('0123456789ABCDEFGHJKMNPQRSTVWXYZ',
           1 + (get_byte(decode(estudio_joana._sha('estudio-pedido:' || p_pedido_id), 'hex'), i) % 32), 1), '' order by i)
  from generate_series(0, 7) i $$;

-- grava um evento na cadeia; fonte repetida = devolve o que já existe (nunca duplica)
create or replace function estudio_joana._evento(p_protocolo text, p_tipo text, p_autor text, p_por text, p_texto text, p_dados jsonb, p_fonte text)
returns jsonb language plpgsql security definer set search_path = estudio_joana, public, pg_temp as $$
declare ant text; h text; s bigint; ja record;
begin
  perform pg_advisory_xact_lock(hashtext('estudio_joana.cadeia'));
  select seq, tipo into ja from estudio_joana.eventos where fonte = p_fonte;
  if found then return jsonb_build_object('seq', ja.seq, 'novo', false); end if;
  select hash into ant from estudio_joana.eventos order by seq desc limit 1;
  ant := coalesce(ant, repeat('0', 64));
  h := estudio_joana._sha(ant || '|' || p_protocolo || '|' || p_tipo || '|' || p_autor || '|' || p_por || '|' || coalesce(p_texto, '') || '|' || coalesce(p_dados, '{}'::jsonb)::text || '|' || p_fonte);
  insert into estudio_joana.eventos (protocolo, tipo, autor, por, texto, dados, fonte, anterior, hash)
    values (p_protocolo, p_tipo, p_autor, p_por, p_texto, coalesce(p_dados, '{}'::jsonb), p_fonte, ant, h) returning seq into s;
  return jsonb_build_object('seq', s, 'novo', true);
end $$;

-- projeção FECHADA do que o Estúdio (D8/D6/D7) e o solicitante podem ver: nada de texto de ordem, selo, sessão ou segredo
create or replace function estudio_joana._para_tela(e estudio_joana.eventos) returns jsonb language sql stable as $$
  select jsonb_strip_nulls(jsonb_build_object('seq', e.seq, 'tipo', e.tipo, 'autor', e.autor, 'por', e.por, 'texto', e.texto, 'em', e.em,
    'ordem', e.dados->>'ordem', 'fase', e.dados->>'fase', 'tarefa', e.dados->>'tarefa', 'commit', e.dados->>'commit')) $$;

-- situação do pedido derivada SÓ dos eventos (nenhum campo de estado que possa divergir)
create or replace function estudio_joana._situacao(p_protocolo text) returns text language sql stable as $$
  select coalesce((select case e.tipo
      when 'pedido' then 'recebido' when 'mensagem_solicitante' then 'aguardando_joana' when 'resposta_joana' then 'em_conversa'
      when 'encaminhado' then 'encaminhado' when 'andamento' then 'em_execucao' when 'entrega' then 'entregue'
      when 'impedimento' then 'impedido' when 'correcao_solicitada' then 'correcao_solicitada' end
    from estudio_joana.eventos e where e.protocolo = p_protocolo and e.tipo not in ('motor_autorizado','motor_recusado')
    order by e.seq desc limit 1), 'recebido') $$;

-- traz para o pedido o que aconteceu fora: resposta da Joana (demanda_eventos), tarefa PTS ligada pela Joana (envelope.tarefa.demanda),
-- fases do Maestro (ordem_atividade) e parecer do D3 reprovando (nota "[D3] PARECER/1 reprovado <commit>"). Idempotente pela fonte.
create or replace function estudio_joana._sincronizar(p_protocolo text) returns int
language plpgsql security definer set search_path = estudio_joana, public, pg_temp as $$
declare pd estudio_joana.pedidos; r record; n int := 0; x jsonb; tipo text;
begin
  select * into pd from estudio_joana.pedidos where protocolo = p_protocolo;
  if pd.protocolo is null then return 0; end if;
  -- 1. respostas da Joana pelo comentar_demanda que já existe
  for r in select id, texto from public.demanda_eventos where demanda = pd.demanda and por = 'joana' order by id loop
    x := estudio_joana._evento(pd.protocolo, 'resposta_joana', 'joana', 'joana', left(r.texto, 4000), '{}'::jsonb, 'demanda_evento:' || r.id);
    n := n + (x->>'novo')::boolean::int;
  end loop;
  -- 2. tarefa PTS criada pela Joana com `demanda` = esta demanda (pts_criar_tarefa de hoje)
  for r in select t.id from pts_hml.tarefas t where t.envelope #>> '{tarefa,demanda}' = pd.demanda::text order by t.criado_em, t.id loop
    insert into estudio_joana.encaminhamentos (protocolo, tarefa) values (pd.protocolo, r.id) on conflict do nothing;
    x := estudio_joana._evento(pd.protocolo, 'encaminhado', 'joana', 'joana', 'Pedido encaminhado ao Maestro como tarefa ' || r.id || '.',
           jsonb_build_object('tarefa', r.id), 'tarefa:' || r.id);
    n := n + (x->>'novo')::boolean::int;
  end loop;
  -- 3. fases das ordens dessas tarefas (Central/Maestro)
  for r in select a.id, a.fase, a.detalhe, a.por, o.codigo, o.ordem_id, o.tarefa from pts_hml.ordem_atividade a
             join pts_hml.ordens o on o.id = a.ordem join estudio_joana.encaminhamentos en on en.tarefa = o.tarefa and en.protocolo = pd.protocolo
            where a.fase in ('emitida','recebida','sessao_iniciada','execucao','retomada','impedimento','acionamento_falhou','conclusao','cancelada')
            order by a.id loop
    tipo := case r.fase when 'conclusao' then 'entrega' when 'impedimento' then 'impedimento' when 'acionamento_falhou' then 'impedimento'
                        when 'cancelada' then 'impedimento' else 'andamento' end;
    x := estudio_joana._evento(pd.protocolo, tipo, 'maestro', r.por,
           case r.fase when 'emitida' then 'Ordem emitida.' when 'recebida' then 'O agente recebeu a ordem.' when 'sessao_iniciada' then 'O agente começou a sessão.'
             when 'execucao' then 'Em execução.' when 'retomada' then 'Ordem retomada.' when 'cancelada' then 'Ordem cancelada.'
             else left(coalesce(r.detalhe, ''), 2000) end,
           jsonb_build_object('ordem', coalesce(r.ordem_id, r.codigo), 'fase', r.fase, 'tarefa', r.tarefa), 'atividade:' || r.id);
    n := n + (x->>'novo')::boolean::int;
  end loop;
  -- 4. parecer do D3 reprovando = solicitação de correção vinda da revisão (mesma origem que a ec0bc55 aceita: emissor d3-hml, ator desenvolvedor-3)
  for r in select ev.tarefa, ev.seq, ev.dados->>'texto' texto, substring(ev.dados->>'texto' from '^\[D3\] PARECER/1 reprovado ([0-9a-f]{40})') commit
             from pts_hml.eventos ev join estudio_joana.encaminhamentos en on en.tarefa = ev.tarefa and en.protocolo = pd.protocolo
            where ev.tipo = 'nota' and ev.emissor = 'd3-hml' and ev.por = 'desenvolvedor-3' and ev.dados->>'texto' ~ '^\[D3\] PARECER/1 reprovado [0-9a-f]{40}'
            order by ev.tarefa, ev.seq loop
    x := estudio_joana._evento(pd.protocolo, 'correcao_solicitada', 'revisor', 'desenvolvedor-3', left(r.texto, 4000),
           jsonb_build_object('tarefa', r.tarefa, 'commit', r.commit), 'pts:' || r.tarefa || ':' || r.seq);
    n := n + (x->>'novo')::boolean::int;
  end loop;
  return n;
end $$;

create or replace function public.estudio_joana(op text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = estudio_joana, public, pg_temp as $$
declare
  pd estudio_joana.pedidos; pj record; membro boolean; sha text; prot text; dem bigint; nome text; tit text; x jsonb; dia text; n int; ult text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return jsonb_build_object('status', 400, 'erro', 'parâmetros devem ser um objeto'); end if;

  if op = 'registrar' then
    -- lista fechada: nada de escolher IA, agente, Motor, ordem ou publicação por aqui
    if exists (select 1 from jsonb_object_keys(p) k where k not in ('pedido_id','projeto','solicitante','solicitante_nome','texto')) then
      return jsonb_build_object('status', 422, 'erro', 'campos não aceitos no pedido'); end if;
    if coalesce(p->>'pedido_id', '') !~ '^ped-[0-9a-f]{24}$' then return jsonb_build_object('status', 422, 'erro', 'pedido_id inválido'); end if;
    if coalesce(p->>'solicitante', '') !~ '^[0-9a-f-]{36}$' or not exists (select 1 from auth.users u where u.id = (p->>'solicitante')::uuid) then
      return jsonb_build_object('status', 403, 'erro', 'solicitante desconhecido'); end if;
    nome := btrim(coalesce(p->>'solicitante_nome', ''));
    if length(nome) not between 1 and 120 then return jsonb_build_object('status', 422, 'erro', 'nome do solicitante obrigatório'); end if;
    if length(btrim(coalesce(p->>'texto', ''))) not between 10 and 4000 then return jsonb_build_object('status', 422, 'erro', 'o pedido precisa ter de 10 a 4000 caracteres'); end if;
    select id, ativo into pj from public.projetos where id = p->>'projeto';
    if pj.id is null then return jsonb_build_object('status', 404, 'erro', 'projeto inexistente'); end if;
    if not pj.ativo then return jsonb_build_object('status', 409, 'erro', 'projeto arquivado'); end if;
    -- membros por projeto (D-1 do D8 / D7): quando a tabela existir, só membro pede; enquanto não existir, vale o login do Estúdio
    if to_regclass('public.projeto_membros') is not null then
      execute 'select exists (select 1 from public.projeto_membros where projeto = $1 and pessoa = $2)' into membro using p->>'projeto', (p->>'solicitante')::uuid;
      if membro is not true then return jsonb_build_object('status', 403, 'erro', 'o solicitante não é membro do projeto'); end if;
    end if;
    sha := estudio_joana._sha(btrim(p->>'texto'));
    perform pg_advisory_xact_lock(hashtext('estudio_joana.pedido:' || (p->>'pedido_id')));
    perform pg_advisory_xact_lock(hashtext('estudio_joana.dup:' || (p->>'solicitante') || (p->>'projeto') || sha));
    -- 1. o mesmo pedido_id (recarregar, segundo toque, rede caiu e voltou): devolve o MESMO protocolo; com outro conteúdo, recusa
    select * into pd from estudio_joana.pedidos where pedido_id = p->>'pedido_id';
    if found then
      if pd.texto_sha256 = sha and pd.projeto = p->>'projeto' and pd.solicitante = (p->>'solicitante')::uuid then
        return jsonb_build_object('status', 200, 'protocolo', pd.protocolo, 'demanda', pd.demanda, 'ja_existia', true, 'situacao', estudio_joana._situacao(pd.protocolo)); end if;
      return jsonb_build_object('status', 409, 'erro', 'pedido_id já usado com outro conteúdo; nada foi criado', 'protocolo', pd.protocolo);
    end if;
    -- 2. o mesmo texto, do mesmo solicitante e projeto, há menos de 10 minutos, com outro pedido_id (outra aba, memória do navegador perdida)
    select * into pd from estudio_joana.pedidos where solicitante = (p->>'solicitante')::uuid and projeto = p->>'projeto' and texto_sha256 = sha
       and criado_em > now() - interval '10 minutes' order by criado_em desc limit 1;
    if found then
      return jsonb_build_object('status', 200, 'protocolo', pd.protocolo, 'demanda', pd.demanda, 'ja_existia', true, 'provavel_duplicata', true,
        'situacao', estudio_joana._situacao(pd.protocolo), 'aviso', 'o mesmo pedido foi registrado há menos de 10 minutos; nada novo foi criado'); end if;
    dia := to_char(now() at time zone 'America/Bahia', 'YYYYMMDD');
    prot := estudio_joana._protocolo(p->>'pedido_id', dia);
    if exists (select 1 from estudio_joana.pedidos where protocolo = prot) then
      return jsonb_build_object('status', 409, 'erro', 'colisão de protocolo; gere outro pedido_id'); end if;
    tit := left(regexp_replace(split_part(btrim(p->>'texto'), E'\n', 1), '\s+', ' ', 'g'), 120);
    if length(tit) < 5 then tit := 'Pedido do Estúdio ' || prot; end if;
    insert into public.demandas (titulo, descricao, projeto, tipo, prioridade, origem)
      values (tit, btrim(p->>'texto'), p->>'projeto', 'sistema', 'media', 'estudio') returning id into dem;
    insert into estudio_joana.pedidos (protocolo, pedido_id, demanda, projeto, solicitante, solicitante_nome, texto_sha256)
      values (prot, p->>'pedido_id', dem, p->>'projeto', (p->>'solicitante')::uuid, nome, sha);
    insert into public.demanda_eventos (demanda, por, texto)
      values (dem, 'estudio', 'Pedido ' || prot || ' registrado pelo Solutions Estúdio. Solicitante: ' || nome || '. Canal: Joana (assíncrono). '
        || 'Motor pago: NÃO autorizado. Responda com comentar_demanda; encaminhe ao Maestro com pts_criar_tarefa (demanda=' || dem || ').');
    perform estudio_joana._evento(prot, 'pedido', 'solicitante', nome, btrim(p->>'texto'), jsonb_build_object('projeto', p->>'projeto', 'demanda', dem), 'pedido:' || (p->>'pedido_id'));
    return jsonb_build_object('status', 201, 'protocolo', prot, 'demanda', dem, 'ja_existia', false, 'situacao', 'recebido');

  elsif op in ('mensagem', 'pedir_correcao') then
    select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
    if pd.protocolo is null then return jsonb_build_object('status', 404, 'erro', 'protocolo inexistente'); end if;
    if pd.solicitante::text <> coalesce(p->>'solicitante', '') then return jsonb_build_object('status', 403, 'erro', 'só o solicitante do pedido escreve nele'); end if;
    if coalesce(p->>'idem', '') !~ '^[a-z]{3}-[0-9a-f]{24}$' then return jsonb_build_object('status', 422, 'erro', 'idem inválido'); end if;
    if length(btrim(coalesce(p->>'texto', ''))) not between 3 and 4000 then return jsonb_build_object('status', 422, 'erro', 'texto de 3 a 4000 caracteres'); end if;
    perform estudio_joana._sincronizar(pd.protocolo);
    if op = 'pedir_correcao' and not exists (select 1 from estudio_joana.eventos where protocolo = pd.protocolo and tipo = 'entrega') then
      return jsonb_build_object('status', 409, 'erro', 'correção só depois de uma entrega'); end if;
    perform pg_advisory_xact_lock(hashtext('estudio_joana.idem:' || (p->>'idem')));
    select texto into ult from estudio_joana.eventos where fonte = op || ':' || (p->>'idem');
    if found then
      if ult = btrim(p->>'texto') then return jsonb_build_object('status', 200, 'ja_existia', true, 'situacao', estudio_joana._situacao(pd.protocolo)); end if;
      return jsonb_build_object('status', 409, 'erro', 'idem já usado com outro texto');
    end if;
    -- segundo toque DEPOIS de a primeira chamada terminar (o navegador já limpou o idem): o mesmo texto há menos de 2 minutos não entra de novo
    if exists (select 1 from estudio_joana.eventos where protocolo = pd.protocolo and autor = 'solicitante' and texto = btrim(p->>'texto')
                 and tipo = case op when 'pedir_correcao' then 'correcao_solicitada' else 'mensagem_solicitante' end and em > clock_timestamp() - interval '2 minutes') then
      return jsonb_build_object('status', 200, 'ja_existia', true, 'provavel_duplicata', true, 'situacao', estudio_joana._situacao(pd.protocolo)); end if;
    insert into public.demanda_eventos (demanda, por, texto)
      values (pd.demanda, 'estudio:' || left(pd.solicitante_nome, 60), case op when 'pedir_correcao' then '[CORREÇÃO SOLICITADA] ' else '' end || btrim(p->>'texto'));
    perform estudio_joana._evento(pd.protocolo, case op when 'pedir_correcao' then 'correcao_solicitada' else 'mensagem_solicitante' end,
      'solicitante', pd.solicitante_nome, btrim(p->>'texto'), '{}'::jsonb, op || ':' || (p->>'idem'));
    return jsonb_build_object('status', 201, 'ja_existia', false, 'situacao', estudio_joana._situacao(pd.protocolo));

  elsif op = 'conversa' then
    select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
    if pd.protocolo is null then return jsonb_build_object('status', 404, 'erro', 'protocolo inexistente'); end if;
    -- leitor 'joana' só vem do MCP (a rota do Estúdio monta os parâmetros por lista fechada e nunca o envia)
    if coalesce(p->>'leitor', '') <> 'joana' and pd.solicitante::text <> coalesce(p->>'solicitante', '') then
      return jsonb_build_object('status', 403, 'erro', 'só o solicitante lê o próprio pedido'); end if;
    perform estudio_joana._sincronizar(pd.protocolo);
    return jsonb_build_object('status', 200, 'protocolo', pd.protocolo, 'demanda', pd.demanda, 'projeto', pd.projeto, 'situacao', estudio_joana._situacao(pd.protocolo),
      'motor_autorizado', pd.motor_autorizado,
      'tarefas', coalesce((select jsonb_agg(tarefa order by em, tarefa) from estudio_joana.encaminhamentos where protocolo = pd.protocolo), '[]'::jsonb),
      'eventos', coalesce((select jsonb_agg(estudio_joana._para_tela(e) order by e.seq) from estudio_joana.eventos e
                            where e.protocolo = pd.protocolo and e.seq > coalesce((p->>'desde')::bigint, 0)), '[]'::jsonb));

  elsif op = 'responder' then
    -- resposta da Joana com idempotência (o comentar_demanda de hoje grava de novo se o ChatGPT repetir a chamada)
    select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
    if pd.protocolo is null then return jsonb_build_object('status', 404, 'erro', 'protocolo inexistente'); end if;
    if coalesce(p->>'idem', '') !~ '^[a-z]{3}-[0-9a-f]{24}$' then return jsonb_build_object('status', 422, 'erro', 'idem inválido'); end if;
    if length(btrim(coalesce(p->>'texto', ''))) not between 3 and 4000 then return jsonb_build_object('status', 422, 'erro', 'texto de 3 a 4000 caracteres'); end if;
    perform pg_advisory_xact_lock(hashtext('estudio_joana.idem:' || (p->>'idem')));
    select texto into ult from estudio_joana.eventos where fonte = 'responder:' || (p->>'idem');
    if found then
      if ult = btrim(p->>'texto') then return jsonb_build_object('status', 200, 'ja_existia', true); end if;
      return jsonb_build_object('status', 409, 'erro', 'idem já usado com outro texto');
    end if;
    perform estudio_joana._sincronizar(pd.protocolo);   -- respostas antigas entram antes, na ordem em que foram dadas
    perform estudio_joana._evento(pd.protocolo, 'resposta_joana', 'joana', 'joana', btrim(p->>'texto'), '{}'::jsonb, 'responder:' || (p->>'idem'));
    insert into public.demanda_eventos (demanda, por, texto) values (pd.demanda, 'joana:estudio', btrim(p->>'texto'));
    return jsonb_build_object('status', 201, 'ja_existia', false, 'situacao', estudio_joana._situacao(pd.protocolo));

  elsif op = 'meus_pedidos' then
    return jsonb_build_object('status', 200, 'pedidos', coalesce((select jsonb_agg(jsonb_build_object('protocolo', x.protocolo, 'projeto', x.projeto, 'demanda', x.demanda,
        'criado_em', x.criado_em, 'situacao', estudio_joana._situacao(x.protocolo)) order by x.criado_em desc)
      from estudio_joana.pedidos x where x.solicitante::text = coalesce(p->>'solicitante', '') and (p->>'projeto' is null or x.projeto = p->>'projeto')), '[]'::jsonb));

  elsif op = 'caixa_joana' then
    -- o que é novo para a Joana desde `desde` (cursor = seq): pedidos, mensagens e correções; sincroniza antes
    for pd in select * from estudio_joana.pedidos loop perform estudio_joana._sincronizar(pd.protocolo); end loop;
    return jsonb_build_object('status', 200, 'agora', (select coalesce(max(seq), 0) from estudio_joana.eventos),
      'itens', coalesce((select jsonb_agg(estudio_joana._para_tela(e) || jsonb_build_object('protocolo', e.protocolo, 'demanda', x.demanda, 'projeto', x.projeto) order by e.seq)
        from estudio_joana.eventos e join estudio_joana.pedidos x on x.protocolo = e.protocolo
       where e.seq > coalesce((p->>'desde')::bigint, 0) and e.tipo in ('pedido','mensagem_solicitante','correcao_solicitada','impedimento')), '[]'::jsonb));

  elsif op = 'autorizar_motor' then
    -- autorização EXPLÍCITA: só o Renato, com a passkey conferida pelo servidor (custodia.ts) sobre este protocolo, na janela de 10 min
    select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
    if pd.protocolo is null then return jsonb_build_object('status', 404, 'erro', 'protocolo inexistente'); end if;
    if coalesce(p->>'humano', '') <> 'renato.couto' then
      perform estudio_joana._evento(pd.protocolo, 'motor_recusado', 'sistema', coalesce(p->>'humano', '?'), 'autorização do Motor recusada: só o Renato autoriza', '{}'::jsonb, 'motor_recusado:' || gen_random_uuid());
      return jsonb_build_object('status', 403, 'erro', 'só o Renato autoriza o Motor pago'); end if;
    if coalesce((p->>'passkey_conferida')::boolean, false) is not true or coalesce(p->>'corpo', '') <> ('ESTUDIO-MOTOR-AUTORIZA/1 ' || pd.protocolo) then
      return jsonb_build_object('status', 403, 'erro', 'autorização sem passkey conferida sobre este protocolo'); end if;
    if pd.motor_autorizado then return jsonb_build_object('status', 200, 'ja_autorizado', true); end if;
    update estudio_joana.pedidos set motor_autorizado = true where protocolo = pd.protocolo;
    perform estudio_joana._evento(pd.protocolo, 'motor_autorizado', 'renato', 'renato.couto', 'Motor pago autorizado para este pedido.', '{}'::jsonb, 'motor_autorizado:' || pd.protocolo);
    return jsonb_build_object('status', 201, 'autorizado', true);

  elsif op = 'pode_motor' then
    select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
    if pd.protocolo is null then return jsonb_build_object('status', 200, 'pode', false, 'motivo', 'protocolo inexistente'); end if;
    return jsonb_build_object('status', 200, 'pode', pd.motor_autorizado, 'motivo', case when pd.motor_autorizado then 'autorizado pelo Renato' else 'sem autorização explícita do Renato' end);

  elsif op = 'conferir_cadeia' then
    select count(*) into n from (select seq, hash, anterior, lag(hash, 1, repeat('0', 64)) over (order by seq) ant,
        estudio_joana._sha(lag(hash, 1, repeat('0', 64)) over (order by seq) || '|' || protocolo || '|' || tipo || '|' || autor || '|' || por || '|' || coalesce(texto, '') || '|' || dados::text || '|' || fonte) calc
        from estudio_joana.eventos) z where z.anterior <> z.ant or z.hash <> z.calc;
    return jsonb_build_object('status', 200, 'ok', n = 0, 'eventos', (select count(*) from estudio_joana.eventos), 'quebras', n);
  end if;
  return jsonb_build_object('status', 400, 'erro', 'operação desconhecida');
end $$;

revoke all on function public.estudio_joana(text, jsonb) from public, anon, authenticated;
grant execute on function public.estudio_joana(text, jsonb) to service_role;
revoke all on all functions in schema estudio_joana from public, anon, authenticated;
