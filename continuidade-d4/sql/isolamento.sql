-- D4 · isolamento da memória e do histórico da Joana por identidade, projeto e permissão (27/12/2026). LABORATÓRIO; instalar no HML só com autorização do Renato.
-- Regra única: cada um recebe o que é seu. O resto só com autorização do DONO: memória, regras, documentos, propostas e projetos são do titular; a conversa é de quem a escreveu (vale também para o titular).
-- A identidade vem do banco (dono do pedido ou login MCP ativo), nunca de um nome informado por quem chama. Sem identidade: negado.
-- As memórias não são alteradas: só os caminhos de leitura. Aplicar com psql -1 -v ON_ERROR_STOP=1, DEPOIS de continuidade.sql.
-- Pode ser aplicado de novo: se uma versão nova da nativa regravar uma porta, só a porta sem a trava é corrigida. Conferir: select joana_memoria.isolamento_conferir()
do $i$ begin
  if to_regprocedure('public.joana_continuidade(text,jsonb)') is null then raise exception 'PARAR: instale continuidade.sql antes'; end if;
  if joana_memoria.cfg('renato_uid') #>> '{}' is null then raise exception 'PARAR: falta renato_uid'; end if;
end $i$;

-- autorizações: só inserção; vale o último registro de cada dono, pessoa e alcance
create table if not exists joana_memoria.autorizacoes (
  id bigint generated always as identity primary key, dono uuid not null, pessoa uuid not null, alcance text not null check (alcance ~ '^(global|projeto:[a-z0-9_-]{1,40}|conversa:DEM-[0-9]{8}-[0-9A-Z]{8})$'),
  acao text not null check (acao in ('autorizar', 'revogar')), em timestamptz not null default clock_timestamp(), check (dono <> pessoa));
create index if not exists autorizacoes_busca on joana_memoria.autorizacoes (pessoa, dono, alcance, id desc);
alter table joana_memoria.autorizacoes enable row level security;
revoke all on joana_memoria.autorizacoes from public, anon, authenticated;
drop trigger if exists autorizacoes_imutaveis on joana_memoria.autorizacoes;
create trigger autorizacoes_imutaveis before update or delete on joana_memoria.autorizacoes for each row execute function joana_memoria._so_insercao();
create table if not exists joana_memoria.isolamento_original (nome text primary key, definicao text not null, md5 text not null, em timestamptz not null default clock_timestamp());
alter table joana_memoria.isolamento_original enable row level security;
revoke all on joana_memoria.isolamento_original from public, anon, authenticated;

create or replace function joana_memoria._isol_titular(q uuid) returns boolean language sql stable set search_path = joana_memoria, pg_temp as $$ select coalesce(q::text = (select valor #>> '{}' from joana_memoria.config where chave = 'renato_uid'), false) $$;
-- quem recebe a resposta: o login MCP ativo da Joana ou do Renato fala pelo titular; na nativa, é o dono do pedido (o canal só deixa o dono escrever nele)
create or replace function joana_memoria._isol_quem(p jsonb) returns uuid language plpgsql stable set search_path = joana_memoria, pg_temp as $$
declare a text := nullif(p->>'protocolo', ''); b text := nullif(p->>'excluir_protocolo', ''); q uuid;
begin
  if nullif(p->>'login_mcp', '') is not null then
    if exists (select 1 from public.mcp_acessos m where m.user_id::text = p->>'login_mcp' and m.ativo and m.papel in ('joana', 'renato')) then return (cfg('renato_uid') #>> '{}')::uuid; end if;
    return null; end if;
  if a is not null and b is not null and a <> b then return null; end if;
  select solicitante into q from estudio_joana.pedidos where protocolo = coalesce(a, b); return q;
end $$;
-- o que está registrado: último ato do dono para a pessoa e o alcance (é o que a porta de autorizar e revogar consulta)
create or replace function joana_memoria._isol_registrada(p_dono uuid, q uuid, p_alcance text) returns boolean language sql stable set search_path = joana_memoria, pg_temp as $$
  select coalesce((select a.acao = 'autorizar' from joana_memoria.autorizacoes a where a.pessoa = q and a.dono = p_dono and a.alcance = p_alcance order by a.id desc limit 1), false) $$;
-- o que vale agora (B-3 do D3): registrada E com o acesso da pessoa ao projeto em vigor. Projeto e conversa: aquele projeto; global: ao menos um projeto. O titular não depende de cadastro
create or replace function joana_memoria._isol_autorizado(p_dono uuid, q uuid, p_alcance text) returns boolean language plpgsql stable set search_path = joana_memoria, pg_temp as $$
declare pj text; begin
  if not _isol_registrada(p_dono, q, p_alcance) then return false; end if;
  if _isol_titular(q) then return true; end if;
  if p_alcance = 'global' then return exists (select 1 from estudio_joana.acessos a where a.pessoa = q and a.revogado_em is null and estudio_joana._membro(a.projeto, q, 'ver') is null); end if;
  if p_alcance like 'projeto:%' then pj := substr(p_alcance, 9); else select projeto into pj from estudio_joana.pedidos where protocolo = substr(p_alcance, 10); end if;
  return pj is not null and estudio_joana._membro(pj, q, 'ver') is null; end $$;
-- a conversa é de quem a escreveu, enquanto o acesso dele ao projeto valer
create or replace function joana_memoria._isol_conversa(q uuid, p_protocolo text) returns boolean language plpgsql stable set search_path = joana_memoria, pg_temp as $$
declare d uuid; pj text; begin
  select solicitante, projeto into d, pj from estudio_joana.pedidos where protocolo = p_protocolo; if d is null or q is null then return false; end if;
  if d = q then return _isol_titular(q) or estudio_joana._membro(pj, q, 'ver') is null; end if;
  return _isol_autorizado(d, q, 'conversa:' || p_protocolo); end $$;
create or replace function joana_memoria._isol_do_titular(q uuid, p_alcance text) returns boolean language sql stable set search_path = joana_memoria, pg_temp as $$
  select joana_memoria._isol_titular(q) or joana_memoria._isol_autorizado((select (valor #>> '{}')::uuid from joana_memoria.config where chave = 'renato_uid'), q, p_alcance) $$;
create or replace function joana_memoria._isol_memoria(q uuid, p_escopo text) returns boolean language sql stable set search_path = joana_memoria, pg_temp as $$
  select case when p_escopo like 'demanda:%' then joana_memoria._isol_conversa(q, substr(p_escopo, 9)) else joana_memoria._isol_do_titular(q, p_escopo) end $$;
-- demanda que nasceu de um pedido do Estúdio carrega o texto da pessoa: segue o dono da conversa
create or replace function joana_memoria._isol_demanda(q uuid, p_demanda bigint, p_projeto text) returns boolean language plpgsql stable set search_path = joana_memoria, pg_temp as $$
declare n int; ok boolean; begin
  select count(*), bool_or(_isol_conversa(q, protocolo)) into n, ok from estudio_joana.pedidos where demanda = p_demanda;
  if n > 0 then return ok; end if; return _isol_do_titular(q, coalesce('projeto:' || lower(p_projeto), 'global')); end $$;
create or replace function joana_memoria._isol_registro(q uuid, p_fonte text, p_ref text, p_projeto text, p_origem text, p_situacao text) returns boolean language plpgsql stable cost 2000 set search_path = joana_memoria, pg_temp as $$
declare n int; ok boolean; alc text := coalesce('projeto:' || lower(p_projeto), 'global'); begin
  if p_fonte = 'conversa' then return _isol_conversa(q, split_part(p_ref, '#', 1)); end if;
  if p_fonte = 'memoria' then return (p_situacao = 'ativa' or _isol_titular(q)) and coalesce((select _isol_memoria(q, i.escopo) from itens i where i.id::text = p_ref), false); end if;
  if p_fonte = 'demanda' then return _isol_demanda(q, p_ref::bigint, p_projeto); end if;
  if p_fonte = 'acompanhamento' then return coalesce(_isol_demanda(q, substring(p_origem from 'demanda #(\d+)')::bigint, p_projeto), false); end if;
  if p_fonte = 'tarefa' and not _isol_titular(q) then
    select count(*), bool_or(_isol_conversa(q, e.protocolo)) into n, ok from estudio_joana.encaminhamentos e where e.tarefa = p_ref; if n > 0 then return ok; end if; end if;
  if p_fonte in ('tarefa', 'regra', 'documento', 'proposta') then return _isol_do_titular(q, alc); end if;
  return false;   -- fonte nova: negada até ser avaliada
end $$;
-- o painel de quem não é o titular: só o que é dele
create or replace function joana_memoria._isol_painel(q uuid) returns jsonb language sql stable set search_path = joana_memoria, pg_temp as $$
  select jsonb_build_object('status', 200, 'em', now(), 'restrito', true, 'regras', '[]'::jsonb,
    'demandas', coalesce((select jsonb_agg(x order by x.atualizado desc) from (select d.id, d.projeto, left(d.titulo, 120) titulo, d.tipo, d.prioridade, d.status, d.atualizado_em atualizado from public.demandas d
        where d.status <> 'concluida' and joana_memoria._isol_demanda(q, d.id, d.projeto) order by d.atualizado_em desc limit 10) x), '[]')) $$;

-- porta do dono dos dados (login dele no Estúdio): autorizar, revogar, listar. Ninguém autoriza o que é de outro
create or replace function public.joana_memoria_acesso(op text, p jsonb default '{}') returns jsonb language plpgsql security definer set search_path = joana_memoria, pg_temp as $f$
declare eu uuid := auth.uid(); alc text := p->>'alcance'; quem uuid; n bigint;
begin
  if eu is null then return jsonb_build_object('status', 403, 'erro', 'entre no Estúdio'); end if;
  if op = 'listar' then
    return jsonb_build_object('status', 200, 'dei', coalesce((select jsonb_agg(jsonb_build_object('pessoa', pessoa, 'alcance', alcance, 'em', em) order by id) from (select distinct on (pessoa, alcance) * from autorizacoes where dono = eu order by pessoa, alcance, id desc) a where acao = 'autorizar'), '[]'),
      'recebi', coalesce((select jsonb_agg(jsonb_build_object('dono', dono, 'alcance', alcance, 'em', em) order by id) from (select distinct on (dono, alcance) * from autorizacoes where pessoa = eu order by dono, alcance, id desc) a where acao = 'autorizar'), '[]')); end if;
  if op is null or op not in ('autorizar', 'revogar') then return jsonb_build_object('status', 400, 'erro', 'operação: autorizar, revogar ou listar'); end if;
  if coalesce(p->>'pessoa', '') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' or alc is null or alc !~ '^(global|projeto:[a-z0-9_-]{1,40}|conversa:DEM-[0-9]{8}-[0-9A-Z]{8})$' then return jsonb_build_object('status', 422, 'erro', 'pessoa e alcance (global, projeto:<id> ou conversa:<protocolo>)'); end if;
  quem := (p->>'pessoa')::uuid; if quem = eu then return jsonb_build_object('status', 422, 'erro', 'a autorização é para outra pessoa'); end if;
  if alc like 'conversa:%' then
    if not exists (select 1 from estudio_joana.pedidos where protocolo = substr(alc, 10) and solicitante = eu) then return jsonb_build_object('status', 403, 'erro', 'só o dono da conversa autoriza'); end if;
  elsif not _isol_titular(eu) then return jsonb_build_object('status', 403, 'erro', 'só o titular autoriza a memória'); end if;
  if op = 'autorizar' and not exists (select 1 from auth.users u where u.id = quem) then return jsonb_build_object('status', 404, 'erro', 'pessoa desconhecida'); end if;
  if _isol_registrada(eu, quem, alc) = (op = 'autorizar') then return jsonb_build_object('status', 200, 'repetida', true); end if;
  insert into autorizacoes (dono, pessoa, alcance, acao) values (eu, quem, alc, op) returning id into n; return jsonb_build_object('status', 201, 'id', n);
end $f$;

-- as portas que entregam memória ou histórico, com a trava em cada uma. Trecho esperado ausente ou em número diferente = PARAR, nada é aplicado
do $m$ declare f record; d text; t jsonb; n int; begin
  for f in select * from (values
    ('public.joana_memoria_busca(text,jsonb)', $j$[
      ["hist jsonb; idx jsonb;\nbegin", "hist jsonb; idx jsonb; quem uuid;\nbegin", 1],
      ["  if op = 'reindexar' then", "  quem := joana_memoria._isol_quem(p);   -- D4 · isolamento\n  if quem is null then return jsonb_build_object('status', 403, 'erro', 'sem identidade: informe o protocolo do pedido ou o login MCP'); end if;\n\n  if op = 'reindexar' then", 1],
      ["and (todos or s.escopo = 'global' or substr(s.escopo, 9) = any(permitidos))", "and (todos or s.escopo = 'global' or substr(s.escopo, 9) = any(permitidos)) and (s.situacao = 'ativa' or joana_memoria._isol_titular(quem)) and joana_memoria._isol_memoria(quem, s.escopo)", 2],
      ["    if not todos and r.projeto is not null and not (r.projeto = any(permitidos)) then", "    if not joana_memoria._isol_registro(quem, r.fonte, r.ref, r.projeto, r.origem, r.situacao) then return jsonb_build_object('status', 404, 'erro', 'registro não encontrado no índice', 'suficiente', false); end if;\n    if not todos and r.projeto is not null and not (r.projeto = any(permitidos)) then", 1],
      ["   where (todos or i.projeto is null or i.projeto = any(permitidos))", "   where (todos or i.projeto is null or i.projeto = any(permitidos)) and joana_memoria._isol_registro(quem, i.fonte, i.ref, i.projeto, i.origem, i.situacao)", 1],
      ["jsonb_build_object('total', (select count(*) from joana_memoria.indice), 'atualizados_agora', idx->'gravados')", "case when joana_memoria._isol_titular(quem) then jsonb_build_object('total', (select count(*) from joana_memoria.indice), 'atualizados_agora', idx->'gravados') end", 1]]$j$),
    ('public.joana_integral(text,jsonb)', $j$[
      ["from estado s where s.situacao = 'ativa' and s.escopo in ('global', 'projeto:' || pd.projeto, 'demanda:' || pd.protocolo)", "from estado s where s.situacao = 'ativa' and s.escopo in ('global', 'projeto:' || pd.projeto, 'demanda:' || pd.protocolo) and joana_memoria._isol_memoria(pd.solicitante, s.escopo)", 1]]$j$),
    ('public.joana_integral_painel(text,jsonb)', $j$[
      ["  if op = 'painel' then", "  if op in ('painel', 'consulta') then   -- D4 · isolamento\n    if joana_memoria._isol_quem(p) is null then return jsonb_build_object('status', 403, 'erro', 'sem identidade: informe o protocolo do pedido ou o login MCP'); end if;\n    if not joana_memoria._isol_titular(joana_memoria._isol_quem(p)) then return case op when 'painel' then joana_memoria._isol_painel(joana_memoria._isol_quem(p)) else jsonb_build_object('status', 200, 'tarefas', '[]'::jsonb) end; end if;\n    perform set_config('joana_memoria.isol_quem', joana_memoria._isol_quem(p)::text, true);\n  end if;\n\n  if op = 'painel' then", 1],
      ["from public.demandas where status <> 'concluida' order by", "from public.demandas where status <> 'concluida' and joana_memoria._isol_demanda(current_setting('joana_memoria.isol_quem')::uuid, id, projeto) order by", 1],
      ["from estudio_joana.eventos e where tipo in (", "from estudio_joana.eventos e where joana_memoria._isol_conversa(current_setting('joana_memoria.isol_quem')::uuid, e.protocolo) and tipo in (", 1]]$j$),
    ('public.joana_continuidade(text,jsonb)', $j$[
      ["not in ('global', 'projeto:' || pd.projeto, 'demanda:' || pd.protocolo)", "not in ('global', 'projeto:' || pd.projeto, 'demanda:' || pd.protocolo) and joana_memoria._isol_memoria(pd.solicitante, escopo)", 2]]$j$),
    ('joana_memoria._cont_chatgpt()', $j$[
      ["d.origem = 'joana' and", "d.origem = 'joana' and joana_memoria._isol_demanda((joana_memoria.cfg('renato_uid') #>> '{}')::uuid, d.id, d.projeto) and", 1],
      ["e.por = 'joana' and", "e.por = 'joana' and joana_memoria._isol_demanda((joana_memoria.cfg('renato_uid') #>> '{}')::uuid, d.id, d.projeto) and", 1]]$j$),
    ('public.joana_memoria_mcp(text,jsonb)', $j$[
      ["from joana_memoria.estado s where s.situacao = 'ativa'", "from joana_memoria.estado s where joana_memoria._isol_memoria(joana_memoria._isol_quem(p), s.escopo) and s.situacao = 'ativa'", 1],
      ["from joana_memoria.estado s where s.situacao = 'pendente'", "from joana_memoria.estado s where joana_memoria._isol_memoria(joana_memoria._isol_quem(p), s.escopo) and s.situacao = 'pendente'", 1]]$j$)) v(nome, trocas)
  loop
    if to_regprocedure(f.nome) is null then raise exception 'PARAR: falta a porta %', f.nome; end if;
    d := pg_get_functiondef(f.nome::regprocedure); if d like '%joana_memoria._isol_%' then continue; end if;   -- já com a trava
    insert into joana_memoria.isolamento_original (nome, definicao, md5) select f.nome, d, md5(prosrc) from pg_proc where oid = f.nome::regprocedure
      on conflict (nome) do update set definicao = excluded.definicao, md5 = excluded.md5, em = clock_timestamp();
    for t in select x from jsonb_array_elements(f.trocas::jsonb) x loop
      n := (length(d) - length(replace(d, t->>0, ''))) / length(t->>0); if n <> (t->>2)::int then raise exception 'PARAR: % tem % vez(es) o trecho «%», esperado %', f.nome, n, left(t->>0, 60), t->>2; end if;
      d := replace(d, t->>0, t->>1); end loop;
    execute d;
  end loop;
end $m$;

-- para depois de QUALQUER publicação da nativa: diz se alguma porta voltou sem a trava ou se surgiu porta nova que lê memória e ainda não foi avaliada
create or replace function joana_memoria.isolamento_conferir() returns jsonb language sql stable set search_path = public, joana_memoria, pg_temp as $$
  with n as (select p.oid::regprocedure::text nome, p.prosrc ~ '_isol_' trava from pg_proc p join pg_namespace s on s.oid = p.pronamespace
      where s.nspname = 'public' and p.prosrc ~ '(joana_memoria\.)?\m(estado s|indice i|itens)\M|estudio_joana\.eventos' and p.proname like 'joana%'),
  a(nome) as (values ('joana_memoria_renato(text,jsonb)'), ('joana_integral_estado(jsonb)'), ('joana_integral_registros(jsonb)'), ('joana_encaminhar(text,jsonb)'), ('joana_retorno(text,jsonb)'), ('joana_integral_trava(text,jsonb)'), ('joana_integral_imagens(jsonb)'), ('joana_integral_recuperar()'), ('joana_memoria_acesso(text,jsonb)'), ('joana_janelas(text,jsonb)'), ('joana_janelas_retomada(text)'), ('joana_operacao(text,jsonb)'), ('joana_operacional(jsonb)'), ('joana_missao(text,jsonb)')),   -- avaliadas: só do titular, ou só do próprio pedido, ou sem texto de conversa
  sem as (select o.nome from (values ('joana_memoria_busca(text,jsonb)'), ('joana_integral(text,jsonb)'), ('joana_integral_painel(text,jsonb)'), ('joana_continuidade(text,jsonb)'), ('joana_memoria_mcp(text,jsonb)')) o(nome) where not exists (select 1 from n where n.nome = o.nome and n.trava)
    union select n.nome from n where not n.trava and n.nome not in (select nome from a))
  select jsonb_build_object('ok', not exists (select 1 from sem), 'sem_trava', coalesce((select jsonb_agg(nome) from sem), '[]')) $$;

do $r$ declare f record; begin
  for f in select p.oid::regprocedure s from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'joana_memoria' and (p.proname like '\_isol\_%' or p.proname = 'isolamento_conferir') or n.nspname = 'public' and p.proname = 'joana_memoria_acesso' loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.s); end loop;
  grant execute on function public.joana_memoria_acesso(text, jsonb) to authenticated; grant execute on function joana_memoria.isolamento_conferir() to service_role;
end $r$;
do $c$ begin if not (joana_memoria.isolamento_conferir()->>'ok')::boolean then raise exception 'PARAR: %', joana_memoria.isolamento_conferir(); end if; end $c$;
