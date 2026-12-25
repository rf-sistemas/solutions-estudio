begin;
-- Identificação persistente por operação (D8, 25/12/2026). PROPOSTA, NÃO APLICADA. Cria só o esquema joana_op e a porta public.joana_operacao; não altera nenhuma função, tabela ou gatilho existente.
-- Cada escrita ganha um CÓDIGO guardado no servidor e entra na fila do seu ALVO (tarefa, demanda, pedido, "criar no projeto").
-- Regra única: só grava quem informa, em 'apos', a última operação daquele alvo. Quem não sabe recebe a lista do que já foi feito e nada é gravado.
-- Não depende de texto parecido, de prazo, de sessão nem do que a Joana lembra: quem perdeu o contexto não tem o código, ou tem um antigo.
create schema joana_op;
create table joana_op.config (id int primary key default 1 check (id = 1),
  prazo interval not null default '2 minutes',        -- execução sem conclusão além disso foi interrompida
  parecida float not null default 0.30,               -- a mesma medida da v2 (684 escritas reais); aqui é só segunda proteção
  memoria interval not null default '24 hours');      -- alcance da segunda proteção; a fila do alvo não tem prazo
insert into joana_op.config default values;
create table joana_op.operacao (
  id bigserial primary key, codigo text not null unique, usuario uuid not null, ferramenta text not null, alvos text[] not null check (alvos <> '{}'), sha text not null, sinais text[] not null default '{}', args jsonb, trecho text,
  estado text not null default 'executando' check (estado in ('executando','parcial','concluida','falhou','retomada')),   -- retomada: continuou em outra operação (retoma_de)
  reserva text not null, retoma_de bigint unique references joana_op.operacao, passos jsonb not null default '{}', resultado jsonb, motivo text, iniciada_em timestamptz not null, concluida_em timestamptz);
create index on joana_op.operacao using gin (alvos);
create index on joana_op.operacao (usuario, estado, iniciada_em);
create function joana_op.sinais(t text) returns text[] language sql immutable as $$ select coalesce(array_agg(distinct substr(md5(x),1,8) || ':' || length(x)), '{}') from regexp_split_to_table(lower(t), '[^[:alnum:]]+') x where x <> '' $$;
create function joana_op.semelhanca(a text[], b text[]) returns float language sql immutable as $$ select coalesce(sum(p) filter (where n = 2)::float / nullif(sum(p), 0), 0) from (select split_part(x, ':', 2)::int p, count(*) n from (select unnest(a) x union all select unnest(b)) z group by x) y $$;

-- ponto único de contato com a Central: a ordem com o número reservado já existe? (no laboratório, laboratorio.sql troca esta função)
create function joana_op.ordem_existe(p_id text) returns boolean language plpgsql stable as $$ begin return exists (select 1 from pts_hml.ordens where ordem_id = p_id); end $$;

-- execução interrompida: ordem reservada existe = concluiu; só a nota = parcial; nada = falhou (pode ser retomada pelo código)
create function joana_op.sanear(u uuid, t timestamptz) returns void language sql as $$
  update joana_op.operacao o set concluida_em = t, motivo = 'execução interrompida', estado = case when x.ha then 'concluida' when o.passos = '{}' then 'falhou' else 'parcial' end,
    resultado = case when x.ha then o.passos || jsonb_build_object('ordem_id', o.reserva, 'aviso', 'ordem emitida; acionamento sem confirmação') else nullif(o.passos, '{}') end
  from (select id, joana_op.ordem_existe(reserva) ha from joana_op.operacao where usuario = u and estado = 'executando' and iniciada_em < t - (select prazo from joana_op.config) for update) x where o.id = x.id $$;

-- a fila de um conjunto de alvos depois de uma posição: 10 com trecho, até 40 resumidas, e quantas ficaram de fora. As de texto mais próximo sobem.
create function joana_op.fila(u uuid, p_alvos text[], p_pos bigint[], p_sinais text[] default '{}') returns jsonb language sql stable as $$
  with f as (select o.*, row_number() over (order by joana_op.semelhanca(o.sinais, p_sinais) >= (select parecida from joana_op.config) desc, o.id desc) n from joana_op.operacao o where o.usuario = u and o.alvos && p_alvos and o.estado <> 'retomada'
      and exists (select 1 from unnest(p_alvos, p_pos) a(alvo, pos) where a.alvo = any(o.alvos) and o.id > a.pos))
  select jsonb_build_object('operacoes', coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('codigo', codigo, 'ferramenta', ferramenta, 'alvos', alvos, 'estado', case when estado = 'falhou' then 'interrompida ou recusada, sem efeito' else estado end, 'em', iniciada_em,
      'trecho', left(trecho, case when n <= 10 then 200 else 60 end), 'resultado', case when n <= 10 then resultado end, 'retomavel', case when estado in ('falhou','parcial') then true end)) order by n) filter (where n <= 50), '[]'), 'nao_mostradas', count(*) filter (where n > 50)) from f $$;
create function joana_op.ultimas(u uuid, p_alvos text[]) returns text[] language sql stable as $$ select coalesce(array_agg(distinct codigo), '{}') from unnest(p_alvos) a, lateral (select codigo from joana_op.operacao where usuario = u and a = any(alvos) and estado in ('executando','parcial','concluida') order by id desc limit 1) x $$;

create function joana_op.abrir(u uuid, p_ferramenta text, p_alvos text[], p_sha text, p_sinais text[], p_args jsonb default null, p_trecho text default null, p_apos text[] default '{}', p_distinta_de text[] default '{}',
  p_retomar text default null, p_reserva text default null, p_agora timestamptz default null) returns jsonb language plpgsql as $$
declare t timestamptz; c joana_op.config; o joana_op.operacao; r joana_op.operacao; pos bigint[]; motivo text; par text[]; v text;
begin
  perform pg_advisory_xact_lock(hashtextextended('joana_op:' || u::text, 0)); t := coalesce(p_agora, clock_timestamp());
  select * into c from joana_op.config; perform joana_op.sanear(u, t); p_apos := coalesce(p_apos, '{}'); p_distinta_de := coalesce(p_distinta_de, '{}');
  -- retomar pelo código: o servidor guardou o conteúdo; a Joana não precisa lembrar nem reescrever
  if p_retomar is not null then
    select * into r from joana_op.operacao where usuario = u and codigo = p_retomar; if r.id is null then return jsonb_build_object('veredito','desconhecida','executada',false); end if;
    while r.estado = 'retomada' loop select * into r from joana_op.operacao where retoma_de = r.id; end loop;
    if r.estado = 'executando' then return jsonb_build_object('veredito','em_andamento','executada',false,'codigo',r.codigo); end if;
    if r.estado = 'concluida' then return jsonb_build_object('veredito','repetida','executada',false,'codigo',r.codigo,'resultado',r.resultado,'ultima',joana_op.ultimas(u, r.alvos)); end if;
    p_ferramenta := r.ferramenta; p_alvos := r.alvos; p_sha := r.sha; p_sinais := r.sinais; p_args := r.args; p_trecho := r.trecho; p_distinta_de := p_distinta_de || r.codigo;
  end if;
  -- posição provada em cada alvo: a operação mais nova, daquele alvo e deste login, cujo código foi informado. Código inventado ou de outro login não prova nada
  select array_agg(coalesce((select max(id) from joana_op.operacao where usuario = u and codigo = any(p_apos) and a = any(alvos)), 0) order by n) into pos from unnest(p_alvos) with ordinality z(a, n);
  -- 1. há operação que o cliente não provou conhecer neste alvo: nada é gravado. Vale para qualquer texto, prazo, sessão ou destinatário
  select * into o from joana_op.operacao x where usuario = u and alvos && p_alvos and estado in ('executando','parcial','concluida') and id is distinct from r.id
    and exists (select 1 from unnest(p_alvos, pos) a(alvo, p) where a.alvo = any(x.alvos) and x.id > a.p) order by (sha = p_sha and ferramenta = p_ferramenta) desc, id desc limit 1;
  if o.id is not null then motivo := 'ha_operacao_que_voce_nao_informou'; v := case when o.sha = p_sha and o.ferramenta = p_ferramenta then case o.estado when 'concluida' then 'repetida' when 'executando' then 'em_andamento' else 'conferir' end else 'conferir' end; end if;
  -- 2. o código foi guardado, mas o conteúdo pode ter sido esquecido: ordem anterior da mesma tarefa, ou escrita parecida, tem de ser citada pelo código
  select coalesce(array_agg(codigo order by id desc), '{}') into par from joana_op.operacao x where usuario = u and ferramenta = p_ferramenta and alvos && p_alvos and estado in ('executando','parcial','concluida') and id is distinct from r.id and not codigo = any(p_distinta_de)
    and ((iniciada_em > t - c.memoria and (sha = p_sha or sinais && p_sinais and joana_op.semelhanca(sinais, p_sinais) >= c.parecida))
      or (ferramenta = 'ordem_emitir' and not codigo = any(p_apos) and id = (select max(id) from joana_op.operacao y where usuario = u and ferramenta = 'ordem_emitir' and alvos && p_alvos and estado in ('executando','parcial','concluida'))));
  if o.id is null and par <> '{}' then
    select * into o from joana_op.operacao where codigo = par[1];
    if o.sha = p_sha and o.estado = 'parcial' and r.id is null then r := o; o := null;   -- a mesma, que ficou pela metade: continua de onde parou
    elsif o.sha = p_sha and o.estado = 'executando' then motivo := 'em_execucao'; v := 'em_andamento'; else motivo := 'parecida_ou_ordem_anterior'; v := 'conferir'; end if;
  end if;
  if o.id is not null then
    return jsonb_build_object('veredito', v, 'executada', false, 'motivo', motivo, 'codigo', o.codigo, 'resultado', o.resultado, 'ultima', joana_op.ultimas(u, p_alvos), 'parecidas', par)
      || case when motivo = 'ha_operacao_que_voce_nao_informou' then joana_op.fila(u, p_alvos, pos, p_sinais) else (select jsonb_build_object('operacoes', jsonb_agg(jsonb_build_object('codigo',codigo,'ferramenta',ferramenta,'estado',estado,'em',iniciada_em,'trecho',trecho,'resultado',resultado) order by id desc)) from joana_op.operacao where codigo = any(par)) end
      || jsonb_build_object('como_seguir', 'Nada foi gravado. Compare você mesmo com as operações listadas; não pergunte à pessoa. Se a sua já está entre elas, está feita: não reenvie. Se ficou interrompida ou parcial, chame de novo com retomar = código dela e apos = ultima. Se é outra, reenvie com apos = ultima' || case when par = '{}' then '.' else ' e distinta_de = parecidas.' end);
  end if;
  -- a mesma escrita, igual, que falhou sem efeito também continua, para a fila não mostrar duas
  if r.id is null then select * into r from joana_op.operacao where usuario = u and ferramenta = p_ferramenta and alvos = p_alvos and sha = p_sha and estado = 'falhou' and iniciada_em > t - c.memoria order by id desc limit 1; end if;
  if r.id is not null then update joana_op.operacao set estado = 'retomada' where id = r.id; end if;
  insert into joana_op.operacao (codigo, usuario, ferramenta, alvos, sha, sinais, args, trecho, reserva, retoma_de, passos, iniciada_em) values (p_ferramenta || '.' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)), u, p_ferramenta, p_alvos, p_sha, p_sinais, p_args, left(p_trecho, 200),
    coalesce(r.reserva, p_reserva, 'ORD-LAB-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,16))), r.id, coalesce(r.passos, '{}'), t) returning * into o;
  return jsonb_build_object('veredito','executar','operacao',o.id,'codigo',o.codigo,'reserva',o.reserva,'passos',o.passos,'retomada',r.id is not null) || case when p_retomar is not null then jsonb_build_object('args', o.args) else '{}' end;
end $$;

-- leitura para quem perdeu sessão ou contexto: por alvo, o que já foi feito e o que ficou interrompido. Vai dentro de estado_operacional e de pts_tarefa
create function joana_op.ler(u uuid, p_alvos text[] default null, t timestamptz default clock_timestamp()) returns jsonb language plpgsql as $$ begin
  perform pg_advisory_xact_lock(hashtextextended('joana_op:' || u::text, 0)); perform joana_op.sanear(u, t);
  return (select coalesce(jsonb_agg(jsonb_build_object('alvo', a, 'ultima', joana_op.ultimas(u, array[a])) || joana_op.fila(u, array[a], array[0::bigint]) order by a), '[]')
    from (select unnest(coalesce(p_alvos, (select array_agg(distinct x) from joana_op.operacao, unnest(alvos) x where usuario = u and iniciada_em > t - interval '24 hours'))) a) z); end $$;

-- só quem está executando grava; a linha fica presa até o fim da transação do efeito. Execução dada como interrompida não grava depois
create function joana_op.exigir(o bigint) returns joana_op.operacao language plpgsql as $$ declare r joana_op.operacao; begin
  select * into r from joana_op.operacao where id = o for update; if r.id is null or r.estado <> 'executando' then raise exception 'execução superada: nada foi gravado'; end if; return r; end $$;
create function joana_op.concluir(o bigint, res jsonb, t timestamptz default clock_timestamp()) returns jsonb language plpgsql as $$ declare x joana_op.operacao; begin
  x := joana_op.exigir(o); update joana_op.operacao set estado = 'concluida', resultado = res, concluida_em = t where id = o; return jsonb_build_object('veredito','feita','codigo',x.codigo,'resultado',res); end $$;
create function joana_op.falhar(o bigint, m text, t timestamptz default clock_timestamp()) returns jsonb language plpgsql as $$ declare x joana_op.operacao; begin
  x := joana_op.exigir(o); if joana_op.ordem_existe(x.reserva) then return joana_op.concluir(o, x.passos || jsonb_build_object('ordem_id', x.reserva, 'aviso', m), t); end if;
  update joana_op.operacao set estado = case when passos = '{}' then 'falhou' else 'parcial' end, motivo = m, resultado = nullif(passos,'{}'), concluida_em = t where id = o returning * into x; return jsonb_build_object('veredito', x.estado, 'codigo', x.codigo, 'motivo', m); end $$;

-- porta única para a Edge. Conclusão e falha são tolerantes: se o efeito já concluiu a operação na própria transação, vale o que está no banco (resposta perdida entre banco e Edge não vira falha)
-- efeito no PTS e conclusão na MESMA transação, sem mexer em public.pts_hml_joana: ou os dois ficam, ou nenhum. p_passo = parte de uma operação maior (nota que também vira ordem)
create function joana_op.executar(x joana_op.operacao, p_acao text, p jsonb, p_passo text default null) returns jsonb language plpgsql as $$ declare r jsonb; begin
  if p_acao not in ('nota','criar','pedir_decisao') then raise exception 'ação não permitida'; end if;
  if p_passo is not null and x.passos ? p_passo then return x.passos->p_passo; end if;
  x := joana_op.exigir(x.id); r := public.pts_hml_joana(p_acao, p); if r ? 'erro' then return r; end if;   -- recusa do PTS: nada gravado; a Edge registra a falha
  if p_passo is not null then update joana_op.operacao set passos = passos || jsonb_build_object(p_passo, r) where id = x.id; return r; end if;
  return joana_op.concluir(x.id, r)->'resultado'; end $$;
create function joana_op.porta(op text, p jsonb) returns jsonb language plpgsql as $$ declare u uuid := (p->>'login_mcp')::uuid; x joana_op.operacao; l text[]; begin
  if op = 'abrir' then return joana_op.abrir(u, p->>'ferramenta', array(select jsonb_array_elements_text(p->'alvos')), md5((p->'args')::text), joana_op.sinais(p->>'texto'), p->'args', p->>'texto',
    array(select jsonb_array_elements_text(coalesce(p->'apos','[]'))), array(select jsonb_array_elements_text(coalesce(p->'distinta_de','[]'))), p->>'retomar', p->>'reserva'); end if;
  if op = 'ler' then l := array(select jsonb_array_elements_text(coalesce(p->'alvos','[]'))); return joana_op.ler(u, nullif(l, '{}')); end if;
  select * into x from joana_op.operacao where id = (p->>'operacao')::bigint and usuario = u for update; if x.id is null then raise exception 'operação desconhecida'; end if;
  if op = 'pts' and x.estado <> 'concluida' then return joana_op.executar(x, p->>'acao', p->'p', p->>'passo'); end if;
  if x.estado = 'concluida' then return jsonb_build_object('veredito','feita','codigo',x.codigo,'resultado',x.resultado); end if;
  if op = 'concluir' then return joana_op.concluir(x.id, p->'resultado'); elsif op = 'falhar' then return joana_op.falhar(x.id, left(p->>'motivo', 300)); end if; raise exception 'op desconhecida'; end $$;

-- só a Edge (service_role) chega aqui; o login vem da sessão conferida pela Edge, nunca do pedido
create function public.joana_operacao(op text, p jsonb default '{}') returns jsonb language sql security definer set search_path = pg_catalog, public, pg_temp as $$ select joana_op.porta(op, p) $$;
revoke all on schema joana_op from public;
revoke all on all tables in schema joana_op from public;
revoke all on all functions in schema joana_op from public;
do $$ begin execute 'revoke all on function public.joana_operacao(text, jsonb) from public'; if exists (select 1 from pg_roles where rolname = 'service_role') then
  revoke all on function public.joana_operacao(text, jsonb) from anon, authenticated; grant execute on function public.joana_operacao(text, jsonb) to service_role; end if; end $$;
commit;
