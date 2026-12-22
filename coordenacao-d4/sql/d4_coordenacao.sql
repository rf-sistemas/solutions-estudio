-- D4 · coordenação pela Joana (22/12/2026) — PROPOSTA, NÃO APLICADA. Liga a conversa do Estúdio à fila que já existe.
-- Depende de: canal joana-estudio-d4 (v5.5 + C-3c), autonomia-d4/sql (fila, central segura, projeto→repositório, ordem única),
--   acionamento-d4/sql/d4_acionamento.sql e sql/d4_canal_varias_tarefas.sql.
-- ADITIVO: tabelas, funções e gatilhos novos com prefixo d4_co_. Não redefine função existente, não cria agente, credencial, canal,
-- política nem janela. Não emite nem aciona sozinho: chama as portas oficiais (pts_hml_joana, estudio_joana, pts_d4_acionamento, pts_central_d4).
--
-- O que faltava e está aqui
--   propor      a análise da Joana vira uma PROPOSTA ligada à mensagem: itens, destino, instrução, teto de ordens, custo e validade;
--   autorizar   o Renato assina com a passkey exatamente aquele texto (COORDENA/1). Sem assinatura nada vira tarefa nem ordem;
--   ligar       proposta autorizada → tarefa no PTS + vínculo com a conversa + demanda na fila do acionamento, tudo ou nada;
--   emitir      cada ordem tem de ser a esperada (destino, tipo, tarefa e TEXTO calculados aqui) e caber no que foi assinado;
--   comunicar   a Joana avisa na conversa cada marco (entrega, correção, aprovação, impedimento), sem IA e sem custo.
-- Trava dura: os gatilhos d4_co_guarda_* valem para qualquer rota (inclusive o despachante antigo): ordem de proposta sem autorização
-- vigente, suspensa, acima do teto ou com texto diferente não entra; ordem de proposta suspensa não é acionada.
-- O banco não confere ECDSA: quem confere a assinatura é a rota (ao receber) e o coordenador (de novo, antes de cada uso).
-- Falha fechada: config.d4_coordenacao ausente = desligado. Volta: sql/d4_coordenacao_volta.sql
begin;

create table if not exists pts_hml.d4_co_propostas (
  codigo text primary key check (codigo ~ '^PRP-[0-9]{8}-[0-9A-F]{8}$'),
  protocolo text not null, seq_origem bigint not null, projeto text not null, demanda bigint not null,
  itens jsonb not null, resumo text not null, teto_ordens int not null check (teto_ordens between 1 and 30),
  custo_max_brl numeric not null check (custo_max_brl >= 0), validade_h int not null check (validade_h between 1 and 24),
  hash_conteudo text, texto text not null, texto_sha256 text not null, proposta_por text not null,
  estado text not null default 'proposta' check (estado in ('proposta','substituida','recusada','autorizada','suspensa')),
  motivo text, criada_em timestamptz not null default now(), vence_em timestamptz not null, autorizada_em timestamptz, autorizada_ate timestamptz, ligada_em timestamptz);
create index if not exists d4_co_propostas_protocolo on pts_hml.d4_co_propostas (protocolo, criada_em);

create table if not exists pts_hml.d4_co_assinaturas (   -- cada corpo assinado vale uma vez
  corpo text primary key, proposta text not null references pts_hml.d4_co_propostas(codigo), assinatura jsonb not null, pessoa uuid not null, em timestamptz not null default clock_timestamp());
create table if not exists pts_hml.d4_co_itens (
  demanda text primary key, proposta text not null references pts_hml.d4_co_propostas(codigo), n int not null, tarefa text not null unique);
create table if not exists pts_hml.d4_co_ordens (
  codigo text primary key, proposta text not null references pts_hml.d4_co_propostas(codigo), demanda text not null, para text not null, custo_brl numeric not null, em timestamptz not null default clock_timestamp());
create table if not exists pts_hml.d4_co_avisos (
  marco text primary key, proposta text not null references pts_hml.d4_co_propostas(codigo), idem text not null, em timestamptz not null default clock_timestamp());
create table if not exists pts_hml.d4_co_motivos (demanda text primary key, motivo text not null, em timestamptz not null default now());

-- o conteúdo proposto nunca muda; assinaturas, itens, ordens e avisos são só de inserção
create or replace function pts_hml.d4_co_protegida() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'coordenação: % não se apaga', tg_table_name using errcode = 'P0001'; end if;
  if tg_table_name <> 'd4_co_propostas' then raise exception 'coordenação: % é só de inserção', tg_table_name using errcode = 'P0001'; end if;
  if (to_jsonb(new) - array['estado','motivo','autorizada_em','autorizada_ate','ligada_em']) is distinct from (to_jsonb(old) - array['estado','motivo','autorizada_em','autorizada_ate','ligada_em'])
     or old.estado in ('substituida','recusada') then raise exception 'coordenação: o conteúdo da proposta % não muda', old.codigo using errcode = 'P0001'; end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['d4_co_propostas','d4_co_assinaturas','d4_co_itens','d4_co_ordens','d4_co_avisos'] loop
    execute format('drop trigger if exists d4_co_protegida on pts_hml.%I', t);
    execute format('create trigger d4_co_protegida before update or delete on pts_hml.%I for each row execute function pts_hml.d4_co_protegida()', t);
  end loop;
  foreach t in array array['d4_co_propostas','d4_co_assinaturas','d4_co_itens','d4_co_ordens','d4_co_avisos','d4_co_motivos'] loop
    execute format('alter table pts_hml.%I enable row level security', t);
    execute format('revoke all on pts_hml.%I from public, anon, authenticated', t);
  end loop; end $$;

create or replace function pts_hml.d4_co_ligado() returns boolean language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select coalesce(pts_hml.cfg('d4_coordenacao')->'ligado' = 'true'::jsonb, false) $$;
create or replace function pts_hml.d4_co_custo(p_agente text) returns numeric language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select (pts_hml._central_politica(p_agente)->>'custo_brl_acionamento')::numeric $$;
create or replace function pts_hml.d4_co_apelido(p text) returns text language sql immutable as $$
  select case when p = 'dev1-claude' then 'D1' when p ~ '^desenvolvedor-[2-8]$' then 'D' || right(p, 1) else coalesce(p, '?') end $$;

-- o texto que o Renato lê e assina. Título e resumo têm uma linha só; cada linha da instrução leva "  | ", então nenhum
-- texto de instrução se passa por outro item ou por um limite.
create or replace function pts_hml.d4_co_texto(p pts_hml.d4_co_propostas) returns text language sql immutable set search_path = pts_hml, pg_temp as $$
  select 'COORDENACAO/1 ' || p.codigo || E'\nConversa ' || p.protocolo || ', mensagem ' || p.seq_origem || ', projeto ' || p.projeto
    || case when p.hash_conteudo is not null then E'\nConteúdo visual aprovado ' || p.hash_conteudo else '' end
    || E'\nResumo: ' || p.resumo
    || E'\nLimites: até ' || p.teto_ordens || ' ordens (execução, auditoria e correção), custo máximo R$ ' || to_char(p.custo_max_brl, 'FM999990.00') || ', válida por ' || p.validade_h || ' h depois da assinatura'
    || (select string_agg(E'\nItem ' || (i->>'n') || ': ' || (i->>'para') || ', ' || (i->>'tipo') || ', prioridade ' || (i->>'prioridade') || E'\n  Título: ' || (i->>'titulo')
          || E'\n  | ' || replace(i->>'instrucao', E'\n', E'\n  | '), '' order by (i->>'n')::int) from jsonb_array_elements(p.itens) i) $$;

create or replace function pts_hml.d4_co_corpo(p pts_hml.d4_co_propostas, p_em text) returns text language sql immutable as $$
  select 'COORDENA/1 autorizar ' || p.codigo || ' ' || p.protocolo || ' ' || p.projeto || ' sha256:' || p.texto_sha256
    || ' ordens=' || p.teto_ordens || ' custo_brl=' || to_char(p.custo_max_brl, 'FM999990.00') || ' horas=' || p.validade_h || ' em=' || p_em $$;

-- a ordem que esta demanda pode gerar agora, calculada só do banco: destino, tipo, tarefa e texto. 'erro' = ainda não pode.
create or replace function pts_hml.d4_co_esperada(p_demanda text) returns jsonb language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare m text[]; it pts_hml.d4_co_itens; pr pts_hml.d4_co_propostas; i jsonb; n int; ant text; det text; lin text[]; pe text[]; cod text;
begin
  m := regexp_match(p_demanda, '^(PRP-[0-9]{8}-[0-9A-F]{8}-[1-5])(?:-(AUD|COR)([1-9]))?$');
  select * into it from pts_hml.d4_co_itens where demanda = m[1];
  if it.demanda is null then return jsonb_build_object('erro', 'demanda fora de proposta ligada'); end if;
  select * into pr from pts_hml.d4_co_propostas where codigo = it.proposta;
  select x into i from jsonb_array_elements(pr.itens) x where (x->>'n')::int = it.n;
  if m[2] is null then
    return jsonb_build_object('proposta', pr.codigo, 'para', i->>'para', 'tipo', i->>'tipo', 'tarefa', it.tarefa,
      'finalidade', case i->>'tipo' when 'revisar' then 'revisao' else 'execucao' end,
      'texto', '[finalidade: ' || case i->>'tipo' when 'revisar' then 'revisao' else 'execucao' end || '] ' || (i->>'titulo') || E'\n' || (i->>'instrucao')
        || E'\n\nProposta ' || pr.codigo || ' (item ' || it.n || '), autorizada pelo Renato por passkey, texto sha256 ' || pr.texto_sha256 || '.');
  end if;
  n := m[3]::int;
  if m[2] = 'AUD' then   -- audita a entrega n: a da execução (n = 1) ou a da correção n-1
    ant := case when n = 1 then it.demanda else it.demanda || '-COR' || (n - 1) end;
    select o.ordem_id, (select a.detalhe from pts_hml.ordem_atividade a where a.ordem = o.id and a.fase = 'conclusao' order by a.id desc limit 1) into cod, det
      from pts_hml.d4_co_ordens c join pts_hml.ordens o on o.ordem_id = c.codigo where c.demanda = ant and o.estado = 'concluida' order by o.id desc limit 1;
    lin := (select t.x from regexp_matches(coalesce(det, ''), '(?n)^[ \t]*ENTREGA:[ \t]*repo=([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)[ \t]+ramo=([^ \t]+)[ \t]+commit=([0-9a-f]{40})[ \t\r]*$', 'g') with ordinality t(x, k) order by t.k desc limit 1);
    if lin is null then return jsonb_build_object('erro', 'sem entrega concluída para auditar'); end if;
    return jsonb_build_object('proposta', pr.codigo, 'para', 'desenvolvedor-3', 'tipo', 'auditar', 'tarefa', it.tarefa, 'finalidade', 'auditoria-' || n,
      'texto', '[finalidade: auditoria-' || n || '] Auditoria ' || n || ' de ' || (i->>'titulo') || E'\nAUDITAR ENTREGA: repo=' || lin[1] || ' ramo=' || lin[2] || ' commit=' || lin[3] || ' execucao=' || cod
        || E'\nO que foi pedido:\n' || (i->>'instrucao')
        || E'\n\nConclua com a linha: PARECER: APROVADO|CORRIGIR ordem=<esta ordem> commit=' || lin[3] || ' parecer=<dono/nome>@<commit>/<caminho> sha256=<do parecer>');
  end if;
  select o.ordem_id, (select a.detalhe from pts_hml.ordem_atividade a where a.ordem = o.id and a.fase = 'conclusao' order by a.id desc limit 1) into cod, det
    from pts_hml.d4_co_ordens c join pts_hml.ordens o on o.ordem_id = c.codigo where c.demanda = it.demanda || '-AUD' || n and o.estado = 'concluida' order by o.id desc limit 1;
  pe := regexp_match(coalesce(det, ''), '^\s*PARECER:\s*CORRIGIR\s+ordem=(\S+)\s+commit=([0-9a-f]{40})\s+parecer=(\S+)\s+sha256=([0-9a-f]{64})');
  if pe is null or pe[1] is distinct from cod then return jsonb_build_object('erro', 'sem parecer CORRIGIR do D3 para esta rodada'); end if;
  return jsonb_build_object('proposta', pr.codigo, 'para', i->>'para', 'tipo', 'executar', 'tarefa', it.tarefa, 'finalidade', 'correcao-' || n,
    'texto', '[finalidade: correcao-' || n || '] Correção ' || n || ' de ' || (i->>'titulo') || E'\nCorrija o que o D3 apontou no parecer ' || pe[3] || ' (sha256 ' || pe[4] || '), ordem ' || cod || ', sobre o commit ' || pe[2]
      || E'\nPedido original:\n' || (i->>'instrucao') || E'\n\nProposta ' || pr.codigo || ' (item ' || it.n || '), autorizada pelo Renato por passkey.');
end $$;

-- por que esta proposta NÃO pode gerar mais uma ordem para este agente (null = pode)
create or replace function pts_hml.d4_co_bloqueio(p_proposta text, p_para text) returns text language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare pr pts_hml.d4_co_propostas; n int; gasto numeric; c numeric;
begin
  if not pts_hml.d4_co_ligado() then return 'coordenação desligada'; end if;
  select * into pr from pts_hml.d4_co_propostas where codigo = p_proposta;
  if pr.codigo is null then return 'proposta inexistente'; end if;
  if pr.estado <> 'autorizada' then return 'proposta ' || pr.estado || ': sem autorização vigente do Renato'; end if;
  if not exists (select 1 from pts_hml.d4_co_assinaturas where proposta = pr.codigo) then return 'proposta sem assinatura registrada'; end if;
  if pr.autorizada_ate <= now() then return 'a autorização venceu: o Renato precisa assinar de novo'; end if;
  select count(*), coalesce(sum(custo_brl), 0) into n, gasto from pts_hml.d4_co_ordens where proposta = pr.codigo;
  if n >= pr.teto_ordens then return 'teto de ' || pr.teto_ordens || ' ordens da autorização atingido'; end if;
  c := pts_hml.d4_co_custo(p_para);
  if c is null then return 'agente sem política de custo na Central'; end if;
  if gasto + c > pr.custo_max_brl then return 'custo máximo autorizado (R$ ' || to_char(pr.custo_max_brl, 'FM999990.00') || ') seria ultrapassado'; end if;
  return null;
end $$;

-- 1ª trava: vale para toda rota que ligue uma ordem a uma demanda de proposta (inclusive pts_d4_acionamento direto)
create or replace function pts_hml.d4_co_guarda_emissao() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare e jsonb; o pts_hml.ordens; m text; pr pts_hml.d4_co_propostas;
begin
  if new.id !~ '^PRP-' then return new; end if;
  if new.codigo is null or (tg_op = 'UPDATE' and new.codigo is not distinct from old.codigo) then return new; end if;
  e := pts_hml.d4_co_esperada(new.id);
  if e ? 'erro' then raise exception 'coordenação: %', e->>'erro' using errcode = 'D4C01'; end if;
  select * into pr from pts_hml.d4_co_propostas where codigo = e->>'proposta' for update;   -- duas emissões da mesma proposta: uma por vez
  m := pts_hml.d4_co_bloqueio(pr.codigo, e->>'para');
  if m is not null then raise exception 'coordenação: %', m using errcode = 'D4C01'; end if;
  select * into o from pts_hml.ordens where ordem_id = new.codigo;
  if o.para is distinct from e->>'para' or o.tipo is distinct from e->>'tipo' or o.tarefa is distinct from e->>'tarefa' or o.texto is distinct from e->>'texto' then
    raise exception 'coordenação: a ordem não é a que o Renato autorizou (destino, tipo, tarefa ou texto)' using errcode = 'D4C01'; end if;
  if o.expira_em > pr.autorizada_ate then raise exception 'coordenação: a ordem passaria da validade autorizada' using errcode = 'D4C01'; end if;
  insert into pts_hml.d4_co_ordens (codigo, proposta, demanda, para, custo_brl) values (new.codigo, pr.codigo, new.id, o.para, pts_hml.d4_co_custo(o.para));
  return new;
end $$;
drop trigger if exists d4_co_guarda_emissao on pts_hml.d4_ac_demandas;
create trigger d4_co_guarda_emissao before insert or update of codigo on pts_hml.d4_ac_demandas for each row execute function pts_hml.d4_co_guarda_emissao();

-- 2ª trava: proposta suspensa (ou coordenação desligada) não aciona ninguém, por rota nenhuma
create or replace function pts_hml.d4_co_guarda_acionamento() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare pr pts_hml.d4_co_propostas;
begin
  select p.* into pr from pts_hml.ordens o join pts_hml.d4_co_ordens c on c.codigo = o.ordem_id join pts_hml.d4_co_propostas p on p.codigo = c.proposta where o.id = new.ordem;
  if pr.codigo is null then return new; end if;
  perform 1 from pts_hml.d4_co_propostas where codigo = pr.codigo and estado = 'autorizada' for share;
  if not found or not pts_hml.d4_co_ligado() then
    raise exception 'coordenação: acionamento recusado (proposta % %)', pr.codigo, case when pts_hml.d4_co_ligado() then 'sem autorização vigente' else 'com a coordenação desligada' end using errcode = 'D4C01'; end if;
  return new;
end $$;
drop trigger if exists d4_co_guarda_acionamento on pts_hml.acionamentos_central;
create trigger d4_co_guarda_acionamento before insert on pts_hml.acionamentos_central for each row execute function pts_hml.d4_co_guarda_acionamento();

-- por que D1–D3 não podem ser acionados agora (null = podem). D4–D8 continuam com pts_hml.d4_ac_bloqueio. Só leitura: nada vira impedimento.
create or replace function pts_hml.d4_co_espera_central(p_agente text, p_tarefa text) returns text language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare s jsonb; j pts_hml.janelas; c pts_hml.canais;
begin
  if coalesce((pts_hml._central_politica(p_agente)->>'bloqueado')::boolean, true) then return 'politica: agente bloqueado ou sem política na Central (decisão do Renato)'; end if;
  select * into j from pts_hml.janelas where encerrada_em is null and fim > now() and agentes ? p_agente;
  if j.id is null then return 'janela_central: sem JANELA/2 aberta que liste o agente'; end if;
  if p_tarefa is not null and j.escopo is not null and not (j.escopo ? p_tarefa) then return 'escopo: tarefa fora do escopo assinado da janela'; end if;
  select * into c from pts_hml.canais where agente = p_agente;
  if c.agente is null or not c.ativo or c.tipo = 'consulta' then return 'canal: canal do agente desligado'; end if;
  s := pts_hml._central_saldo(p_agente);
  if not coalesce((s->>'pode')::boolean, false) then return 'saldo: ' || coalesce(s->>'detalhe', 'sem saldo'); end if;
  return null;
end $$;

create or replace function public.pts_d4_coordenacao(op text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare pr pts_hml.d4_co_propostas; pd estudio_joana.pedidos; ev record; o pts_hml.ordens; x jsonb; r jsonb; e jsonb; i jsonb; its jsonb := '[]'::jsonb; q jsonb := p->'ord';
  m text; n int := 0; s bigint; sha text; em timestamptz; lj text := pts_hml.cfg('d4_coordenacao')->>'login_joana'; linhas text[]; marcos text[]; f record; custo numeric; t text;
begin
  if op = 'ligado' then return jsonb_build_object('ligado', pts_hml.d4_co_ligado()); end if;

  -- ---------- a Joana propõe ----------
  if op = 'propor' then
    if not pts_hml.d4_co_ligado() then return jsonb_build_object('status',423,'erro','coordenação desligada'); end if;
    if exists (select 1 from jsonb_object_keys(p) k where k not in ('protocolo','seq','idem','login_mcp','resumo','itens','teto_ordens','validade_h','hash_conteudo')) then return jsonb_build_object('status',422,'erro','campos não aceitos na proposta'); end if;
    if coalesce(p->>'seq','') !~ '^[0-9]{1,18}$' then return jsonb_build_object('status',422,'erro','seq da mensagem obrigatório'); end if;
    -- quem propõe é a própria Joana: o login dela no MCP ou a Joana integral com a trava desta mensagem (as mesmas portas do canal)
    if estudio_joana._login_joana(p->>'login_mcp') then t := 'joana-mcp';
    else
      s := estudio_joana._joana_integral_atende(p->>'protocolo', p->>'idem');
      if s is null or s <> (p->>'seq')::bigint then return jsonb_build_object('status',403,'erro','só a própria Joana propõe ordens'); end if;
      t := 'joana-integral';
    end if;
    select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
    if pd.protocolo is null then return jsonb_build_object('status',404,'erro','protocolo inexistente'); end if;
    if not exists (select 1 from estudio_joana.eventos where protocolo = pd.protocolo and seq = (p->>'seq')::bigint and autor = 'solicitante' and tipo in ('pedido','mensagem_solicitante','correcao_solicitada')) then
      return jsonb_build_object('status',404,'erro','a proposta tem de responder a uma mensagem do solicitante desta conversa'); end if;
    if cardinality(pts_hml.d4_repos_do_projeto(pd.projeto)) = 0 then return jsonb_build_object('status',403,'erro','o projeto ' || pd.projeto || ' não tem repositório de entrega autorizado'); end if;
    if pd.demanda_visual is not null then
      if coalesce(p->>'hash_conteudo','') !~ '^sha256:[0-9a-f]{64}$' then return jsonb_build_object('status',422,'erro','demanda visual: informe hash_conteudo (o conteúdo aprovado)'); end if;
      x := estudio_joana.guarda_maestro_visual(pd.projeto, pd.revisao_visual, pd.demanda_visual, p->>'hash_conteudo');
      if not (x->>'ok')::boolean then return jsonb_build_object('status', (x->>'status')::int, 'erro', 'Maestro recusou: ' || (x->>'erro')); end if;
    elsif p ? 'hash_conteudo' then return jsonb_build_object('status',422,'erro','hash_conteudo só em demanda visual'); end if;
    if coalesce(jsonb_typeof(p->'itens'),'') <> 'array' or jsonb_array_length(p->'itens') not between 1 and 5 then return jsonb_build_object('status',422,'erro','de 1 a 5 itens'); end if;
    pr.resumo := regexp_replace(btrim(coalesce(p->>'resumo','')), '\s+', ' ', 'g');
    if length(pr.resumo) not between 5 and 500 then return jsonb_build_object('status',422,'erro','resumo de 5 a 500 caracteres'); end if;
    for i in select value from jsonb_array_elements(p->'itens') loop
      n := n + 1;
      if jsonb_typeof(i) <> 'object' then return jsonb_build_object('status',422,'erro','item ' || n || ' fora do formato'); end if;
      if exists (select 1 from jsonb_object_keys(i) k where k not in ('para','titulo','instrucao','tipo','prioridade')) then return jsonb_build_object('status',422,'erro','item ' || n || ': campos não aceitos'); end if;
      if i->>'para' = 'desenvolvedor-3' then return jsonb_build_object('status',422,'erro','item ' || n || ': o D3 audita toda entrega; não recebe execução'); end if;
      if coalesce(i->>'para','') !~ '^(dev1-claude|desenvolvedor-[245678])$' then return jsonb_build_object('status',422,'erro','item ' || n || ': destino desconhecido'); end if;
      if coalesce(i->>'tipo','executar') not in ('executar','revisar') then return jsonb_build_object('status',422,'erro','item ' || n || ': tipo executar ou revisar'); end if;
      if coalesce(i->>'prioridade','3') !~ '^[1-5]$' then return jsonb_build_object('status',422,'erro','item ' || n || ': prioridade de 1 a 5'); end if;
      m := regexp_replace(btrim(coalesce(i->>'titulo','')), '\s+', ' ', 'g');
      if length(m) not between 5 and 160 then return jsonb_build_object('status',422,'erro','item ' || n || ': título de 5 a 160 caracteres'); end if;
      i := i || jsonb_build_object('n', n, 'titulo', m, 'instrucao', btrim(regexp_replace(coalesce(i->>'instrucao',''), '\r\n?', E'\n', 'g'), E' \n\t'), 'tipo', coalesce(i->>'tipo','executar'), 'prioridade', coalesce(i->>'prioridade','3')::int);
      if length(i->>'instrucao') not between 20 and 2500 then return jsonb_build_object('status',422,'erro','item ' || n || ': instrução de 20 a 2500 caracteres'); end if;
      -- marcas que os leitores do ciclo entendem, a finalidade e caracteres invisíveis não entram no texto que vai à ordem
      if (i->>'titulo') || E'\n' || (i->>'instrucao') ~* '(ENTREGA\s*:|PARECER\s*:|JANELA/|\[\s*finalidade)' or (i->>'titulo') || (i->>'instrucao') ~ '[\u0001-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]' then
        return jsonb_build_object('status',422,'erro','item ' || n || ': o texto traz marca reservada (ENTREGA:, PARECER:, finalidade) ou caractere invisível'); end if;
      its := its || i;
    end loop;
    if pr.resumo ~ '[\u0001-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]' then return jsonb_build_object('status',422,'erro','resumo com caractere invisível'); end if;
    if coalesce(p->>'teto_ordens', '1') !~ '^[0-9]{1,2}$' or coalesce(p->>'validade_h', '8') !~ '^[0-9]{1,2}$' then return jsonb_build_object('status',422,'erro','teto_ordens e validade_h são números'); end if;
    pr.teto_ordens := coalesce((p->>'teto_ordens')::int, (select sum(case v->>'tipo' when 'executar' then 4 else 1 end)::int from jsonb_array_elements(its) v));   -- execução, auditoria e uma correção auditada
    pr.validade_h := coalesce((p->>'validade_h')::int, 8);
    if pr.teto_ordens not between n and 30 or pr.validade_h not between 1 and 24 then return jsonb_build_object('status',422,'erro','teto_ordens do número de itens a 30; validade_h de 1 a 24'); end if;
    select max(pts_hml.d4_co_custo(a)) into custo from (select v->>'para' a from jsonb_array_elements(its) v union select 'desenvolvedor-3') z;
    pr.custo_max_brl := pr.teto_ordens * coalesce(custo, 0);
    perform pg_advisory_xact_lock(hashtext('d4-coordenacao:' || pd.protocolo));
    pr.protocolo := pd.protocolo; pr.seq_origem := (p->>'seq')::bigint; pr.projeto := pd.projeto; pr.demanda := pd.demanda; pr.itens := its; pr.hash_conteudo := p->>'hash_conteudo'; pr.proposta_por := t;
    -- o código sai do conteúdo: a mesma proposta repetida é a mesma linha
    sha := estudio_joana._sha(pd.protocolo || '|' || pr.seq_origem || '|' || pr.resumo || '|' || its::text || '|' || pr.teto_ordens || '|' || pr.custo_max_brl || '|' || pr.validade_h || '|' || coalesce(pr.hash_conteudo,''));
    select * into ev from pts_hml.d4_co_propostas where protocolo = pd.protocolo and right(codigo, 8) = upper(left(sha, 8));
    if found then return jsonb_build_object('status',200,'ja_existia',true,'proposta',ev.codigo,'estado',ev.estado,'texto',ev.texto,'texto_sha256',ev.texto_sha256); end if;
    if exists (select 1 from pts_hml.d4_co_propostas where protocolo = pd.protocolo and seq_origem > pr.seq_origem) then
      return jsonb_build_object('status',409,'erro','já há proposta para uma mensagem mais nova desta conversa'); end if;
    pr.codigo := 'PRP-' || to_char(now() at time zone 'America/Bahia', 'YYYYMMDD') || '-' || upper(left(sha, 8));
    pr.texto := pts_hml.d4_co_texto(pr); pr.texto_sha256 := estudio_joana._sha(pr.texto);
    update pts_hml.d4_co_propostas set estado = 'substituida', motivo = 'nova proposta ' || pr.codigo where protocolo = pd.protocolo and estado = 'proposta';
    insert into pts_hml.d4_co_propostas (codigo, protocolo, seq_origem, projeto, demanda, itens, resumo, teto_ordens, custo_max_brl, validade_h, hash_conteudo, texto, texto_sha256, proposta_por, vence_em)
      values (pr.codigo, pr.protocolo, pr.seq_origem, pr.projeto, pr.demanda, pr.itens, pr.resumo, pr.teto_ordens, pr.custo_max_brl, pr.validade_h, pr.hash_conteudo, pr.texto, pr.texto_sha256, pr.proposta_por, now() + interval '24 hours');
    return jsonb_build_object('status',201,'ja_existia',false,'proposta',pr.codigo,'estado','proposta','texto',pr.texto,'texto_sha256',pr.texto_sha256,'aviso','só vira tarefa e ordem depois que o Renato assinar no Estúdio');

  -- ---------- tela do Estúdio ----------
  elsif op in ('ver','autorizar','recusar','suspender') then
    if coalesce(p->>'pessoa','') !~ '^[0-9a-f-]{36}$' then return jsonb_build_object('status',401,'erro','login obrigatório'); end if;
    select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
    if pd.protocolo is null then return jsonb_build_object('status',404,'erro','protocolo inexistente'); end if;
    -- lê e suspende: quem abriu a conversa ou quem decide no projeto. Autoriza e recusa: só quem decide (e a passkey é a do Renato)
    x := estudio_joana._membro(pd.projeto, (p->>'pessoa')::uuid, case when op in ('ver','suspender') and pd.solicitante::text = p->>'pessoa' then 'ver' else 'decidir' end);
    if x is not null then return x; end if;
    if op = 'ver' then return public.pts_d4_coordenacao('acompanhar', jsonb_build_object('protocolo', pd.protocolo)); end if;
    select * into pr from pts_hml.d4_co_propostas where codigo = p->>'proposta' and protocolo = pd.protocolo for update;
    if pr.codigo is null then return jsonb_build_object('status',404,'erro','proposta inexistente nesta conversa'); end if;
    if op in ('recusar','suspender') then   -- parar nunca exige assinatura; voltar exige
      if length(btrim(coalesce(p->>'motivo',''))) not between 3 and 500 then return jsonb_build_object('status',422,'erro','diga o motivo (3 a 500 caracteres)'); end if;
      m := case op when 'recusar' then 'recusada' else 'suspensa' end;
      if pr.estado = m then return jsonb_build_object('status',200,'ja_existia',true,'estado',m); end if;
      if pr.estado <> (case op when 'recusar' then 'proposta' else 'autorizada' end) then return jsonb_build_object('status',409,'erro','a proposta está ' || pr.estado); end if;
      update pts_hml.d4_co_propostas set estado = m, motivo = btrim(p->>'motivo') where codigo = pr.codigo;
      return jsonb_build_object('status',200,'estado',m) || case when op = 'suspender' then jsonb_build_object('aviso','nenhuma ordem nova será emitida ou acionada; o que já está em execução só para com ordem de parar ou cancelar') else '{}'::jsonb end;
    end if;
    if not pts_hml.d4_co_ligado() then return jsonb_build_object('status',423,'erro','coordenação desligada'); end if;
    if coalesce(p->>'conferida','') <> 'true' then return jsonb_build_object('status',403,'erro','assinatura não conferida pela rota'); end if;
    if exists (select 1 from pts_hml.d4_co_assinaturas where corpo = p->>'corpo' and proposta = pr.codigo) and pr.estado = 'autorizada' then return jsonb_build_object('status',200,'ja_existia',true,'estado',pr.estado,'autorizada_ate',pr.autorizada_ate); end if;
    if pr.estado not in ('proposta','suspensa','autorizada') then return jsonb_build_object('status',409,'erro','a proposta está ' || pr.estado); end if;
    if pr.estado = 'autorizada' and pr.autorizada_ate > now() then return jsonb_build_object('status',409,'erro','a proposta já está autorizada'); end if;
    if pr.estado = 'proposta' and pr.vence_em <= now() then return jsonb_build_object('status',409,'erro','a proposta venceu: peça outra à Joana'); end if;
    if coalesce(p->>'em','') !~ '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$' then return jsonb_build_object('status',422,'erro','em fora do formato'); end if;
    begin em := (p->>'em')::timestamptz; exception when others then return jsonb_build_object('status',422,'erro','em inválido'); end;
    if em not between now() - interval '10 minutes' and now() + interval '1 minute' then return jsonb_build_object('status',409,'erro','a assinatura não é de agora: assine de novo'); end if;
    if p->>'corpo' is distinct from pts_hml.d4_co_corpo(pr, p->>'em') then return jsonb_build_object('status',409,'erro','a assinatura é de outro conteúdo'); end if;
    if not estudio_joana._assinatura_ligada(p->'assinatura', p->>'corpo') then return jsonb_build_object('status',403,'erro','a passkey assinou outro conteúdo'); end if;
    insert into pts_hml.d4_co_assinaturas (corpo, proposta, assinatura, pessoa) values (p->>'corpo', pr.codigo, p->'assinatura', (p->>'pessoa')::uuid) on conflict do nothing;
    if not found then return jsonb_build_object('status',409,'erro','assinatura já usada: assine de novo'); end if;
    update pts_hml.d4_co_propostas set estado = 'autorizada', motivo = null, autorizada_em = now(), autorizada_ate = now() + make_interval(hours => validade_h) where codigo = pr.codigo returning * into pr;
    return jsonb_build_object('status',201,'estado','autorizada','autorizada_ate',pr.autorizada_ate);

  -- ---------- coordenador (servidor) ----------
  elsif op = 'autorizadas' then   -- com a última assinatura, para o coordenador conferir de novo
    return coalesce((select jsonb_agg(jsonb_build_object('proposta', y.codigo, 'protocolo', y.protocolo, 'ligada', y.ligada_em is not null, 'autorizada_ate', y.autorizada_ate, 'vigente', y.autorizada_ate > now(),
        'texto', y.texto, 'texto_sha256', y.texto_sha256, 'corpo', a.corpo, 'assinatura', a.assinatura) order by y.autorizada_em, y.codigo)
      from pts_hml.d4_co_propostas y left join lateral (select z.corpo, z.assinatura from pts_hml.d4_co_assinaturas z where z.proposta = y.codigo order by z.em desc limit 1) a on true where y.estado = 'autorizada'), '[]'::jsonb);
  elsif op = 'ligar' then
    select * into pr from pts_hml.d4_co_propostas where codigo = p->>'proposta' for update;
    if pr.codigo is null then return jsonb_build_object('status',404,'erro','proposta inexistente'); end if;
    if pr.ligada_em is not null then return jsonb_build_object('status',200,'ja_existia',true); end if;
    m := pts_hml.d4_co_bloqueio(pr.codigo, 'desenvolvedor-3');
    if m is not null then return jsonb_build_object('status',409,'erro',m); end if;
    -- tarefa, vínculo e fila entram juntos ou nada entra: a recusa é exceção e desfaz a chamada toda. Sem bloco begin/exception aqui:
    -- a trava E-M3 do PTS compara o xmin do evento com a transação principal e recusaria a tarefa criada numa subtransação.
    for i in select value from jsonb_array_elements(pr.itens) loop
      r := public.pts_hml_joana('criar', jsonb_build_object('titulo', i->>'titulo', 'descricao', (i->>'instrucao') || E'\n\nPedido ' || pr.protocolo || ', proposta ' || pr.codigo || ' (item ' || (i->>'n') || ').',
        'projeto', pr.projeto, 'executor', i->>'para', 'revisor', 'revisor-auto', 'demanda', pr.demanda, 'tipo', case i->>'tipo' when 'revisar' then 'revisao' else 'desenvolvimento' end));
      if (r->>'status')::int is distinct from 201 then raise exception 'item %: o PTS recusou a tarefa: %', i->>'n', coalesce(r->>'erro', r::text) using errcode = 'D4C01'; end if;
      x := public.estudio_joana('vincular', jsonb_strip_nulls(jsonb_build_object('login_mcp', lj, 'protocolo', pr.protocolo, 'tarefa', r->>'tarefa', 'hash_conteudo', pr.hash_conteudo)));
      if (x->>'status')::int not in (200, 201) then raise exception 'item %: o canal recusou o vínculo: %', i->>'n', x->>'erro' using errcode = 'D4C01'; end if;
      t := pr.codigo || '-' || (i->>'n');
      insert into pts_hml.d4_co_itens (demanda, proposta, n, tarefa) values (t, pr.codigo, (i->>'n')::int, r->>'tarefa');
      x := public.pts_d4_acionamento('demanda', jsonb_build_object('id', t, 'titulo', i->>'titulo', 'area', 'so:' || (i->>'para'), 'tipo', i->>'tipo', 'prioridade', (i->>'prioridade')::int, 'tarefa', r->>'tarefa',
        'finalidade', case i->>'tipo' when 'revisar' then 'revisao' else 'execucao' end, 'criada_em', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')));
      if (x->>'status')::int <> 201 then raise exception 'item %: a fila recusou a demanda', i->>'n' using errcode = 'D4C01'; end if;
      its := its || jsonb_build_object('demanda', t, 'tarefa', r->>'tarefa', 'para', i->>'para');
    end loop;
    update pts_hml.d4_co_propostas set ligada_em = now() where codigo = pr.codigo;
    return jsonb_build_object('status',201,'itens',its);
  elsif op = 'esperada' then return pts_hml.d4_co_esperada(p->>'demanda');
  elsif op = 'emitir' then
    e := pts_hml.d4_co_esperada(p->'demanda'->>'id');
    if e ? 'erro' then return jsonb_build_object('status',409,'erro',e->>'erro'); end if;
    m := pts_hml.d4_co_bloqueio(e->>'proposta', e->>'para');
    if m is not null then return jsonb_build_object('status',423,'erro',m); end if;
    x := jsonb_build_object('id', p->'demanda'->>'id', 'tarefa', e->>'tarefa', 'tipo', e->>'tipo', 'finalidade', e->>'finalidade');
    begin
      if e->>'para' ~ '^desenvolvedor-[4-8]$' then return public.pts_d4_acionamento('emitir', p || jsonb_build_object('demanda', x)); end if;
      if coalesce((pts_hml._central_politica(e->>'para')->>'bloqueado')::boolean, true) then return jsonb_build_object('status',423,'erro',pts_hml.d4_co_apelido(e->>'para') || ' bloqueado na Central (decisão do Renato)'); end if;
      if q->>'classe' is distinct from 'hml_baixo_risco' then return jsonb_build_object('status',403,'erro','classe não automática'); end if;
      insert into pts_hml.d4_ac_demandas (id, dados) values (x->>'id', x) on conflict (id) do nothing;
      select codigo into t from pts_hml.d4_ac_demandas where id = x->>'id' for update;
      if t is not null and not exists (select 1 from pts_hml.ordens where ordem_id = t and estado = 'pendente' and expira_em <= now()) then   -- vencida na fila, sem sessão: pode sair outra
        return jsonb_build_object('status',409,'erro','a demanda já gerou a ordem ' || t, 'codigo', t); end if;
      r := public.pts_central_d4('emitir_unico', (p - 'demanda' - 'conhecidas') || jsonb_build_object('rotina','d4_coordenacao'));
      if (r->>'status')::int = 201 then update pts_hml.d4_ac_demandas set codigo = q->>'ordem_id', emitida_em = now(), para = q->>'para' where id = x->>'id'; end if;
      return r;
    exception when sqlstate 'D4C01' then return jsonb_build_object('status',409,'erro',sqlerrm); end;   -- a ordem é desfeita junto
  elsif op = 'livres' then   -- D1–D3: quem a Central deixaria acionar agora
    return (select jsonb_object_agg(a, pts_hml.d4_co_espera_central(a, null) is null) from unnest(array['dev1-claude','desenvolvedor-2','desenvolvedor-3']) a);
  elsif op = 'acionaveis' then   -- ordens de proposta para D1–D3 (as de D4–D8 já vêm de pts_d4_acionamento)
    return coalesce((select jsonb_agg(jsonb_build_object('id', o1.id, 'codigo', o1.ordem_id, 'para', o1.para, 'espera', pts_hml.d4_co_espera_central(o1.para, o1.tarefa)) order by o1.id)
      from pts_hml.d4_co_ordens c join pts_hml.ordens o1 on o1.ordem_id = c.codigo where o1.estado = 'pendente' and o1.para !~ '^desenvolvedor-[4-8]$' and o1.expira_em > now()), '[]'::jsonb);
  elsif op = 'acionar' then
    select oo.* into o from pts_hml.ordens oo join pts_hml.d4_co_ordens c on c.codigo = oo.ordem_id where oo.id = (p->>'id')::bigint;
    if o.id is null or o.para ~ '^desenvolvedor-[4-8]$' then return jsonb_build_object('acionar',false,'motivo','ordem fora da coordenação de D1 a D3'); end if;
    perform pg_advisory_xact_lock(hashtext('central-acionamento:' || o.para));
    m := pts_hml.d4_co_espera_central(o.para, o.tarefa);
    if m is not null then return jsonb_build_object('acionar',false,'adiada',true,'motivo',m); end if;
    begin return public.pts_central_d4('acionar_seguro', jsonb_build_object('id', o.id));
    exception when sqlstate 'D4C01' then return jsonb_build_object('acionar',false,'adiada',true,'motivo',sqlerrm); end;
  elsif op = 'conclusoes' then   -- D1–D3; o parecer do D3 só conta autenticado (V-5), salvo decisão registrada do Renato na configuração
    return coalesce((select jsonb_agg(jsonb_build_object('ordem', o6.ordem_id, 'para', o6.para, 'tarefa', o6.tarefa, 'finalidade', pts_hml.d4_finalidade(o6.texto, o6.tipo),
        'detalhe', (select a.detalhe from pts_hml.ordem_atividade a where a.ordem = o6.id and a.fase = 'conclusao' order by a.id desc limit 1)) order by o6.id)
      from pts_hml.d4_co_ordens c join pts_hml.ordens o6 on o6.ordem_id = c.codigo where o6.estado = 'concluida' and o6.para !~ '^desenvolvedor-[4-8]$'
       and (o6.para <> 'desenvolvedor-3' or pts_hml.cfg('d4_coordenacao')->'aceitar_sem_ed25519' = 'true'::jsonb or coalesce((public.pts_central_d4('parecer_autenticado', jsonb_build_object('codigo', o6.ordem_id))->>'autenticado')::boolean, false))), '[]'::jsonb);
  elsif op = 'anotar' then   -- por que cada demanda espera (substitui a anotação anterior)
    delete from pts_hml.d4_co_motivos;
    insert into pts_hml.d4_co_motivos (demanda, motivo) select k, left(v, 400) from jsonb_each_text(coalesce(p->'motivos','{}'::jsonb)) z(k, v) where k ~ '^PRP-' on conflict do nothing;
    return jsonb_build_object('status',200);

  -- ---------- acompanhamento e avisos ----------
  elsif op = 'acompanhar' then
    return jsonb_build_object('status',200,'ligado',pts_hml.d4_co_ligado(),'propostas', coalesce((select jsonb_agg(jsonb_build_object('proposta', y.codigo, 'estado', case when y.estado = 'autorizada' and y.autorizada_ate <= now() then 'autorizacao_vencida' when y.estado = 'proposta' and y.vence_em <= now() then 'vencida' else y.estado end,
        'motivo', y.motivo, 'texto', y.texto, 'texto_sha256', y.texto_sha256, 'protocolo', y.protocolo, 'projeto', y.projeto, 'teto_ordens', y.teto_ordens, 'custo_max_brl', y.custo_max_brl, 'validade_h', y.validade_h, 'criada_em', y.criada_em, 'autorizada_ate', y.autorizada_ate,
        'ordens_usadas', (select count(*) from pts_hml.d4_co_ordens c where c.proposta = y.codigo), 'custo_usado_brl', (select coalesce(sum(custo_brl),0) from pts_hml.d4_co_ordens c where c.proposta = y.codigo),
        'itens', (select jsonb_agg(jsonb_build_object('n', (v->>'n')::int, 'para', v->>'para', 'titulo', v->>'titulo', 'tarefa', it.tarefa,
            'ordens', coalesce((select jsonb_agg(jsonb_build_object('codigo', o2.ordem_id, 'para', o2.para, 'tipo', o2.tipo, 'estado', o2.estado, 'finalidade', pts_hml.d4_finalidade(o2.texto, o2.tipo), 'atualizada_em', o2.atualizada_em) order by o2.id)
                from pts_hml.d4_co_ordens c2 join pts_hml.ordens o2 on o2.ordem_id = c2.codigo where c2.demanda = it.demanda or c2.demanda like it.demanda || '-%'), '[]'::jsonb),
            'esperando', (select mo.motivo from pts_hml.d4_co_motivos mo where mo.demanda = it.demanda or mo.demanda like it.demanda || '-%' order by mo.demanda desc limit 1)) order by (v->>'n')::int)
          from jsonb_array_elements(y.itens) v left join pts_hml.d4_co_itens it on it.proposta = y.codigo and it.n = (v->>'n')::int)) order by y.criada_em desc)
      from pts_hml.d4_co_propostas y where y.protocolo = p->>'protocolo'), '[]'::jsonb));
  elsif op = 'comunicar' then   -- a Joana avisa na conversa o que o CANAL já reconheceu como fato (entrega, correção, aprovação, impedimento)
    if not pts_hml.d4_co_ligado() then return jsonb_build_object('status',423,'erro','coordenação desligada'); end if;
    its := '[]'::jsonb;
    for f in select distinct protocolo from pts_hml.d4_co_propostas where ligada_em is not null order by protocolo loop
      perform pg_advisory_xact_lock(hashtext('estudio_joana.msg:' || f.protocolo));   -- a mesma trava da mensagem que chega
      perform estudio_joana._sincronizar(f.protocolo);
      linhas := '{}'; marcos := '{}'; t := null;
      for ev in
        select * from (
          select 'encaminhada:' || y.codigo marco, y.codigo proposta, 'Encaminhei à equipe o que você autorizou: ' || (select string_agg(pts_hml.d4_co_apelido(v->>'para') || ' com "' || (v->>'titulo') || '"', '; ' order by (v->>'n')::int) from jsonb_array_elements(y.itens) v) || '.' linha, 0::bigint ord
            from pts_hml.d4_co_propostas y where y.protocolo = f.protocolo and y.ligada_em is not null
          union all
          select 'evento:' || e1.seq, c.proposta, case e1.tipo
              when 'entrega' then pts_hml.d4_co_apelido(c.para) || ' entregou "' || (v->>'titulo') || '". A entrega vai para a auditoria do D3.'
              when 'correcao_solicitada' then 'O D3 auditou "' || (v->>'titulo') || '" e pediu correção.'
              when 'aprovado' then 'O D3 aprovou "' || (v->>'titulo') || '". Falta a sua decisão no Estúdio; nada foi publicado.'
              else '"' || (v->>'titulo') || '" parou com ' || pts_hml.d4_co_apelido(c.para) || ' e precisa de decisão: ' || left(regexp_replace(coalesce(e1.texto, 'sem detalhe'), '\s+', ' ', 'g'), 300) end, e1.seq
            from estudio_joana.eventos e1 join pts_hml.d4_co_ordens c on c.codigo = e1.dados->>'ordem' join pts_hml.d4_co_propostas y on y.codigo = c.proposta
              join pts_hml.d4_co_itens it on it.proposta = c.proposta and (c.demanda = it.demanda or c.demanda like it.demanda || '-%') join lateral jsonb_array_elements(y.itens) v on (v->>'n')::int = it.n
           where e1.protocolo = f.protocolo and e1.tipo in ('entrega','correcao_solicitada','aprovado','impedimento')
        ) z where not exists (select 1 from pts_hml.d4_co_avisos a where a.marco = z.marco) order by z.ord loop
        linhas := linhas || ev.linha; marcos := marcos || ev.marco; t := ev.proposta;
        exit when length(array_to_string(linhas, E'\n')) > 3000;   -- o resto vai na próxima rodada
      end loop;
      if marcos = '{}' then continue; end if;
      -- uma resposta avulsa encerraria a mensagem que o Renato acabou de mandar: enquanto houver mensagem pendente, o aviso espera.
      -- A correção pedida pelo D3 também entra na caixa como pendente; quando é ela que o aviso comunica, o aviso é a resposta.
      if exists (select 1 from estudio_joana.recebimento rc join estudio_joana.eventos ep on ep.seq = rc.evento where rc.protocolo = f.protocolo and rc.exige_resposta and rc.situacao = 'pendente'
                   and not (ep.autor = 'revisor' and ('evento:' || rc.evento) = any(marcos))) then
        its := its || jsonb_build_object('protocolo', f.protocolo, 'enviado', false, 'motivo', 'há mensagem esperando resposta da Joana', 'marcos', cardinality(marcos)); continue; end if;
      m := 'coo-' || left(estudio_joana._sha(array_to_string(marcos, '|')), 24);
      r := public.estudio_joana('responder', jsonb_build_object('login_mcp', lj, 'protocolo', f.protocolo, 'idem', m, 'avulsa', true, 'texto', left(array_to_string(linhas, E'\n'), 4000)));
      if (r->>'status')::int not in (200, 201) then its := its || jsonb_build_object('protocolo', f.protocolo, 'enviado', false, 'motivo', r->>'erro'); continue; end if;
      insert into pts_hml.d4_co_avisos (marco, proposta, idem) select k, t, m from unnest(marcos) k;
      its := its || jsonb_build_object('protocolo', f.protocolo, 'enviado', true, 'marcos', cardinality(marcos));
    end loop;
    return jsonb_build_object('status',200,'avisos',its);
  end if;
  return jsonb_build_object('status',400,'erro','operação desconhecida');
end $$;

do $$ declare s record; begin
  for s in select pr.oid::regprocedure f from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace where ns.nspname = 'pts_hml' and pr.proname like 'd4\_co\_%' loop
    execute 'revoke all on function ' || s.f || ' from public, anon, authenticated'; end loop; end $$;
revoke all on function public.pts_d4_coordenacao(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_d4_coordenacao(text, jsonb) to service_role;
commit;
