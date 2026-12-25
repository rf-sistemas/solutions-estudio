-- D4 · janelas delegadas à Joana nativa. LABORATÓRIO, NÃO APLICADO. Nasce DESLIGADO: instalar não abre, não fecha e não muda janela nenhuma.
-- Hoje cada janela exige a passkey do Renato, e só existe uma por vez. Aqui o Renato assina UMA delegação (DELEGACAO-JANELA/1), com agentes, limites,
-- projetos e data final; dentro dela a Joana abre, renova e encerra uma janela por desenvolvedor. Ele revoga quando quiser, sem assinatura.
--  · A delegação pode ser permanente ("ate permanente") ou ter data final. Nos dois casos ele revoga na hora, e trocar a passkey registrada também a invalida.
--  · Terminou uma ordem, a rodada solta a próxima que já estava assinada e pendente, pelo reacionamento que a Central já tem (a função confere a assinatura de novo).
--  · A passkey é conferida NO BANCO ao registrar e de novo a cada abertura, sobre o texto guardado. Quem tem só a chave de serviço não cria nem amplia delegação.
--  · Nada é afrouxado: política, bloqueio, teto de 24 h, orçamento, limite do canal e a guarda da JANELA/2 continuam valendo por cima. Vale sempre o menor.
--  · Agente com custo por acionamento maior que zero nunca abre por aqui.
--  · A janela delegada é uma linha comum de pts_hml.janelas (versão JANELA-D/1): saldo, guarda, retomada e ritmo a leem sem mudar.
--  · Funções existentes alteradas, por trecho conferido: pts_central_janela (6 trechos) e, se instalada, joana_operacional (1). Desligado, o resultado é o mesmo.
-- Pré-requisitos: JANELA/2; d1_chave_renato() + d1_passkey_banco.sql (8712f73). Volta: janelas_delegadas_volta.sql. Ligar: ligar.sql.
begin;
do $$ begin
  if to_regclass('pts_hml.jd_delegacoes') is not null then raise exception 'PARAR: já instalado'; end if;
  if to_regprocedure('pts_hml.d1_passkey_confere(text,jsonb)') is null or to_regprocedure('pts_hml.d1_chave_renato()') is null then raise exception 'PARAR: falta a passkey conferida no banco (d1_chave_renato e d1_passkey_banco.sql)'; end if;
  if to_regprocedure('pts_hml._central_saldo(text)') is null then raise exception 'PARAR: falta a JANELA/2'; end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'pts_hml.acionamentos_central'::regclass and tgname = 'acionamento_guarda' and tgenabled = 'O') then raise exception 'PARAR: falta a guarda da JANELA/2 (acionamento_guarda)'; end if;
  if exists (select 1 from pts_hml.janelas where encerrada_em is null) then raise exception 'PARAR: há janela aberta; encerre antes'; end if;
end $$;

insert into pts_hml.config (chave, valor) values ('jd_delegacao', '{"ligado": false, "antecedencia_min": 30, "ocioso_min": 60, "falhas_seguidas": 3, "max_aberturas_24h": 48}');

create table pts_hml.jd_delegacoes (
  id bigserial primary key, ordem_id text not null unique, ord jsonb not null, assinatura jsonb not null, corpo jsonb not null, ate timestamptz not null,
  registrada_em timestamptz not null default clock_timestamp(), encerrada_em timestamptz, encerrada_por text, motivo text);
create unique index jd_uma_vigente on pts_hml.jd_delegacoes ((true)) where encerrada_em is null;
create table pts_hml.jd_janelas (   -- de qual delegação veio cada janela, e por quê
  janela bigint primary key references pts_hml.janelas(id), delegacao bigint not null references pts_hml.jd_delegacoes(id), agente text not null,
  origem text not null, motivo text not null, renova bigint references pts_hml.janelas(id), em timestamptz not null default clock_timestamp());
create table pts_hml.jd_agentes (   -- ajuste operacional, sempre dentro do assinado
  agente text primary key, limite_janela int check (limite_janela between 1 and 12), limite_dia int check (limite_dia between 1 and 24), horas int check (horas between 1 and 24),
  pausado_em timestamptz, pausado_por text, pausa_motivo text, retomado_em timestamptz, recusa text);
create table pts_hml.jd_eventos (id bigserial primary key, em timestamptz not null default clock_timestamp(), tipo text not null, agente text, delegacao text, janela text, origem text not null, detalhe text not null);
create table pts_hml.jd_pedidos (chave text primary key, resposta jsonb not null, em timestamptz not null default clock_timestamp());   -- mensagem repetida não age duas vezes

create function pts_hml._jd_delegacao_imutavel() returns trigger language plpgsql as $$ begin
  if tg_op = 'DELETE' then raise exception 'delegação não se apaga'; end if;
  if old.encerrada_em is not null or new.encerrada_em is null or (new.id, new.ordem_id, new.ord, new.assinatura, new.corpo, new.ate, new.registrada_em) is distinct from (old.id, old.ordem_id, old.ord, old.assinatura, old.corpo, old.ate, old.registrada_em) then raise exception 'delegação só muda para encerrar'; end if;
  return new; end $$;
create trigger jd_delegacao_imutavel before update or delete on pts_hml.jd_delegacoes for each row execute function pts_hml._jd_delegacao_imutavel();
do $$ declare t text; begin
  foreach t in array array['jd_janelas', 'jd_eventos', 'jd_pedidos'] loop
    execute format('create trigger %I before update or delete or truncate on pts_hml.%I for each statement execute function pts_hml.imutavel()', t || '_imutavel', t); end loop;
  create trigger jd_delegacoes_sem_truncate before truncate on pts_hml.jd_delegacoes for each statement execute function pts_hml.imutavel();
  foreach t in array array['jd_delegacoes', 'jd_janelas', 'jd_agentes', 'jd_eventos', 'jd_pedidos'] loop
    execute format('alter table pts_hml.%I enable row level security', t); execute format('revoke all on pts_hml.%I from public, anon, authenticated, service_role', t); end loop;
end $$;

-- ---------- leitura
create function pts_hml._jd_ligado() returns boolean language sql stable set search_path = pts_hml, pg_temp as $$ select coalesce(pts_hml.cfg('jd_delegacao')->'ligado' = 'true'::jsonb, false) $$;
create function pts_hml._jd_num(k text, padrao int, menor int, maior int) returns int language sql stable set search_path = pts_hml, pg_temp as $$   -- valor torto na configuração cai no padrão
  select case when jsonb_typeof(v) = 'number' and v::text ~ '^\d{1,4}$' and v::text::int between menor and maior then v::text::int else padrao end from (select pts_hml.cfg('jd_delegacao')->k v) x $$;
create function pts_hml._jd_da_joana(p_janela bigint) returns boolean language sql stable set search_path = pts_hml, pg_temp as $$ select exists (select 1 from pts_hml.jd_janelas where janela = p_janela) $$;
create function pts_hml._jd_evento(p_tipo text, p_agente text, p_deleg text, p_janela text, p_origem text, p_detalhe text) returns void language sql set search_path = pts_hml, pg_temp as $$
  insert into pts_hml.jd_eventos (tipo, agente, delegacao, janela, origem, detalhe) values (p_tipo, p_agente, p_deleg, p_janela, p_origem, left(p_detalhe, 400)) $$;

-- o texto que os leitores antigos veem como "a janela aberta". Uma só: a própria linha. Várias: a união, com o fim mais próximo (nunca promete além do que qualquer uma tem)
create function pts_hml._jd_vista(p_vigente boolean) returns setof pts_hml.janelas language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare j pts_hml.janelas; n int;
begin
  select count(*) into n from pts_hml.janelas where encerrada_em is null and (not p_vigente or fim > now());
  if n = 0 then return; end if;
  select * into j from pts_hml.janelas where encerrada_em is null and (not p_vigente or fim > now()) order by id desc limit 1;
  if n > 1 then
    select jsonb_object_agg(k.key, k.value), min(x.inicio), min(x.fim) into j.agentes, j.inicio, j.fim from pts_hml.janelas x, jsonb_each(x.agentes) k where x.encerrada_em is null and (not p_vigente or x.fim > now());
    select jsonb_object_agg(k.key, k.value) into j.teto24 from pts_hml.janelas x, jsonb_each(case when jsonb_typeof(x.teto24) = 'object' then x.teto24 else '{}' end) k where x.encerrada_em is null and (not p_vigente or x.fim > now());
    if exists (select 1 from pts_hml.janelas x where x.encerrada_em is null and (not p_vigente or x.fim > now()) and x.escopo is null) then j.escopo := null;
    else select jsonb_agg(distinct e) into j.escopo from pts_hml.janelas x, jsonb_array_elements(x.escopo) e where x.encerrada_em is null and (not p_vigente or x.fim > now()); end if;
  end if;
  return next j;
end $$;

-- ---------- a delegação assinada
create function pts_hml._jd_canonico(o jsonb) returns text language sql immutable parallel safe as $$   -- o mesmo canonicoOrdem do ordens-core.mjs; só textos
  select case when jsonb_typeof(o) = 'object' and not exists (select 1 from jsonb_each(o) e where jsonb_typeof(e.value) <> 'string')
    then '{' || coalesce((select string_agg(to_jsonb(e.key)::text || ':' || e.value::text, ',' order by convert_to(e.key, 'UTF8')) from jsonb_each(o) e), '') || '}' end $$;
-- "DELEGACAO-JANELA/1 joana-nativa | dev1-claude janela=6 dia=24 horas=12 | … | projetos * | custo 0 | ate 2027-01-24T23:59:59Z" → objeto, ou {"erro": …}
create function pts_hml._jd_ler(t text) returns jsonb language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
declare l text[] := string_to_array(t, ' | '); n int := coalesce(array_length(l, 1), 0); m text[]; ag jsonb := '{}'; pr jsonb;
begin
  if t is null or n < 5 or l[1] <> 'DELEGACAO-JANELA/1 joana-nativa' then return '{"erro":"texto fora do formato DELEGACAO-JANELA/1"}'; end if;
  for i in 2 .. n - 3 loop
    m := regexp_match(l[i], '^(dev1-claude|desenvolvedor-[2-8]) janela=([1-9]\d?) dia=([1-9]\d?) horas=([1-9]\d?)$');
    if m is null then return jsonb_build_object('erro', 'agente fora do formato: ' || left(l[i], 80)); end if;
    if ag ? m[1] then return jsonb_build_object('erro', 'agente repetido: ' || m[1]); end if;
    if m[2]::int > 12 or m[3]::int > 24 or m[4]::int > 24 or m[2]::int > m[3]::int then return jsonb_build_object('erro', m[1] || ': janela até 12, dia até 24, horas até 24, e janela não passa de dia'); end if;
    ag := ag || jsonb_build_object(m[1], jsonb_build_object('janela', m[2]::int, 'dia', m[3]::int, 'horas', m[4]::int));
  end loop;
  if l[n - 2] = 'projetos *' then pr := 'null'; elsif l[n - 2] ~ '^projetos [a-z0-9][a-z0-9_-]{0,39}(,[a-z0-9][a-z0-9_-]{0,39}){0,19}$' then pr := to_jsonb(string_to_array(substr(l[n - 2], 10), ',')); else return '{"erro":"projetos: \"*\" ou lista separada por vírgula"}'; end if;
  if l[n - 1] <> 'custo 0' then return '{"erro":"a delegação só vale com custo 0"}'; end if;
  if l[n] !~ '^ate (permanente|\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ)$' then return '{"erro":"falta o prazo (ate permanente, ou ate AAAA-MM-DDTHH:MM:SSZ)"}'; end if;
  return jsonb_build_object('agentes', ag, 'projetos', pr, 'ate', substr(l[n], 5));
end $$;
create function pts_hml._jd_ate(t text) returns timestamptz language sql stable set search_path = pg_catalog, pg_temp as $$ select case when t = 'permanente' then 'infinity'::timestamptz else t::timestamptz end $$;
-- null = é exatamente o que o Renato assinou
create function pts_hml._jd_assinada(o jsonb, a jsonb) returns text language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare c text; m text; begin
  if jsonb_typeof(o) is distinct from 'object' or o->>'versao' is distinct from 'ORD/1' or o->>'classe' is distinct from 'delegacao' or o->>'emissor' is distinct from 'renato.couto' or o->>'chave_id' is distinct from 'passkey'
     or coalesce(o->>'ordem_id', '') !~ '^ORD-\d{8}-[0-9A-Z]{8}$' or o ?| array['para', 'tipo', 'tarefa', 'referencia'] then return 'só vale delegação assinada pelo Renato com a passkey'; end if;
  c := pts_hml._jd_canonico(o); if c is null then return 'delegação fora do formato ORD/1 (só textos)'; end if;
  m := pts_hml.d1_passkey_confere(c, a); return case when m is not null then 'a passkey do Renato não confere no banco: ' || m end;
end $$;

-- ---------- o que falta para o agente ter janela (serve para D1 e para incluir D4 a D8 sem mudar código)
create function pts_hml.jd_prontidao(p_agente text) returns jsonb language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare c pts_hml.canais; pl jsonb := pts_hml._central_politica(p_agente); d pts_hml.jd_delegacoes; f jsonb := '[]'; e pts_hml.emissores; vale boolean;
begin
  select * into d from pts_hml.jd_delegacoes where encerrada_em is null and ate > now(); vale := d.id is not null;
  select * into c from pts_hml.canais where agente = p_agente; select * into e from pts_hml.emissores where id = c.emissor;
  if not vale then f := f || jsonb_build_object('codigo', 'sem_delegacao', 'falta', 'delegação assinada em vigor', 'quem', 'Renato');
  elsif not (d.corpo->'agentes' ? p_agente) then f := f || jsonb_build_object('codigo', 'fora_da_delegacao', 'falta', p_agente || ' não está na delegação assinada', 'quem', 'Renato'); end if;
  if c.agente is null then f := f || jsonb_build_object('codigo', 'sem_canal', 'falta', 'canal na Central', 'quem', 'D1');
  elsif c.tipo <> 'claude_code_api' then f := f || jsonb_build_object('codigo', 'canal_tipo', 'falta', 'canal do tipo rotina por API', 'quem', 'D1');
  elsif e.id is null or not e.ativo or e.expira_em <= now() then f := f || jsonb_build_object('codigo', 'credencial', 'falta', 'emissor ativo e dentro da validade', 'quem', 'Renato'); end if;
  if pl is null then f := f || jsonb_build_object('codigo', 'politica', 'falta', 'política válida (teto, máximo por janela, custo, orçamento)', 'quem', 'Renato');
  elsif (pl->>'bloqueado')::boolean then f := f || jsonb_build_object('codigo', 'bloqueado', 'falta', 'agente bloqueado pela política: ' || coalesce(pl->>'motivo', 'sem motivo'), 'quem', 'Renato');
  elsif (pl->>'custo_brl_acionamento')::numeric > 0 then f := f || jsonb_build_object('codigo', 'custo', 'falta', 'a política cobra por acionamento; a delegação só cobre custo zero', 'quem', 'Renato'); end if;
  return jsonb_build_object('agente', p_agente, 'pronto', f = '[]'::jsonb, 'faltas', f);
end $$;

-- há trabalho que precise de janela? ordem em curso ou pendente válida, ou pedido da Joana nativa esperando. O que já esperava quando uma janela fechou por falta de trabalho não conta de novo
create function pts_hml._jd_precisa(p_agente text) returns text language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare corte timestamptz; v int := coalesce((pts_hml.cfg('central_validade_min_min'))::text::int, 25); r boolean;
begin
  select max(j.encerrada_em) into corte from pts_hml.janelas j join pts_hml.jd_janelas d on d.janela = j.id where d.agente = p_agente and j.motivo_fim like 'sem trabalho%';
  corte := coalesce(corte, '-infinity');
  if exists (select 1 from pts_hml.ordens o where o.para = p_agente and o.tipo <> 'controle' and o.estado in ('acionada', 'recebida', 'em_execucao') and (o.expira_em is null or o.expira_em > now())) then return 'ordem em curso'; end if;
  if exists (select 1 from pts_hml.ordens o where o.para = p_agente and o.tipo <> 'controle' and o.estado = 'pendente' and o.ord is not null and o.expira_em > now() + make_interval(mins => v) and greatest(o.criada_em, o.atualizada_em) > corte) then return 'ordem pendente'; end if;
  if p_agente = 'dev1-claude' and to_regclass('joana_memoria.intencoes') is not null then
    execute $q$select exists (select 1 from joana_memoria.intencoes i where i.estado in ('registrada', 'aguardando') and i.em > now() - interval '72 hours' and i.atualizado_em > $1 and coalesce(i.motivo_codigo, 'sem_janela') in ('sem_janela', 'janela_curta', 'janela', 'teto_24h'))$q$ into r using corte;
    if r then return 'pedido do titular esperando janela'; end if;
  end if;
  return null;
end $$;

-- o D3 só desperta com a tarefa listada na janela ("*" não vale para ele). A lista sai das ordens assinadas e válidas dele, dentro dos projetos da delegação. Os demais: sem lista, a trava é o projeto
create function pts_hml._jd_escopo(p_agente text, cl jsonb) returns jsonb language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select case when p_agente = 'desenvolvedor-3' then (select jsonb_agg(distinct o.tarefa) from pts_hml.ordens o join pts_hml.tarefas t on t.id = o.tarefa where o.para = p_agente and o.tipo <> 'controle' and o.ord is not null and o.estado in ('pendente', 'acionada', 'recebida', 'em_execucao')
    and (o.expira_em is null or o.expira_em > now()) and (jsonb_typeof(cl->'projetos') is distinct from 'array' or cl->'projetos' ? t.projeto)) end $$;

-- quanto cabe agora: o menor entre o assinado, o ajuste, a política, o canal e o que resta das 24 h
create function pts_hml._jd_limites(p_agente text, cl jsonb) returns jsonb language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare g pts_hml.jd_agentes; s jsonb := pts_hml._central_saldo(p_agente); lim_c int; qj int; qd int; h int; cabe int; livre timestamptz;
begin
  select * into g from pts_hml.jd_agentes where agente = p_agente; select limite_dia into lim_c from pts_hml.canais where agente = p_agente;
  qj := least((cl->>'janela')::int, g.limite_janela, (s->>'max_janela')::int, lim_c); qd := least((cl->>'dia')::int, g.limite_dia, (s->>'teto_24h')::int); h := least((cl->>'horas')::int, g.horas);
  cabe := least(qj, qd - (s->>'usados_24h')::int);
  if cabe < 1 then select x.em + interval '24 hours' into livre from pts_hml.acionamentos_central x where x.agente = p_agente and x.em > now() - interval '24 hours' and pts_hml._janela_consome(x) order by x.em desc offset greatest(qd - 1, 0) limit 1; end if;
  return jsonb_build_object('janela', qj, 'dia', qd, 'horas', h, 'usados_24h', (s->>'usados_24h')::int, 'cabe', greatest(cabe, 0), 'libera_em', livre);
end $$;

-- ---------- abrir ou renovar. Quem chama já tem a trava 'central-janela'. Tudo numa transação: a janela antiga só fecha se a nova abrir
create function pts_hml._jd_abrir(p_agente text, p_renovar boolean, p_origem text, p_motivo text, p_qtd int default null, p_horas int default null) returns jsonb language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare d pts_hml.jd_delegacoes; j pts_hml.janelas; n pts_hml.janelas; pr jsonb; l jsonb; q int; v_fim timestamptz; m text; cod text; k int := pts_hml._jd_num('falhas_seguidas', 3, 2, 10); c pts_hml.canais; g pts_hml.jd_agentes; dele boolean;
begin
  if not pts_hml._jd_ligado() then return jsonb_build_object('status', 409, 'codigo', 'desligado', 'erro', 'a delegação de janelas está desligada'); end if;
  perform pg_advisory_xact_lock(hashtext('central-acionamento:' || p_agente));
  select * into j from pts_hml.janelas where encerrada_em is null and agentes ? p_agente for update;
  if j.id is not null and j.fim <= now() then perform pts_hml.janela_fechar(j.id, 'fim do prazo'); j := null; end if;
  dele := j.id is not null and pts_hml._jd_da_joana(j.id);
  -- pedido de abrir com a janela da própria Joana gasta ou no fim: tenta renovar; se não couber, a atual continua como está
  if dele and not p_renovar and (j.fim <= now() + make_interval(mins => pts_hml._jd_num('antecedencia_min', 30, 26, 180)) or (pts_hml._central_saldo(p_agente)->>'usados_janela')::int >= (j.agentes->>p_agente)::int) then
    pr := pts_hml._jd_abrir(p_agente, true, p_origem, p_motivo, p_qtd, p_horas); if (pr->>'status')::int = 201 then return pr; end if; end if;
  if j.id is not null and not (p_renovar and dele) then
    return jsonb_build_object('status', 200, 'codigo', 'ja_aberta', 'agente', p_agente, 'janela', j.ordem_id, 'fim', j.fim, 'quantidade', (j.agentes->>p_agente)::int, 'delegada', dele, 'nao_renovada', pr->>'erro'); end if;
  if p_renovar and j.id is null then return jsonb_build_object('status', 404, 'codigo', 'sem_janela', 'erro', 'não há janela aberta de ' || p_agente || ' para renovar'); end if;
  select * into g from pts_hml.jd_agentes where agente = p_agente;
  if g.pausado_em is not null then return jsonb_build_object('status', 409, 'codigo', 'pausado', 'erro', 'as janelas de ' || p_agente || ' estão pausadas: ' || coalesce(g.pausa_motivo, 'sem motivo')); end if;
  pr := pts_hml.jd_prontidao(p_agente);
  if not (pr->>'pronto')::boolean then return jsonb_build_object('status', 403, 'codigo', pr #>> '{faltas,0,codigo}', 'erro', 'janela de ' || p_agente || ' não aberta: falta ' || (pr #>> '{faltas,0,falta}'), 'faltas', pr->'faltas'); end if;
  select * into d from pts_hml.jd_delegacoes where encerrada_em is null and ate > now();
  m := pts_hml._jd_assinada(d.ord, d.assinatura); if m is null and (pts_hml._jd_ler(d.ord->>'texto') is distinct from d.corpo or pts_hml._jd_ate(d.corpo->>'ate') is distinct from d.ate) then m := 'o conteúdo guardado não é o do texto assinado'; end if;
  if m is not null then
    insert into pts_hml.alertas (chave, tipo, agente, detalhe) values ('jd:assinatura:' || d.id, 'jd_delegacao_invalida', p_agente, 'delegação ' || d.ordem_id || ' recusada: ' || m) on conflict (chave) do nothing;
    return jsonb_build_object('status', 403, 'codigo', 'assinatura', 'erro', m); end if;
  -- os últimos disparos falharam em sequência: insistir só gastaria saldo. Para até o Renato mandar retomar
  if (select count(*) = k and bool_and(x.resultado = 'falhou') from (select a.resultado from pts_hml.acionamentos_central a where a.agente = p_agente and a.em > greatest(now() - interval '24 hours', coalesce(g.retomado_em, '-infinity')) order by a.em desc, a.id desc limit k) x) then
    m := 'os últimos ' || k || ' acionamentos falharam';
    insert into pts_hml.jd_agentes (agente, pausado_em, pausado_por, pausa_motivo) values (p_agente, clock_timestamp(), 'protecao', m) on conflict (agente) do update set pausado_em = excluded.pausado_em, pausado_por = excluded.pausado_por, pausa_motivo = excluded.pausa_motivo;
    insert into pts_hml.alertas (chave, tipo, agente, detalhe) values ('jd:falhas:' || p_agente || ':' || clock_timestamp(), 'jd_pausa_por_falhas', p_agente, 'janelas de ' || p_agente || ' pausadas: ' || m) on conflict (chave) do nothing;
    perform pts_hml._jd_evento('pausada', p_agente, d.ordem_id, j.ordem_id, 'protecao', m);
    return jsonb_build_object('status', 409, 'codigo', 'pausado', 'erro', 'as janelas de ' || p_agente || ' foram pausadas: ' || m); end if;
  if (select count(*) from pts_hml.jd_janelas x where x.agente = p_agente and x.em > now() - interval '24 hours') >= pts_hml._jd_num('max_aberturas_24h', 48, 1, 200) then
    return jsonb_build_object('status', 409, 'codigo', 'aberturas', 'erro', p_agente || ' já teve o máximo de aberturas em 24 h'); end if;
  l := pts_hml._jd_limites(p_agente, d.corpo->'agentes'->p_agente); q := least((l->>'cabe')::int, p_qtd);
  if (l->>'cabe')::int < 1 then return jsonb_build_object('status', 409, 'codigo', 'sem_saldo', 'erro', p_agente || ' já usou ' || (l->>'usados_24h') || ' de ' || (l->>'dia') || ' acionamentos nas últimas 24 h', 'libera_em', l->'libera_em'); end if;
  if q < 1 or p_horas < 1 then return jsonb_build_object('status', 422, 'codigo', 'pedido', 'erro', 'quantidade e horas têm de ser 1 ou mais'); end if;
  v_fim := least(date_trunc('second', now()) + make_interval(hours => least((l->>'horas')::int, p_horas)), d.ate);
  if v_fim < now() + make_interval(mins => pts_hml._jd_num('antecedencia_min', 30, 26, 180)) then return jsonb_build_object('status', 409, 'codigo', 'delegacao_no_fim', 'erro', 'a delegação termina em ' || to_char(d.ate at time zone 'America/Bahia', 'DD/MM HH24:MI') || ' (Bahia): falta tempo para uma janela útil'); end if;
  loop cod := 'ORD-' || to_char(now() at time zone 'America/Bahia', 'YYYYMMDD') || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 8)); exit when not exists (select 1 from pts_hml.janelas where ordem_id = cod) and not exists (select 1 from pts_hml.ordens where ordem_id = cod); end loop;
  select * into c from pts_hml.canais where agente = p_agente;
  if j.id is not null then perform pts_hml.janela_fechar(j.id, 'renovada: ' || cod); end if;
  insert into pts_hml.janelas (ordem_id, ord, assinatura, humano, agentes, anterior, fim, versao, escopo, teto24)
    values (cod, jsonb_build_object('versao', 'JANELA-D/1', 'ordem_id', cod, 'emissor', 'joana', 'classe', 'janela_delegada', 'delegacao', d.ordem_id, 'motivo', left(p_motivo, 200)), jsonb_build_object('delegacao', d.ordem_id), 'joana-nativa',
      jsonb_build_object(p_agente, q), jsonb_build_object(p_agente, jsonb_build_object('ativo', c.ativo, 'limite_dia', c.limite_dia)), v_fim, 'JANELA-D/1', pts_hml._jd_escopo(p_agente, d.corpo), jsonb_build_object(p_agente, (pts_hml._central_politica(p_agente)->>'teto_24h')::int)) returning * into n;
  insert into pts_hml.jd_janelas (janela, delegacao, agente, origem, motivo, renova) values (n.id, d.id, p_agente, p_origem, left(p_motivo, 200), j.id);
  update pts_hml.canais set ativo = true where agente = p_agente; update pts_hml.jd_agentes set recusa = null where agente = p_agente;
  perform pts_hml._jd_evento(case when j.id is null then 'aberta' else 'renovada' end, p_agente, d.ordem_id, cod, p_origem, p_motivo || '; ' || q || ' acionamento(s) até ' || to_char(v_fim at time zone 'America/Bahia', 'DD/MM HH24:MI') || ' (Bahia)' || coalesce('; substitui ' || j.ordem_id, ''));
  return jsonb_build_object('status', 201, 'codigo', case when j.id is null then 'aberta' else 'renovada' end, 'agente', p_agente, 'janela', cod, 'fim', v_fim, 'quantidade', q, 'delegada', true, 'substitui', j.ordem_id);
end $$;

create function pts_hml._jd_fechar(p_janela bigint, p_motivo text, p_origem text) returns jsonb language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare r jsonb; a text; dl text; begin
  r := pts_hml.janela_fechar(p_janela, p_motivo);
  if (r->>'status')::int = 200 then select x.agente, y.ordem_id into a, dl from pts_hml.jd_janelas x join pts_hml.jd_delegacoes y on y.id = x.delegacao where x.janela = p_janela; perform pts_hml._jd_evento('encerrada', a, dl, r->>'janela', p_origem, p_motivo); end if;
  return r; end $$;
create function pts_hml._jd_pausar(p_agente text, p_por text, p_motivo text) returns void language plpgsql security definer set search_path = pts_hml, pg_temp as $$ begin
  insert into pts_hml.jd_agentes (agente, pausado_em, pausado_por, pausa_motivo) values (p_agente, clock_timestamp(), p_por, left(p_motivo, 200)) on conflict (agente) do update set pausado_em = excluded.pausado_em, pausado_por = excluded.pausado_por, pausa_motivo = excluded.pausa_motivo;
  perform pts_hml._jd_evento('pausada', p_agente, null, null, p_por, p_motivo); end $$;

-- ---------- a rodada: o que a Joana faz sozinha, a cada minuto. Sem IA e sem custo. O erro num agente não para os outros
create function pts_hml.jd_rodada() returns jsonb language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare d pts_hml.jd_delegacoes; j pts_hml.janelas; a text; need text; r jsonb; prox text; feito jsonb := '[]'; ant interval := make_interval(mins => pts_hml._jd_num('antecedencia_min', 30, 26, 180)); oc interval := make_interval(mins => pts_hml._jd_num('ocioso_min', 60, 10, 1440)); usados int; pausa timestamptz; x record;
begin
  if not pts_hml._jd_ligado() and not exists (select 1 from pts_hml.janelas k join pts_hml.jd_janelas z on z.janela = k.id where k.encerrada_em is null) then return jsonb_build_object('status', 200, 'ligado', false, 'feito', feito); end if;
  if not pg_try_advisory_xact_lock(hashtext('central-janela')) then return jsonb_build_object('status', 200, 'ocupada', true, 'feito', feito); end if;   -- outra rodada ou o Renato está mexendo: fica para o próximo minuto
  select * into d from pts_hml.jd_delegacoes where encerrada_em is null;
  if d.id is not null and d.ate <= now() then
    update pts_hml.jd_delegacoes set encerrada_em = clock_timestamp(), encerrada_por = 'prazo', motivo = 'fim do prazo assinado' where id = d.id; perform pts_hml._jd_evento('delegacao_vencida', null, d.ordem_id, null, 'rotina', 'fim do prazo assinado');
    insert into pts_hml.alertas (chave, tipo, detalhe) values ('jd:venceu:' || d.id, 'jd_delegacao_vencida', 'a delegação ' || d.ordem_id || ' terminou; a Joana não abre janelas até nova assinatura do Renato') on conflict (chave) do nothing; d := null;
  elsif d.id is not null and d.ate < now() + interval '72 hours' then
    insert into pts_hml.alertas (chave, tipo, detalhe) values ('jd:vence:' || d.id, 'jd_delegacao_vence', 'a delegação ' || d.ordem_id || ' termina em ' || to_char(d.ate at time zone 'America/Bahia', 'DD/MM HH24:MI') || ' (Bahia); para continuar, o Renato assina outra') on conflict (chave) do nothing; end if;
  for x in select k.id, z.agente from pts_hml.janelas k join pts_hml.jd_janelas z on z.janela = k.id where k.encerrada_em is null order by k.id loop
    if not pts_hml._jd_ligado() or d.id is null or not (d.corpo->'agentes' ? x.agente) then
      r := pts_hml._jd_fechar(x.id, case when not pts_hml._jd_ligado() then 'delegação desligada' else 'sem delegação em vigor' end, 'rotina'); feito := feito || jsonb_build_object('agente', x.agente, 'codigo', 'encerrada', 'motivo', r->>'motivo'); end if;
  end loop;
  if not pts_hml._jd_ligado() or d.id is null then return jsonb_build_object('status', 200, 'ligado', pts_hml._jd_ligado(), 'delegacao', d.ordem_id, 'feito', feito); end if;
  for a in select k from jsonb_object_keys(d.corpo->'agentes') k order by k loop
    begin
      r := null; need := pts_hml._jd_precisa(a); select pausado_em into pausa from pts_hml.jd_agentes where agente = a;
      select * into j from pts_hml.janelas where encerrada_em is null and fim > now() and agentes ? a;
      if j.id is null then
        if need is not null and pausa is null then r := pts_hml._jd_abrir(a, false, 'rotina', need); end if;
      elsif pts_hml._jd_da_joana(j.id) then
        select count(*) into usados from pts_hml.acionamentos_central y where y.agente = a and y.em >= j.inicio and pts_hml._janela_consome(y);
        if need is null and j.fim <= now() + ant then r := pts_hml._jd_fechar(j.id, 'sem trabalho perto do fim', 'rotina') || '{"codigo":"encerrada"}';
        elsif need is not null and need <> 'ordem em curso' and usados >= (j.agentes->>a)::int then r := pts_hml._jd_abrir(a, true, 'rotina', 'quantidade usada, ' || need);
        elsif need is not null and not (coalesce(j.escopo, '[]') @> coalesce(pts_hml._jd_escopo(a, d.corpo), '[]')) then r := pts_hml._jd_abrir(a, true, 'rotina', 'tarefa nova na lista');
        elsif need is not null and j.fim <= now() + ant then r := pts_hml._jd_abrir(a, true, 'rotina', 'perto do fim, ' || need);
        elsif need is distinct from 'ordem em curso' and j.inicio <= now() - oc and not exists (select 1 from pts_hml.acionamentos_central y where y.agente = a and y.em > now() - oc) then r := pts_hml._jd_fechar(j.id, 'sem trabalho', 'rotina') || '{"codigo":"encerrada"}'; end if;
      end if;
      if r is not null then
        if (r->>'status')::int >= 400 then   -- a mesma recusa repetida a cada minuto só é registrada uma vez
          insert into pts_hml.jd_agentes (agente) values (a) on conflict do nothing; update pts_hml.jd_agentes set recusa = r->>'codigo' where agente = a and recusa is distinct from r->>'codigo';
          if found then perform pts_hml._jd_evento('recusada', a, d.ordem_id, null, 'rotina', r->>'erro'); end if; end if;
        feito := feito || (jsonb_build_object('agente', a) || r); end if;
      if pausa is null and exists (select 1 from pts_hml.janelas k join pts_hml.jd_janelas z on z.janela = k.id where k.encerrada_em is null and k.fim > now() and z.agente = a) then
        prox := pts_hml._jd_proxima(a); if prox is not null then feito := feito || jsonb_build_object('agente', a, 'codigo', 'despachada', 'ordem', prox); end if; end if;
    exception when others then
      insert into pts_hml.alertas (chave, tipo, agente, detalhe) values ('jd:erro:' || a || ':' || current_date, 'jd_erro', a, left('rodada de janelas: ' || sqlerrm, 500)) on conflict (chave) do nothing;
      feito := feito || jsonb_build_object('agente', a, 'codigo', 'erro', 'erro', sqlerrm);
    end;
  end loop;
  return jsonb_build_object('status', 200, 'ligado', true, 'delegacao', d.ordem_id, 'feito', feito);
end $$;

-- ---------- travas nas tabelas da Central
create function pts_hml._jd_uma_por_agente() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$ begin
  if exists (select 1 from pts_hml.janelas j, jsonb_object_keys(new.agentes) k where j.encerrada_em is null and j.agentes ? k) then raise exception 'central: já há janela aberta para um destes agentes' using errcode = 'P0001'; end if;
  return new; end $$;
create trigger jd_uma_por_agente before insert on pts_hml.janelas for each row execute function pts_hml._jd_uma_por_agente();
-- por que uma janela delegada não pode acionar agora (null = pode, ou a janela não é delegada)
create function pts_hml._jd_recusa(p_agente text, p_tarefa text) returns jsonb language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare j pts_hml.janelas; d pts_hml.jd_delegacoes; l jsonb; pj text; begin
  select * into j from pts_hml.janelas where encerrada_em is null and fim > now() and agentes ? p_agente;
  if j.id is null or (j.versao <> 'JANELA-D/1' and not pts_hml._jd_da_joana(j.id)) then return null; end if;
  select y.* into d from pts_hml.jd_janelas x join pts_hml.jd_delegacoes y on y.id = x.delegacao where x.janela = j.id;
  if not pts_hml._jd_ligado() or d.id is null or d.encerrada_em is not null or d.ate <= now() then return jsonb_build_object('motivo', 'sem_janela', 'detalhe', 'a delegação desta janela não está mais em vigor'); end if;
  if exists (select 1 from pts_hml.jd_agentes where agente = p_agente and pausado_em is not null) then return jsonb_build_object('motivo', 'sem_janela', 'detalhe', 'as janelas de ' || p_agente || ' estão pausadas'); end if;
  select projeto into pj from pts_hml.tarefas where id = p_tarefa;
  if jsonb_typeof(d.corpo->'projetos') = 'array' and not (d.corpo->'projetos' ? coalesce(pj, '')) then return jsonb_build_object('motivo', 'escopo', 'detalhe', 'o projeto ' || coalesce(pj, '?') || ' está fora da delegação assinada'); end if;
  l := pts_hml._jd_limites(p_agente, d.corpo->'agentes'->p_agente);
  if (l->>'usados_24h')::int >= (l->>'dia')::int then return jsonb_build_object('motivo', 'teto_24h', 'detalhe', 'limite de ' || (l->>'dia') || ' acionamentos em 24 h da delegação atingido'); end if;
  return null; end $$;
create function pts_hml._jd_guarda() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$ declare r jsonb; begin   -- roda depois de acionamento_guarda, que já tem a trava do agente
  -- a mesma ordem não dispara duas vezes, nem com dois ciclos da função ao mesmo tempo: 1 disparo + 1 por retomada registrada (a regra que o D3 já usa)
  if exists (select 1 from pts_hml.janelas j where j.encerrada_em is null and j.fim > now() and j.agentes ? new.agente and pts_hml._jd_da_joana(j.id))
     and (select count(*) from pts_hml.acionamentos_central a where a.ordem = new.ordem) > (select count(*) from pts_hml.ordem_atividade f where f.ordem = new.ordem and f.fase = 'retomada') then
    raise exception 'central: acionamento de % recusado (repetido): a ordem já foi acionada', new.agente using errcode = 'P0001'; end if;
  r := pts_hml._jd_recusa(new.agente, (select tarefa from pts_hml.ordens where id = new.ordem));
  if r is not null then raise exception 'central: acionamento de % recusado (%): %', new.agente, r->>'motivo', r->>'detalhe' using errcode = 'P0001'; end if;
  return new; end $$;
create trigger acionamento_jd before insert on pts_hml.acionamentos_central for each row execute function pts_hml._jd_guarda();
-- com o agente na delegação, falta de saldo ou lista de tarefas desatualizada fazem a ordem ESPERAR (motivo sem_janela), em vez de virar impedimento que só o Renato reabre
create function pts_hml._jd_saldo(s jsonb, p_agente text, p_tarefa text) returns jsonb language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare r jsonb := pts_hml._jd_recusa(p_agente, p_tarefa); lista boolean; begin
  lista := s->>'motivo' = 'escopo' and r is null;   -- fora da lista, mas o projeto é da delegação: a rodada atualiza a lista
  if r is not null and (coalesce((s->>'pode')::boolean, false) or s->>'motivo' = 'escopo') then s := s || jsonb_build_object('pode', false) || r; end if;
  if (lista or s->>'motivo' in ('teto_24h', 'janela')) and pts_hml._jd_ligado() and exists (select 1 from pts_hml.jd_delegacoes d where d.encerrada_em is null and d.ate > now() and d.corpo->'agentes' ? p_agente)
     and not exists (select 1 from pts_hml.janelas j where j.encerrada_em is null and j.fim > now() and j.agentes ? p_agente and not pts_hml._jd_da_joana(j.id)) then
    s := s || jsonb_build_object('pode', false, 'motivo', 'sem_janela', 'detalhe', 'a ordem espera; a Joana retoma sozinha: ' || (s->>'detalhe')); end if;
  return s; end $$;
-- a próxima ordem do agente, assinada, válida e nunca acionada: volta para a fila de reacionamento da Central. Quem confere a assinatura de novo e dispara é a função, como já faz hoje
create function pts_hml._jd_proxima(p_agente text) returns text language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare c text; o pts_hml.ordens; fora boolean; begin
  if to_regprocedure('public.pts_central_d4(text,jsonb)') is null or not exists (select 1 from pts_hml.ordens x where x.para = p_agente and x.estado = 'pendente' and x.ord is not null and x.tipo <> 'controle' and not x.reacionar and x.criada_em < now() - interval '2 minutes') then return null; end if;
  perform pg_advisory_xact_lock(hashtext('central-acionamento:' || p_agente));
  if exists (select 1 from pts_hml.ordens x where x.para = p_agente and x.estado = 'pendente' and x.reacionar) then return null; end if;   -- uma de cada vez por agente
  for c in select x->>'codigo' from jsonb_array_elements(public.pts_central_d4('candidatos_retomada', '{}')->'candidatos') x where x->>'para' = p_agente and (x->>'pode_retomar')::boolean order by (x->>'id')::bigint loop
    select * into o from pts_hml.ordens where ordem_id = c for update;
    continue when o.estado <> 'pendente' or o.criada_em >= now() - interval '2 minutes' or exists (select 1 from pts_hml.acionamentos_central a where a.ordem = o.id) or pts_hml._jd_recusa(p_agente, o.tarefa) is not null;
    if p_agente = 'desenvolvedor-3' and to_regprocedure('pts_hml._d3_despertar_recusa(bigint)') is not null then continue when pts_hml._d3_despertar_recusa(o.id) is not null; end if;
    if to_regclass('joana_memoria.intencoes') is not null then   -- pedido de que o titular desistiu não sai, e o que a nativa está emitindo agora é dela
      execute $q$select exists (select 1 from joana_memoria.intencoes i where i.ordem_id = $1 and (i.estado = 'cancelada' or i.reserva_ate > clock_timestamp()))$q$ into fora using c; continue when fora; end if;
    update pts_hml.ordens set reacionar = true where id = o.id; perform pts_hml._jd_evento('despachada', p_agente, null, null, 'rotina', 'próxima ordem ' || c || ' (tarefa ' || coalesce(o.tarefa, '?') || ')'); return c; end loop;
  return null; end $$;
-- a janela assinada pelo Renato prevalece: fecha só as delegadas dos mesmos agentes
create function pts_hml._jd_ceder(p_agentes jsonb) returns void language plpgsql security definer set search_path = pts_hml, pg_temp as $$ declare x record; begin
  for x in select j.id from pts_hml.janelas j join pts_hml.jd_janelas z on z.janela = j.id where j.encerrada_em is null and p_agentes ? z.agente order by j.id loop perform pts_hml._jd_fechar(x.id, 'substituída por janela assinada pelo Renato', 'renato'); end loop; end $$;
-- "Encerrar" no painel, com janelas delegadas: fecha todas e pausa os agentes, senão a rodada reabriria no minuto seguinte. null = nada delegado aberto, segue o caminho antigo
create function pts_hml._jd_encerrar_todas(p_motivo text) returns jsonb language plpgsql security definer set search_path = pts_hml, pg_temp as $$ declare x record; r jsonb; n jsonb := '[]'; begin
  if not exists (select 1 from pts_hml.janelas j join pts_hml.jd_janelas z on z.janela = j.id where j.encerrada_em is null) then return null; end if;
  for x in select id, agentes, ordem_id, pts_hml._jd_da_joana(id) dele from pts_hml.janelas where encerrada_em is null order by id loop
    r := case when x.dele then pts_hml._jd_fechar(x.id, p_motivo, 'painel') else pts_hml.janela_fechar(x.id, p_motivo) end; n := n || to_jsonb(x.ordem_id);
    perform pts_hml._jd_pausar(k, 'painel', p_motivo) from jsonb_object_keys(x.agentes) k; end loop;
  return r || jsonb_build_object('encerradas', n); end $$;

-- ---------- a porta: public.joana_janelas(op, p), só service_role
create function public.joana_janelas(op text, p jsonb default '{}') returns jsonb language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare o text := coalesce(p->>'origem', 'rotina'); a text := p->>'agente'; d pts_hml.jd_delegacoes; j pts_hml.janelas; r jsonb; m text; c jsonb; v_chave text; ok boolean; x record; ag jsonb := '[]'; v_ord jsonb := p->'ord'; lim jsonb; em timestamptz; ex timestamptz; ult timestamptz;
begin
  if op = 'situacao' then
    select * into d from pts_hml.jd_delegacoes where encerrada_em is null and ate > now();
    for x in select k.agente from (select agente from pts_hml.canais union select jsonb_object_keys(d.corpo->'agentes')) k where a is null or k.agente = a order by 1 loop
      select * into j from pts_hml.janelas where encerrada_em is null and fim > now() and agentes ? x.agente;
      ag := ag || (pts_hml.jd_prontidao(x.agente) || jsonb_build_object('assinado', d.corpo->'agentes'->x.agente, 'limites', case when d.corpo->'agentes' ? x.agente and exists (select 1 from pts_hml.canais where agente = x.agente) then pts_hml._jd_limites(x.agente, d.corpo->'agentes'->x.agente) end,
        'janela', case when j.id is not null then jsonb_build_object('codigo', j.ordem_id, 'inicio', j.inicio, 'fim', j.fim, 'quantidade', (j.agentes->>x.agente)::int, 'usados', pts_hml._central_saldo(x.agente)->'usados_janela', 'delegada', pts_hml._jd_da_joana(j.id)) end,
        'pausa', (select jsonb_build_object('em', g.pausado_em, 'por', g.pausado_por, 'motivo', g.pausa_motivo) from pts_hml.jd_agentes g where g.agente = x.agente and g.pausado_em is not null), 'trabalho', pts_hml._jd_precisa(x.agente)));
    end loop;
    return jsonb_build_object('status', 200, 'ligado', pts_hml._jd_ligado(), 'delegacao', case when d.id is not null then jsonb_build_object('codigo', d.ordem_id, 'permanente', not isfinite(d.ate), 'ate', case when isfinite(d.ate) then d.ate end, 'projetos', d.corpo->'projetos', 'registrada_em', d.registrada_em) end, 'agentes', ag,
      'eventos', (select coalesce(jsonb_agg(to_jsonb(e) order by e.id desc), '[]') from (select * from pts_hml.jd_eventos where a is null or agente = a order by id desc limit 20) e));
  elsif op = 'rodada' then return pts_hml.jd_rodada();
  end if;

  if op not in ('delegar', 'revogar', 'abrir', 'renovar', 'encerrar', 'pausar', 'retomar', 'limitar') then return jsonb_build_object('status', 400, 'erro', 'operação desconhecida'); end if;
  -- quem pede. rotina = a própria Joana; conversa = mensagem do titular, conferida no banco; painel = o Renato logado (a função confere o login)
  if o = 'conversa' then
    if coalesce(p->>'seq', '') !~ '^\d{1,18}$' or to_regclass('joana_memoria.config') is null then return jsonb_build_object('status', 403, 'codigo', 'nao_titular', 'erro', 'mensagem do titular não identificada'); end if;
    execute $q$select exists (select 1 from estudio_joana.pedidos d join estudio_joana.eventos e on e.protocolo = d.protocolo where d.protocolo = $1 and e.seq = $2 and e.autor = 'solicitante' and e.tipo in ('pedido', 'mensagem_solicitante', 'correcao_solicitada')
      and d.solicitante::text = (select valor #>> '{}' from joana_memoria.config where chave = 'renato_uid') and estudio_joana._membro(d.projeto, d.solicitante, 'conversar') is null)$q$ into ok using p->>'protocolo', (p->>'seq')::bigint;
    if not ok then return jsonb_build_object('status', 403, 'codigo', 'nao_titular', 'erro', 'só o titular comanda janelas pela conversa'); end if;
    v_chave := concat_ws(':', p->>'protocolo', p->>'seq', op, coalesce(a, '*'));
  elsif o = 'painel' then if p->>'humano' is distinct from 'renato.couto' then return jsonb_build_object('status', 403, 'erro', 'só o Renato'); end if;
  elsif o <> 'rotina' then return jsonb_build_object('status', 422, 'erro', 'origem desconhecida'); end if;
  if op = 'delegar' and o <> 'painel' or op in ('revogar', 'pausar', 'retomar') and o = 'rotina' then return jsonb_build_object('status', 403, 'codigo', 'so_renato', 'erro', op || ' é decisão do Renato'); end if;
  if op in ('abrir', 'renovar', 'encerrar', 'pausar', 'retomar', 'limitar') and coalesce(a, '') !~ '^(dev1-claude|desenvolvedor-[2-8])$' then return jsonb_build_object('status', 422, 'erro', 'agente'); end if;
  if (p->>'quantidade') !~ '^\d{1,2}$' or (p->>'horas') !~ '^\d{1,2}$' then return jsonb_build_object('status', 422, 'erro', 'quantidade e horas são números inteiros'); end if;
  perform pg_advisory_xact_lock(hashtext('central-janela'));   -- uma mudança de janela por vez, a mesma trava do abrir assinado
  if v_chave is not null then select resposta into r from pts_hml.jd_pedidos q where q.chave = v_chave; if found then return r || '{"repetida":true}'; end if; end if;

  if op = 'delegar' then
    m := pts_hml._jd_assinada(v_ord, p->'assinatura'); if m is not null then return jsonb_build_object('status', 403, 'codigo', 'assinatura', 'erro', m); end if;
    select * into d from pts_hml.jd_delegacoes where ordem_id = v_ord->>'ordem_id';
    if d.id is not null then return jsonb_build_object('status', case when d.encerrada_em is null then 200 else 409 end, 'codigo', case when d.encerrada_em is null then 'ja_registrada' else 'encerrada' end, 'delegacao', d.ordem_id, 'erro', case when d.encerrada_em is not null then 'esta delegação já foi encerrada: assine uma nova' end); end if;
    begin em := (v_ord->>'emitida_em')::timestamptz; ex := (v_ord->>'expira_em')::timestamptz; exception when others then return jsonb_build_object('status', 422, 'erro', 'datas da assinatura'); end;
    if em is null or ex is null or em > now() + interval '2 minutes' or ex <= now() or ex > em + interval '24 hours' then return jsonb_build_object('status', 409, 'codigo', 'assinatura_vencida', 'erro', 'a assinatura tem de ser registrada dentro da validade dela (até 24 h)'); end if;
    c := pts_hml._jd_ler(v_ord->>'texto'); if c ? 'erro' then return jsonb_build_object('status', 422, 'codigo', 'texto', 'erro', c->>'erro'); end if;
    begin ult := pts_hml._jd_ate(c->>'ate'); exception when others then return jsonb_build_object('status', 422, 'codigo', 'texto', 'erro', 'data final inválida'); end;
    if ult <= now() + interval '1 hour' then return jsonb_build_object('status', 422, 'codigo', 'prazo', 'erro', 'a delegação com data final vale pelo menos 1 hora'); end if;
    -- assinatura feita antes de uma revogação ou de outra delegação não ressuscita depois
    if exists (select 1 from pts_hml.jd_delegacoes z where (z.ord->>'emitida_em')::timestamptz >= em or z.encerrada_em >= em) then return jsonb_build_object('status', 409, 'codigo', 'assinatura_antiga', 'erro', 'esta assinatura é anterior à última delegação ou revogação: assine uma nova'); end if;
    update pts_hml.jd_delegacoes set encerrada_em = clock_timestamp(), encerrada_por = 'substituida', motivo = 'substituída por ' || (v_ord->>'ordem_id') where encerrada_em is null;
    insert into pts_hml.jd_delegacoes (ordem_id, ord, assinatura, corpo, ate) values (v_ord->>'ordem_id', v_ord, p->'assinatura', c, ult) returning * into d;
    perform pts_hml._jd_evento('delegada', null, d.ordem_id, null, 'painel', 'delegação ' || case when isfinite(ult) then 'até ' || to_char(ult at time zone 'America/Bahia', 'DD/MM/YYYY HH24:MI') || ' (Bahia)' else 'permanente, até ser revogada' end || ': ' || (select string_agg(k, ', ' order by k) from jsonb_object_keys(c->'agentes') k));
    for x in select k.id, z.agente from pts_hml.janelas k join pts_hml.jd_janelas z on z.janela = k.id where k.encerrada_em is null order by k.id loop   -- janelas da delegação anterior passam para a nova, ou fecham
      r := pts_hml._jd_abrir(x.agente, true, 'painel', 'nova delegação'); if (r->>'status')::int <> 201 then perform pts_hml._jd_fechar(x.id, 'não cabe na nova delegação: ' || coalesce(r->>'codigo', '?'), 'painel'); end if; end loop;
    return jsonb_build_object('status', 201, 'codigo', 'delegada', 'delegacao', d.ordem_id, 'permanente', not isfinite(d.ate), 'ate', case when isfinite(d.ate) then d.ate end, 'agentes', (select jsonb_agg(pts_hml.jd_prontidao(k) order by k) from jsonb_object_keys(c->'agentes') k));
  elsif op = 'revogar' then
    for x in select agente from pts_hml.canais order by agente loop perform pg_advisory_xact_lock(hashtext('central-acionamento:' || x.agente)); end loop;   -- espera o acionamento em gravação e barra o seguinte
    update pts_hml.jd_delegacoes set encerrada_em = clock_timestamp(), encerrada_por = o, motivo = left(coalesce(p->>'motivo', 'revogada pelo Renato'), 200) where encerrada_em is null returning * into d;
    for x in select k.id from pts_hml.janelas k join pts_hml.jd_janelas z on z.janela = k.id where k.encerrada_em is null order by k.id loop perform pts_hml._jd_fechar(x.id, 'delegação revogada', o); end loop;
    if d.id is not null then perform pts_hml._jd_evento('revogada', null, d.ordem_id, null, o, d.motivo); end if;
    r := case when d.id is null then jsonb_build_object('status', 404, 'codigo', 'sem_delegacao', 'erro', 'não há delegação em vigor') else jsonb_build_object('status', 200, 'codigo', 'revogada', 'delegacao', d.ordem_id) end;
  elsif op in ('abrir', 'renovar') then
    r := pts_hml._jd_abrir(a, op = 'renovar', o, left(coalesce(p->>'motivo', case o when 'conversa' then 'pedido do titular' else 'pedido da Joana' end), 200), (p->>'quantidade')::int, (p->>'horas')::int);
  elsif op = 'encerrar' then
    perform pg_advisory_xact_lock(hashtext('central-acionamento:' || a)); select * into j from pts_hml.janelas where encerrada_em is null and agentes ? a;
    if j.id is null then r := jsonb_build_object('status', 404, 'codigo', 'sem_janela', 'erro', 'não há janela aberta de ' || a);
    elsif not pts_hml._jd_da_joana(j.id) then r := jsonb_build_object('status', 403, 'codigo', 'janela_do_renato', 'erro', 'a janela ' || j.ordem_id || ' foi assinada pelo Renato: encerre pelo painel da Central');
    else r := pts_hml._jd_fechar(j.id, coalesce(p->>'motivo', case o when 'rotina' then 'encerrada pela Joana' else 'encerrada pelo Renato' end), o) || jsonb_build_object('codigo', 'encerrada', 'agente', a); end if;
    if o <> 'rotina' and (r->>'status')::int in (200, 404) then perform pts_hml._jd_pausar(a, o, 'encerrada pelo Renato'); r := r || '{"pausado":true}'; end if;   -- encerrada por ele, só reabre quando ele mandar
  elsif op = 'pausar' then
    perform pg_advisory_xact_lock(hashtext('central-acionamento:' || a)); perform pts_hml._jd_pausar(a, o, coalesce(p->>'motivo', 'pedido do Renato'));
    select * into j from pts_hml.janelas where encerrada_em is null and agentes ? a; if pts_hml._jd_da_joana(j.id) then perform pts_hml._jd_fechar(j.id, 'pausada pelo Renato', o); end if;
    r := jsonb_build_object('status', 200, 'codigo', 'pausado', 'agente', a);
  elsif op = 'retomar' then
    update pts_hml.jd_agentes set pausado_em = null, pausado_por = null, pausa_motivo = null, retomado_em = clock_timestamp(), recusa = null where agente = a and pausado_em is not null;
    if found then perform pts_hml._jd_evento('retomada', a, null, null, o, 'pausa retirada'); end if; r := jsonb_build_object('status', 200, 'codigo', 'retomado', 'agente', a);
  else   -- limitar: só para dentro do assinado; null volta ao assinado
    select * into d from pts_hml.jd_delegacoes where encerrada_em is null and ate > now(); lim := d.corpo->'agentes'->a;
    if lim is null then return jsonb_build_object('status', 403, 'codigo', 'fora_da_delegacao', 'erro', a || ' não está em delegação em vigor'); end if;
    for x in select k, (p->>k) v from unnest(array['janela', 'dia', 'horas']) k loop
      if x.v is not null and (x.v !~ '^[1-9]\d?$' or x.v::int > (lim->>x.k)::int) then return jsonb_build_object('status', 422, 'codigo', 'acima_do_assinado', 'erro', x.k || ' de ' || a || ' vai de 1 a ' || (lim->>x.k) || ' (assinado)'); end if; end loop;
    insert into pts_hml.jd_agentes (agente, limite_janela, limite_dia, horas) values (a, (p->>'janela')::int, (p->>'dia')::int, (p->>'horas')::int) on conflict (agente) do update set limite_janela = excluded.limite_janela, limite_dia = excluded.limite_dia, horas = excluded.horas;
    perform pts_hml._jd_evento('limites', a, d.ordem_id, null, o, 'janela=' || coalesce(p->>'janela', 'assinado') || ' dia=' || coalesce(p->>'dia', 'assinado') || ' horas=' || coalesce(p->>'horas', 'assinado')); r := jsonb_build_object('status', 200, 'codigo', 'limitado', 'agente', a, 'limites', pts_hml._jd_limites(a, lim));
  end if;
  if v_chave is not null and (r->>'status')::int < 400 then insert into pts_hml.jd_pedidos (chave, resposta) values (v_chave, r); end if;
  return r;
end $$;

-- ---------- encaixes nas funções existentes. Texto diferente do esperado = nada é aplicado. O original fica guardado para a volta exata
create table pts_hml.jd_original (funcao text primary key, definicao text not null, md5_depois text);
do $$ declare x record; d text; begin
  for x in select * from (values
    ('public.pts_central_janela(text,jsonb)', $a$if exists (select 1 from pts_hml.janelas where encerrada_em is null) then return jsonb_build_object('status',409,'erro','já há uma janela aberta; encerre antes'); end if;$a$,
      $b$if exists (select 1 from pts_hml.janelas where encerrada_em is null and not pts_hml._jd_da_joana(id)) then return jsonb_build_object('status',409,'erro','já há uma janela aberta; encerre antes'); end if;$b$),
    ('public.pts_central_janela(text,jsonb)', $a$    insert into pts_hml.janelas (ordem_id, ord, assinatura, humano, agentes, anterior, fim, versao, escopo, teto24)$a$,
      $b$    perform pts_hml._jd_ceder(p->'agentes');   -- D4: a janela assinada prevalece sobre as delegadas dos mesmos agentes
    insert into pts_hml.janelas (ordem_id, ord, assinatura, humano, agentes, anterior, fim, versao, escopo, teto24)$b$),
    ('public.pts_central_janela(text,jsonb)', $a$  elsif op = 'encerrar' then$a$, $b$  elsif op = 'encerrar' then
    perform pg_advisory_xact_lock(hashtext('central-janela')); s := pts_hml._jd_encerrar_todas(coalesce(p->>'motivo','encerrada pelo Renato')); if s is not null then return s; end if;   -- D4$b$),
    ('public.pts_central_janela(text,jsonb)', $a$  elsif op = 'ciclo' then$a$, $b$  elsif op = 'ciclo' then
    perform pg_advisory_xact_lock(hashtext('central-janela'));   -- D4: mesma ordem de travas da rodada das delegadas$b$),
    ('public.pts_central_janela(text,jsonb)', $a$    if coalesce((s->>'pode')::boolean, false) then return jsonb_build_object('pode', true, 'saldo', s); end if;$a$,
      $b$    s := pts_hml._jd_saldo(s, o.para, o.tarefa);   -- D4: limites da delegação, só em janela delegada
    if coalesce((s->>'pode')::boolean, false) then return jsonb_build_object('pode', true, 'saldo', s); end if;$b$),
    ('public.pts_central_janela(text,jsonb)', $a$'inicio',inicio,'fim',fim) from pts_hml.janelas where encerrada_em is null),$a$, $b$'inicio',inicio,'fim',fim) from pts_hml._jd_vista(false)),$b$),
    ('public.joana_operacional(jsonb)', $a$select * into j from janelas where encerrada_em is null and fim > now() order by id desc limit 1;$a$, $b$select * into j from pts_hml._jd_vista(true);$b$)) v(f, a, b) loop
    continue when to_regprocedure(x.f) is null;
    d := pg_get_functiondef(x.f::regprocedure); insert into pts_hml.jd_original (funcao, definicao) values (x.f, d) on conflict do nothing;
    if (length(d) - length(replace(d, x.a, ''))) / length(x.a) <> 1 then raise exception 'PARAR: % não tem o trecho esperado exatamente uma vez: %', x.f, left(btrim(x.a), 60); end if;
    execute replace(d, x.a, x.b);
  end loop;
  update pts_hml.jd_original set md5_depois = md5(pg_get_functiondef(funcao::regprocedure));
end $$;
alter table pts_hml.jd_original enable row level security;
do $$ declare s record; begin
  for s in select p.oid::regprocedure f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'pts_hml' and p.proname ~ '^_?jd_' loop execute 'revoke all on function ' || s.f || ' from public, anon, authenticated, service_role'; end loop; end $$;
revoke all on pts_hml.jd_original from public, anon, authenticated, service_role;
revoke all on function public.joana_janelas(text, jsonb) from public, anon, authenticated; grant execute on function public.joana_janelas(text, jsonb) to service_role;
select cron.schedule('pts-hml-janelas-delegadas', '* * * * *', $c$select pts_hml.jd_rodada()$c$);
commit;
