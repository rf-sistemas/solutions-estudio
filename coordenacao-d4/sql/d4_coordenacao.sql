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
-- vigente, suspensa, acima do teto ou com texto diferente não entra; o acionamento confere tudo de novo, com o custo de cada um.
-- C-1 (parecer D3 2d45925): os limites saem do CORPO ASSINADO, nunca das colunas; e o texto, refeito a partir dos itens gravados, tem de
-- ter o SHA-256 assinado. O banco não confere ECDSA: quem confere é a rota (ao receber) e o coordenador (a cada rodada, refazendo as
-- mesmas contas fora do banco: nucleo/conferencia.mjs).
-- Parecer do D3: só vale pelo canal direto Ed25519 (d4_co_parecer). Não há exceção configurável.
-- Falha fechada: config.d4_coordenacao ausente = desligado. Volta: sql/d4_coordenacao_volta.sql
begin;

-- CD-A (parecer D3 778992e): só entra sobre o acionamento que confere a credencial (R1-A). Olha o que está no banco, não um número de versão.
-- A volta só do R1-A e a do dia inteiro continuam aceitas: a regra segue ligada às duas funções.
do $$ begin
  if to_regprocedure('public.pts_d4_acionamento(text,jsonb)') is null then raise exception 'INCOMPATÍVEL: falta o acionamento. Aplique antes acionamento-d4/sql/d4_acionamento.sql deste mesmo commit; nada foi aplicado' using errcode = 'P0001'; end if;
  if to_regprocedure('pts_hml.d4_ac_credencial(text)') is null or (select count(*) from pg_proc where prosrc like '%d4_ac_credencial(%'
       and oid in (to_regprocedure('pts_hml.d4_ac_bloqueio(text,text,text,boolean)'), to_regprocedure('public.pts_d4_acionamento(text,jsonb)'))) <> 2 then
    raise exception 'INCOMPATÍVEL: o acionamento instalado é anterior ao R1-A. Reaplique antes acionamento-d4/sql/d4_acionamento.sql deste mesmo commit; nada foi aplicado' using errcode = 'P0001'; end if;
end $$;

-- F-2 (parecer D3 0f007b9): a volta GUARDA as tabelas da coordenação no esquema d4_guarda, com as assinaturas do Renato. Reaplicar as traz de
-- volta, as mesmas (não é cópia), antes de qualquer outra coisa: as ordens antigas continuam com a autorização que as sustenta.
do $$ declare t text; begin
  if to_regclass('d4_guarda.d4_co_propostas') is null then return; end if;
  if to_regclass('pts_hml.d4_co_propostas') is not null then raise exception 'há tabelas da coordenação em pts_hml E em d4_guarda: nada foi aplicado; confira as duas antes' using errcode = 'P0001'; end if;
  foreach t in array array['d4_co_propostas','d4_co_assinaturas','d4_co_suspensoes','d4_co_itens','d4_co_ordens','d4_co_custos','d4_co_avisos','d4_co_motivos'] loop
    execute format('alter table d4_guarda.%I set schema pts_hml', t); end loop;
  alter function d4_guarda.d4_co_protegida() set schema pts_hml;
  insert into pts_hml.d4_ac_demandas select * from d4_guarda.d4_ac_demandas_fila on conflict (id) do nothing;   -- a fila, inclusive o que esperava
  drop table d4_guarda.d4_ac_demandas_fila;
  drop schema d4_guarda;   -- sem cascade: se sobrar algo lá dentro, nada é aplicado
end $$;

create table if not exists pts_hml.d4_co_propostas (
  codigo text primary key check (codigo ~ '^PRP-[0-9]{8}-[0-9A-F]{8}$'),
  protocolo text not null, seq_origem bigint not null, projeto text not null, demanda bigint not null,
  itens jsonb not null, resumo text not null, teto_ordens int not null check (teto_ordens between 1 and 30),
  custo_max_brl numeric not null check (custo_max_brl >= 0), validade_h int not null check (validade_h between 1 and 24),
  hash_conteudo text, texto text not null, texto_sha256 text not null, proposta_por text not null,
  estado text not null default 'proposta' check (estado in ('proposta','substituida','recusada','autorizada','suspensa')),
  motivo text, criada_em timestamptz not null default now(), vence_em timestamptz not null, autorizada_em timestamptz, autorizada_ate timestamptz, ligada_em timestamptz);
create index if not exists d4_co_propostas_protocolo on pts_hml.d4_co_propostas (protocolo, criada_em);

-- N-2 (parecer D3 232d00d): autorizar, complementar e suspender são ATOS numerados 1, 2, 3… por proposta. O número vai no corpo assinado
-- (ato=N) e só vale o próximo: a assinatura feita antes de uma suspensão, ou de qualquer outro ato, não serve mais. Não depende de relógio.
create table if not exists pts_hml.d4_co_assinaturas (   -- cada corpo assinado vale uma vez; complementar = mais saldo para a MESMA proposta
  corpo text primary key, ato int not null check (ato between 1 and 999), tipo text not null default 'autorizar' check (tipo in ('autorizar','complementar')), proposta text not null references pts_hml.d4_co_propostas(codigo), assinatura jsonb not null, pessoa uuid not null, em timestamptz not null default clock_timestamp(), unique (proposta, ato));
create table if not exists pts_hml.d4_co_suspensoes (   -- só de inserção: é daqui, e não da coluna estado, que sai se a proposta está suspensa
  proposta text not null references pts_hml.d4_co_propostas(codigo), ato int not null check (ato between 1 and 999), motivo text not null, pessoa uuid not null, em timestamptz not null default clock_timestamp(), primary key (proposta, ato));
create table if not exists pts_hml.d4_co_itens (
  demanda text primary key, proposta text not null references pts_hml.d4_co_propostas(codigo), n int not null, tarefa text not null unique);
create table if not exists pts_hml.d4_co_ordens (
  codigo text primary key, proposta text not null references pts_hml.d4_co_propostas(codigo), demanda text not null, para text not null, custo_brl numeric not null, em timestamptz not null default clock_timestamp());
create table if not exists pts_hml.d4_co_custos (   -- C-3: um lançamento por ACIONAMENTO, inclusive reacionamento e retomada, com o custo da hora
  acionamento bigint primary key, codigo text not null, proposta text not null references pts_hml.d4_co_propostas(codigo), custo_brl numeric not null, em timestamptz not null default clock_timestamp());
create table if not exists pts_hml.d4_co_avisos (
  marco text primary key, proposta text not null references pts_hml.d4_co_propostas(codigo), idem text not null, em timestamptz not null default clock_timestamp());
create table if not exists pts_hml.d4_co_motivos (demanda text primary key, motivo text not null, em timestamptz not null default now());
-- F-4: a rodada procura por proposta e por demanda; sem índice, cada busca lê o histórico inteiro
create index if not exists d4_co_ordens_proposta on pts_hml.d4_co_ordens (proposta);
create index if not exists d4_co_ordens_demanda on pts_hml.d4_co_ordens (demanda);
create index if not exists d4_co_itens_proposta on pts_hml.d4_co_itens (proposta);
create index if not exists d4_co_custos_proposta on pts_hml.d4_co_custos (proposta);
create index if not exists d4_co_custos_codigo on pts_hml.d4_co_custos (codigo);

-- o próximo ato da proposta e se ela está sem autorização posterior à última suspensão (ou nunca teve)
create or replace function pts_hml.d4_co_ato(p_codigo text) returns int language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select 1 + greatest((select coalesce(max(ato), 0) from pts_hml.d4_co_assinaturas where proposta = p_codigo), (select coalesce(max(ato), 0) from pts_hml.d4_co_suspensoes where proposta = p_codigo)) $$;
create or replace function pts_hml.d4_co_suspensa(p_codigo text) returns boolean language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select coalesce((select max(ato) from pts_hml.d4_co_assinaturas where proposta = p_codigo and tipo = 'autorizar'), 0) <= coalesce((select max(ato) from pts_hml.d4_co_suspensoes where proposta = p_codigo), 0) $$;

-- o conteúdo proposto nunca muda; assinaturas, itens, ordens e avisos são só de inserção
create or replace function pts_hml.d4_co_protegida() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'coordenação: % não se apaga', tg_table_name using errcode = 'P0001'; end if;
  if tg_table_name <> 'd4_co_propostas' then raise exception 'coordenação: % é só de inserção', tg_table_name using errcode = 'P0001'; end if;
  if (to_jsonb(new) - array['estado','motivo','autorizada_em','autorizada_ate','ligada_em']) is distinct from (to_jsonb(old) - array['estado','motivo','autorizada_em','autorizada_ate','ligada_em'])
     or old.estado in ('substituida','recusada') then raise exception 'coordenação: o conteúdo da proposta % não muda', old.codigo using errcode = 'P0001'; end if;
  -- voltar a valer exige autorização assinada DEPOIS da última suspensão; suspender exige o registro
  if new.estado is distinct from old.estado and not (case old.estado when 'proposta' then new.estado in ('substituida','recusada') or (new.estado = 'autorizada' and not pts_hml.d4_co_suspensa(old.codigo))
       when 'autorizada' then new.estado = 'suspensa' and pts_hml.d4_co_suspensa(old.codigo) when 'suspensa' then new.estado = 'autorizada' and not pts_hml.d4_co_suspensa(old.codigo) else false end) then
    raise exception 'coordenação: a proposta % não passa de % a % sem o ato registrado', old.codigo, old.estado, new.estado using errcode = 'P0001'; end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['d4_co_propostas','d4_co_assinaturas','d4_co_suspensoes','d4_co_itens','d4_co_ordens','d4_co_custos','d4_co_avisos'] loop
    execute format('drop trigger if exists d4_co_protegida on pts_hml.%I', t);
    execute format('create trigger d4_co_protegida before update or delete on pts_hml.%I for each row execute function pts_hml.d4_co_protegida()', t);
  end loop;
  foreach t in array array['d4_co_propostas','d4_co_assinaturas','d4_co_suspensoes','d4_co_itens','d4_co_ordens','d4_co_custos','d4_co_avisos','d4_co_motivos'] loop
    execute format('alter table pts_hml.%I enable row level security', t);
    execute format('revoke all on pts_hml.%I from public, anon, authenticated', t);
  end loop; end $$;

create or replace function pts_hml.d4_co_ligado() returns boolean language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select coalesce(pts_hml.cfg('d4_coordenacao')->'ligado' = 'true'::jsonb, false) $$;
create or replace function pts_hml.d4_co_custo(p_agente text) returns numeric language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select (pts_hml._central_politica(p_agente)->>'custo_brl_acionamento')::numeric $$;
create or replace function pts_hml.d4_co_apelido(p text) returns text language sql immutable as $$
  select case when p = 'dev1-claude' then 'D1' when p ~ '^desenvolvedor-[2-8]$' then 'D' || right(p, 1) else coalesce(p, '?') end $$;

-- C-2: o que não aparece na tela não entra no que o Renato assina nem no que vai ao desenvolvedor. Devolve o motivo (null = limpo).
-- Faixas = Unicode 17: controle (menos tab e quebra), formatação (Cf), separadores de linha, uso privado, não caracteres e tudo o que o
-- padrão manda ignorar na exibição (etiquetas U+E00xx, seletores de variação, preenchimentos), mais o braile vazio. A mesma regra está em
-- nucleo/conferencia.mjs; o teste compara as duas, código por código.
create or replace function pts_hml.d4_co_invisivel(p text) returns text language sql immutable set search_path = pts_hml, pg_temp as $$
  select coalesce((select 'caractere invisível U+' || upper(lpad(to_hex(k), 4, '0')) from (select ascii(c) k, i from regexp_split_to_table(p, '') with ordinality z(c, i)) q
      where k <@ '{[1,9),[11,32),[127,160),[173,174),[847,848),[1536,1542),[1564,1565),[1757,1758),[1807,1808),[2192,2194),[2274,2275),[4447,4449),[6068,6070),[6155,6160),[8203,8208),[8232,8239),[8288,8304),[10240,10241),[12644,12645),[57344,63744),[64976,65008),[65024,65040),[65279,65280),[65440,65441),[65520,65532),[69821,69822),[69837,69838),[78896,78912),[113824,113828),[119155,119163),[917504,921600),[983040,1114112)}'::int4multirange
         or k % 65536 >= 65534 order by i limit 1),
    case when p ~ '(\n[ \t]*){5}' then 'mais de 3 linhas vazias seguidas (esconde o que vem depois)' when p ~ '[ \t]{41}' then 'mais de 40 espaços seguidos (esconde o que vem depois)' end) $$;
-- espaço especial (sem quebra, largo, fino) vira espaço comum ANTES de montar o texto: o que se assina é o que se vê
create or replace function pts_hml.d4_co_limpo(p text) returns text language sql immutable as $$
  select regexp_replace(regexp_replace(coalesce(p, ''), '[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]', ' ', 'g'), '\r\n?', E'\n', 'g') $$;

-- o texto que o Renato lê e assina. Título e resumo têm uma linha só; cada linha da instrução leva "  | ", então nenhum
-- texto de instrução se passa por outro item ou por um limite.
create or replace function pts_hml.d4_co_texto(p pts_hml.d4_co_propostas) returns text language sql immutable set search_path = pts_hml, pg_temp as $$
  select 'COORDENACAO/1 ' || p.codigo || E'\nConversa ' || p.protocolo || ', mensagem ' || p.seq_origem || ', projeto ' || p.projeto
    || case when p.hash_conteudo is not null then E'\nConteúdo visual aprovado ' || p.hash_conteudo else '' end
    || E'\nResumo: ' || p.resumo
    || E'\nLimites: até ' || p.teto_ordens || ' ordens (execução, auditoria e correção), custo máximo dos acionamentos R$ ' || to_char(p.custo_max_brl, 'FM999990.00') || ' (não inclui o consumo de IA de cada agente), válida por ' || p.validade_h || ' h depois da assinatura'
    || (select string_agg(E'\nItem ' || (i->>'n') || ': ' || (i->>'para') || ', ' || (i->>'tipo') || ', prioridade ' || (i->>'prioridade') || E'\n  Título: ' || (i->>'titulo')
          || E'\n  | ' || replace(i->>'instrucao', E'\n', E'\n  | '), '' order by (i->>'n')::int) from jsonb_array_elements(p.itens) i) $$;

create or replace function pts_hml.d4_co_corpo(p pts_hml.d4_co_propostas, p_em text, p_ato int) returns text language sql immutable as $$
  select 'COORDENA/1 autorizar ' || p.codigo || ' ' || p.protocolo || ' ' || p.projeto || ' sha256:' || p.texto_sha256
    || ' ordens=' || p.teto_ordens || ' custo_brl=' || to_char(p.custo_max_brl, 'FM999990.00') || ' horas=' || p.validade_h || ' ato=' || p_ato || ' em=' || p_em $$;

-- C-1: o que o Renato ASSINOU nesta proposta. A autorização mais recente vale por inteiro; cada complemento assinado depois dela soma.
create or replace function pts_hml.d4_co_limites(p pts_hml.d4_co_propostas) returns jsonb language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare a record; b text[]; q pts_hml.d4_co_propostas := p; n int := 0; c numeric := 0; desde timestamptz; ate timestamptz; ult int; ato int; fora jsonb := jsonb_build_object('erro', 'o conteúdo gravado não é o que o Renato assinou');
begin
  select max(z.ato) into ult from pts_hml.d4_co_assinaturas z where z.proposta = p.codigo and z.tipo = 'autorizar';
  if ult is null then return jsonb_build_object('erro', 'proposta sem assinatura registrada'); end if;
  if pts_hml.d4_co_suspensa(p.codigo) then return jsonb_build_object('erro', 'proposta suspensa: a autorização é anterior à suspensão'); end if;
  if (select count(*) from (select z.ato from pts_hml.d4_co_assinaturas z where z.proposta = p.codigo union all select u.ato from pts_hml.d4_co_suspensoes u where u.proposta = p.codigo) q1) <> pts_hml.d4_co_ato(p.codigo) - 1 then
    return jsonb_build_object('erro', 'falta um ato no registro da proposta (assinatura ou suspensão apagada)'); end if;
  for a in select * from pts_hml.d4_co_assinaturas z where z.proposta = p.codigo and z.ato >= ult order by z.ato loop
    -- L-1 (D1): a passkey do Renato é conferida AQUI, no banco, com a chave fixada na migração (d1_passkey_confere). Assinatura gravada com
    -- a chave de serviço sem a passkey verdadeira não vale para nenhuma rota que lê os limites: coordenador, porta direta, acionar e reacionamento.
    if to_regprocedure('pts_hml.d1_passkey_confere(text,jsonb)') is null then return jsonb_build_object('erro', 'conferência da passkey no banco ausente (d1_passkey_banco.sql)'); end if;
    -- campo ausente vira NULL dentro da conferência e não pode contar como conferido: os quatro campos têm de vir em texto
    if exists (select 1 from unnest(array['credencial','autenticador','cliente','assinatura']) campo where jsonb_typeof(a.assinatura->campo) is distinct from 'string') then return jsonb_build_object('erro', 'assinatura inválida no ato ' || a.ato || ': incompleta, não é da passkey do Renato'); end if;
    if pts_hml.d1_passkey_confere(a.corpo, a.assinatura) is not null then return jsonb_build_object('erro', 'assinatura inválida no ato ' || a.ato || ': não é da passkey do Renato (conferida no banco)'); end if;
    if a.tipo = 'autorizar' then
      b := regexp_match(a.corpo, '^COORDENA/1 autorizar (\S+) (\S+) (\S+) sha256:([0-9a-f]{64}) ordens=(\d{1,2}) custo_brl=(\d{1,6}\.\d\d) horas=(\d{1,2}) ato=(\d{1,3}) em=(\S+)$');
      q.teto_ordens := b[5]::int; q.custo_max_brl := b[6]::numeric; q.validade_h := b[7]::int; desde := a.em;   -- N-1: a conta começa na hora em que o SERVIDOR gravou, não na do aparelho
    else
      b := regexp_match(a.corpo, '^COORDENA/1 complementar (\S+) (\S+) (\S+) sha256:([0-9a-f]{64}) mais_ordens=(\d{1,2}) mais_custo_brl=(\d{1,6}\.\d\d) horas=(\d{1,2}) ato=(\d{1,3}) em=(\S+)$');
    end if;
    if b is null or b[8]::int is distinct from a.ato or b[1] is distinct from p.codigo or b[2] is distinct from p.protocolo or b[3] is distinct from p.projeto or b[4] is distinct from estudio_joana._sha(pts_hml.d4_co_texto(q)) then return fora; end if;
    n := n + b[5]::int; c := c + b[6]::numeric; ate := greatest(ate, least(b[9]::timestamptz, a.em) + make_interval(hours => b[7]::int));   -- relógio adiantado não estica a validade
  end loop;
  return jsonb_build_object('ordens', n, 'custo_max_brl', c, 'desde', desde, 'ate', ate);
end $$;

-- C-5: a ÚNICA leitura do parecer do D3 (mesma forma do lerParecerVinculado: no começo da conclusão). Só vale ligado à própria ordem, sobre o
-- commit que ela mandou auditar e recebido pelo canal direto Ed25519.
create or replace function pts_hml.d4_co_parecer(p_codigo text) returns jsonb language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare o pts_hml.ordens; det text; r text[]; au jsonb;
begin
  select * into o from pts_hml.ordens where ordem_id = p_codigo and para = 'desenvolvedor-3';
  select a.detalhe into det from pts_hml.ordem_atividade a where a.ordem = o.id and a.fase = 'conclusao' order by a.id desc limit 1;
  if det is null then return jsonb_build_object('valido', false, 'motivo', 'a auditoria ainda não foi concluída'); end if;
  r := regexp_match(det, '^\s*PARECER:\s*(APROVADO|CORRIGIR)\s+ordem=(\S+)\s+commit=([0-9a-f]{40})\s+parecer=([\w.-]+/[\w.-]+@[0-9a-f]{40}/\S+)\s+sha256=([0-9a-f]{64})(?:\s|$)');
  if r is null then return jsonb_build_object('valido', false, 'motivo', 'a conclusão do D3 não começa com a linha PARECER'); end if;
  if r[2] is distinct from o.ordem_id then return jsonb_build_object('valido', false, 'motivo', 'o parecer cita outra ordem'); end if;
  if r[3] is distinct from substring(o.texto from 'AUDITAR ENTREGA: repo=\S+ ramo=\S+ commit=([0-9a-f]{40}) ') then return jsonb_build_object('valido', false, 'motivo', 'o parecer é de outro commit'); end if;
  au := public.pts_central_d4('parecer_autenticado', jsonb_build_object('codigo', o.ordem_id));
  if not coalesce((au->>'autenticado')::boolean, false) then return jsonb_build_object('valido', false, 'motivo', 'parecer do D3 sem assinatura Ed25519 válida (' || coalesce(au->>'motivo', '?') || ')'); end if;
  return jsonb_build_object('valido', true, 'veredito', r[1], 'commit', r[3], 'parecer', r[4], 'sha256', r[5]);
end $$;

-- por onde a auditoria chega ao D3. Bloqueado na Central (hoje) = canal segregado: a ordem é emitida e fica para a rotina dele, sem acionamento.
create or replace function pts_hml.d4_co_canal_d3() returns jsonb language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare k text;
begin
  if not coalesce((pts_hml._central_politica('desenvolvedor-3')->>'bloqueado')::boolean, true) then return jsonb_build_object('canal', 'central'); end if;
  if coalesce((pts_hml.cfg('d3_direto')->>'ativo')::boolean, false) is not true or to_regprocedure('pts_hml.d3_chave_ativa(text)') is null then
    return jsonb_build_object('canal', null, 'motivo', 'D3 bloqueado na Central e canal direto Ed25519 desligado ou ausente (decisão do Renato)'); end if;
  execute 'select (pts_hml.d3_chave_ativa($1)).chave_id' into k using pts_hml.cfg('d3_direto')->>'emissor';
  if k is null then return jsonb_build_object('canal', null, 'motivo', 'D3 bloqueado na Central e canal direto Ed25519 sem chave ativa'); end if;
  return jsonb_build_object('canal', 'segregado');
end $$;
-- ordem que venceu na fila sem ninguém receber não gastou nada (C-4, CJ-09)
create or replace function pts_hml.d4_co_conta(o pts_hml.ordens) returns boolean language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select not (o.estado = 'pendente' and coalesce(o.expira_em, now() + interval '1 day') <= now() and not exists (select 1 from pts_hml.ordem_atividade a where a.ordem = o.id and a.fase = 'recebida')) $$;
-- a última ordem de auditoria desta demanda, se terminou sem resolver: concluída sem parecer válido, cancelada ou recusada (N-3).
-- 'liberada' = há assinatura do Renato gravada depois que ela terminou. Uma assinatura libera uma auditoria: se a nova também cair, precisa de outra.
create or replace function pts_hml.d4_co_auditoria_perdida(p_demanda text) returns jsonb language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select case when p_demanda ~ '-AUD\d$' and (u.estado in ('cancelada','recusada') or (u.estado = 'concluida' and not (pts_hml.d4_co_parecer(u.ordem_id)->>'valido')::boolean)) then
      jsonb_build_object('ordem', u.ordem_id, 'motivo', case u.estado when 'concluida' then 'sem parecer válido: ' || (pts_hml.d4_co_parecer(u.ordem_id)->>'motivo') else u.estado end,
        'liberada', exists (select 1 from pts_hml.d4_co_assinaturas z where z.proposta = u.proposta and z.em > coalesce((select max(a.em) from pts_hml.ordem_atividade a where a.ordem = u.id and a.fase in ('conclusao','cancelada')), u.atualizada_em))) end
    from (select o.id, o.ordem_id, o.estado, o.atualizada_em, c.proposta from pts_hml.d4_co_ordens c join pts_hml.ordens o on o.ordem_id = c.codigo where c.demanda = p_demanda order by o.id desc limit 1) u $$;

-- a ordem que esta demanda pode gerar agora, calculada só do banco: destino, tipo, tarefa e texto. 'erro' = ainda não pode.
create or replace function pts_hml.d4_co_esperada(p_demanda text) returns jsonb language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare m text[]; it pts_hml.d4_co_itens; pr pts_hml.d4_co_propostas; i jsonb; n int; ant text; det text; lin text[]; pe jsonb; per jsonb; cod text; txt text; ruim text;
begin
  m := regexp_match(p_demanda, '^(PRP-[0-9]{8}-[0-9A-F]{8}-[1-5])(?:-(AUD|COR)([1-9]))?$');
  select * into it from pts_hml.d4_co_itens where demanda = m[1];
  if it.demanda is null then return jsonb_build_object('erro', 'demanda fora de proposta ligada'); end if;
  select * into pr from pts_hml.d4_co_propostas where codigo = it.proposta;
  select x into i from jsonb_array_elements(pr.itens) x where (x->>'n')::int = it.n;
  if m[2] is distinct from 'AUD' then   -- interrompida não volta sozinha (a auditoria tem a regra dela, mais abaixo)
    select o.ordem_id, o.estado into cod, det from pts_hml.d4_co_ordens c join pts_hml.ordens o on o.ordem_id = c.codigo where c.demanda = p_demanda order by o.id desc limit 1;
    if det = 'cancelada' then return jsonb_build_object('erro', 'a ordem ' || cod || ' foi interrompida. Para refazer, peça outra proposta à Joana'); end if;
    cod := null; det := null;
  end if;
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
    select c.codigo into ant from pts_hml.d4_co_ordens c join pts_hml.ordens o on o.ordem_id = c.codigo where c.demanda = p_demanda and o.estado = 'concluida' and (pts_hml.d4_co_parecer(c.codigo)->>'valido')::boolean limit 1;
    if ant is not null then return jsonb_build_object('erro', 'esta entrega já foi auditada em ' || ant); end if;
    per := pts_hml.d4_co_auditoria_perdida(p_demanda);
    if per is not null and not (per->>'liberada')::boolean then
      return jsonb_build_object('erro', 'auditoria ' || (per->>'ordem') || ' ' || (per->>'motivo') || '. A entrega continua registrada; outra auditoria exige nova assinatura do Renato (complemento ou nova autorização)'); end if;
    txt := '[finalidade: auditoria-' || n || '] Auditoria ' || n || ' de ' || (i->>'titulo') || E'\nAUDITAR ENTREGA: repo=' || lin[1] || ' ramo=' || lin[2] || ' commit=' || lin[3] || ' execucao=' || cod
        || E'\nO que foi pedido:\n' || (i->>'instrucao')
        || E'\n\nConclua com a linha: PARECER: APROVADO|CORRIGIR ordem=<esta ordem> commit=' || lin[3] || ' parecer=<dono/nome>@<commit>/<caminho> sha256=<do parecer>';
    ruim := pts_hml.d4_co_invisivel(txt);   -- ramo e repositório vêm da entrega, não do Renato
    if ruim is not null then return jsonb_build_object('erro', 'a linha ENTREGA traz ' || ruim); end if;
    return jsonb_build_object('proposta', pr.codigo, 'para', 'desenvolvedor-3', 'tipo', 'auditar', 'tarefa', it.tarefa, 'finalidade', 'auditoria-' || n, 'texto', txt);
  end if;
  select o.ordem_id into cod from pts_hml.d4_co_ordens c join pts_hml.ordens o on o.ordem_id = c.codigo where c.demanda = it.demanda || '-AUD' || n and o.estado = 'concluida' order by o.id desc limit 1;
  pe := case when cod is not null then pts_hml.d4_co_parecer(cod) end;
  if pe->>'veredito' is distinct from 'CORRIGIR' then return jsonb_build_object('erro', 'sem parecer CORRIGIR do D3 para esta rodada' || coalesce(': ' || (pe->>'motivo'), '')); end if;
  txt := '[finalidade: correcao-' || n || '] Correção ' || n || ' de ' || (i->>'titulo') || E'\nCorrija o que o D3 apontou no parecer ' || (pe->>'parecer') || ' (sha256 ' || (pe->>'sha256') || '), ordem ' || cod || ', sobre o commit ' || (pe->>'commit')
      || E'\nPedido original:\n' || (i->>'instrucao') || E'\n\nProposta ' || pr.codigo || ' (item ' || it.n || '), autorizada pelo Renato por passkey.';
  ruim := pts_hml.d4_co_invisivel(txt);
  if ruim is not null then return jsonb_build_object('erro', 'o parecer traz ' || ruim); end if;
  return jsonb_build_object('proposta', pr.codigo, 'para', i->>'para', 'tipo', 'executar', 'tarefa', it.tarefa, 'finalidade', 'correcao-' || n, 'texto', txt);
end $$;

-- a autorização vale AGORA? (null = vale) Estado, conteúdo assinado, validade e, em demanda visual, a aprovação do conteúdo (C-7)
create or replace function pts_hml.d4_co_vigencia(pr pts_hml.d4_co_propostas) returns text language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare l jsonb; pd estudio_joana.pedidos; x jsonb;
begin
  if pr.codigo is null then return 'proposta inexistente'; end if;
  if pr.estado <> 'autorizada' then return 'proposta ' || pr.estado || ': sem autorização vigente do Renato'; end if;
  if pr.autorizada_ate <= now() then return 'a autorização venceu: o Renato precisa assinar de novo'; end if;   -- F-4: recusa antes da conta da passkey. Só recusa: quem não venceu passa por ela
  l := pts_hml.d4_co_limites(pr);
  if l ? 'erro' then return l->>'erro'; end if;
  if least(pr.autorizada_ate, (l->>'ate')::timestamptz) <= now() then return 'a autorização venceu: o Renato precisa assinar de novo'; end if;
  select * into pd from estudio_joana.pedidos where protocolo = pr.protocolo;
  if pd.demanda_visual is not null or pr.hash_conteudo is not null then
    x := estudio_joana.guarda_maestro_visual(pr.projeto, pd.revisao_visual, pd.demanda_visual, pr.hash_conteudo);
    if not coalesce((x->>'ok')::boolean, false) then return 'aprovação visual: ' || coalesce(x->>'erro', 'não confere'); end if;
  end if;
  return null;
end $$;

-- F-4 (parecer D3 0f007b9): a rodada só olha o que ainda pode mudar: autorização em vigor, ou assinatura, suspensão, ligação ou andamento de
-- ordem nos últimos 30 dias. O resto fica guardado e visível na conversa; assinar de novo ou qualquer andamento o traz de volta.
create or replace function pts_hml.d4_co_recente(p_codigo text) returns boolean language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select coalesce((select pr.autorizada_ate > now() or pr.ligada_em > now() - interval '30 days' from pts_hml.d4_co_propostas pr where pr.codigo = p_codigo), false)
      or exists (select 1 from pts_hml.d4_co_assinaturas z where z.proposta = p_codigo and z.em > now() - interval '30 days')
      or exists (select 1 from pts_hml.d4_co_suspensoes u where u.proposta = p_codigo and u.em > now() - interval '30 days')
      or exists (select 1 from pts_hml.d4_co_ordens c join pts_hml.ordens o on o.ordem_id = c.codigo where c.proposta = p_codigo
                  and (c.em > now() - interval '30 days' or o.atualizada_em > now() - interval '30 days' or exists (select 1 from pts_hml.ordem_atividade a where a.ordem = o.id and a.em > now() - interval '30 days'))) $$;

-- C-3 e C-4: o que já foi usado da autorização vigente e o que está reservado, item por item. Item ainda não iniciado reserva a execução e a
-- auditoria dela; entrega (feita ou a caminho) reserva a PRIMEIRA auditoria. Auditoria a repetir (sem parecer válido, cancelada) fica à parte:
-- não tira a reserva de outro item (N-4). Correção só sai do que sobra das duas. p_demanda = a que pede agora (fora da reserva).
create or replace function pts_hml.d4_co_saldo(pr pts_hml.d4_co_propostas, p_demanda text default null) returns jsonb language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare l jsonb := pts_hml.d4_co_limites(pr); desde timestamptz := (l->>'desde')::timestamptz; usadas int := 0; res jsonb := '[]'::jsonb; rep jsonb := '[]'::jsonb; gasto numeric; prev numeric := 0; prep numeric := 0; c3 numeric; r record; base text; aud text; i jsonb;
begin
  c3 := case when pts_hml.d4_co_canal_d3()->>'canal' = 'central' then pts_hml.d4_co_custo('desenvolvedor-3') else 0 end;   -- canal segregado não aciona: sem custo de acionamento
  select coalesce(sum(custo_brl), 0) into gasto from pts_hml.d4_co_custos where proposta = pr.codigo and em >= desde;
  for r in select c.demanda, c.em, o.ordem_id, o.para, o.tipo, o.estado, (select a.detalhe from pts_hml.ordem_atividade a where a.ordem = o.id and a.fase = 'conclusao' order by a.id desc limit 1) det
             from pts_hml.d4_co_ordens c join pts_hml.ordens o on o.ordem_id = c.codigo where c.proposta = pr.codigo and pts_hml.d4_co_conta(o) loop
    if r.em >= desde then usadas := usadas + 1; end if;
    if r.demanda is distinct from p_demanda and r.estado = 'pendente' and not exists (select 1 from pts_hml.d4_co_custos k where k.codigo = r.ordem_id) then   -- emitida e ainda não acionada
      prev := prev + case when r.para = 'desenvolvedor-3' then c3 else pts_hml.d4_co_custo(r.para) end; end if;
    if r.tipo <> 'executar' or r.estado in ('cancelada','recusada') or (r.estado = 'concluida' and coalesce(r.det, '') !~ '(?n)^[ \t]*ENTREGA:') then continue; end if;
    base := substring(r.demanda from '^PRP-\d{8}-[0-9A-F]{8}-\d'); aud := base || '-AUD' || (1 + coalesce(substring(r.demanda from '-COR(\d)$')::int, 0));
    if aud is not distinct from p_demanda or res ? aud or rep ? aud then continue; end if;
    if pts_hml.d4_co_auditoria_perdida(aud) is not null then rep := rep || to_jsonb(aud); prep := prep + c3;
    elsif not exists (select 1 from pts_hml.d4_co_ordens c2 join pts_hml.ordens o2 on o2.ordem_id = c2.codigo where c2.demanda = aud and pts_hml.d4_co_conta(o2)) then res := res || to_jsonb(aud); prev := prev + c3; end if;
  end loop;
  for i in select value from jsonb_array_elements(pr.itens) loop
    base := pr.codigo || '-' || (i->>'n');
    if base is distinct from p_demanda and not exists (select 1 from pts_hml.d4_co_ordens c join pts_hml.ordens o on o.ordem_id = c.codigo where c.demanda = base and pts_hml.d4_co_conta(o)) then
      res := res || to_jsonb(base); prev := prev + pts_hml.d4_co_custo(i->>'para');
      if i->>'tipo' = 'executar' then res := res || to_jsonb(base || '-AUD1'); prev := prev + c3; end if; end if;
  end loop;
  return l || jsonb_build_object('usadas', usadas, 'reservadas', jsonb_array_length(res), 'reservas', res, 'a_repetir', rep, 'custo_usado_brl', gasto, 'custo_reservado_brl', prev, 'custo_a_repetir_brl', prep, 'custo_auditoria_brl', c3);
end $$;

-- por que esta demanda NÃO pode gerar (ou, p_acionar, acionar) uma ordem agora (null = pode)
create or replace function pts_hml.d4_co_bloqueio(p_proposta text, p_demanda text, p_para text, p_acionar boolean default false) returns text language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare pr pts_hml.d4_co_propostas; s jsonb; m text; aud boolean := p_demanda ~ '-AUD\d$'; repete boolean; ex boolean; c numeric; livres int; guardadas int; falta numeric; minimo int;
begin
  select * into pr from pts_hml.d4_co_propostas where codigo = p_proposta;
  m := pts_hml.d4_co_vigencia(pr);
  if m is not null then return m; end if;
  m := pts_hml.d4_ac_credencial(p_para);   -- R1-A: vale para emitir e para acionar, pela Central e pelo canal segregado
  if m is not null then return m; end if;
  -- CX-3: pela Central, a guarda do despertar do D3 (D1) só o acorda com validade mínima. Sem ela, a ordem sairia para ficar parada até vencer
  if p_para = 'desenvolvedor-3' and not p_acionar and pts_hml.d4_co_canal_d3()->>'canal' = 'central' and to_regprocedure('pts_hml._d3_despertar_recusa(bigint)') is not null then
    minimo := coalesce((pts_hml.cfg('d3_despertar')->>'validade_min')::int, 60) + 5;
    if pr.autorizada_ate < now() + make_interval(mins => minimo) then return 'a auditoria do D3 precisa de pelo menos ' || minimo || ' min de autorização: o Renato pode assinar um complemento de horas'; end if; end if;
  s := pts_hml.d4_co_saldo(pr, p_demanda);
  ex := not aud and (p_demanda ~ '-COR\d$' or exists (select 1 from jsonb_array_elements(pr.itens) i where pr.codigo || '-' || (i->>'n') = p_demanda and i->>'tipo' = 'executar'));
  -- a primeira auditoria de uma entrega usa a própria reserva. A repetida não tem reserva: só usa o que sobra depois da reserva dos outros itens
  repete := aud and exists (select 1 from pts_hml.d4_co_ordens k join pts_hml.ordens o on o.ordem_id = k.codigo where k.demanda = p_demanda and o.estado in ('concluida','cancelada','recusada'));
  if not p_acionar then
    livres := (s->>'ordens')::int - (s->>'usadas')::int;
    if livres < 1 then return 'teto de ' || (s->>'ordens') || ' ordens da autorização atingido: o Renato pode assinar um complemento'; end if;
    guardadas := case when aud and not repete then 0 when repete then (s->>'reservadas')::int else (s->>'reservadas')::int + jsonb_array_length(s->'a_repetir') end;
    if livres < (case when ex then 2 else 1 end) + guardadas then
      return 'teto de ' || (s->>'ordens') || ' ordens: as ' || livres || ' que restam estão reservadas para execuções e auditorias já autorizadas; o Renato pode assinar um complemento de ordens'; end if;
  end if;
  c := case when aud then (s->>'custo_auditoria_brl')::numeric else pts_hml.d4_co_custo(p_para) end;
  if c is null then return 'agente sem política de custo na Central'; end if;
  falta := (s->>'custo_usado_brl')::numeric + c + case when aud and not repete then 0 when repete then (s->>'custo_reservado_brl')::numeric
    else (s->>'custo_reservado_brl')::numeric + (s->>'custo_a_repetir_brl')::numeric + case when ex and not p_acionar then (s->>'custo_auditoria_brl')::numeric else 0 end end;
  if falta > (s->>'custo_max_brl')::numeric then return 'custo máximo autorizado (R$ ' || to_char((s->>'custo_max_brl')::numeric, 'FM999990.00') || ') seria ultrapassado: o Renato pode assinar um complemento'; end if;
  return null;
end $$;

-- N-5: o que já saiu e ainda não terminou. Suspender não recolhe: quem tem a ordem ainda pode receber e concluir
create or replace function pts_hml.d4_co_em_aberto(p_codigo text) returns jsonb language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('codigo', o.ordem_id, 'para', o.para, 'tipo', o.tipo, 'estado', o.estado, 'titulo', v.i->>'titulo', 'recebida', o.estado not in ('pendente','acionada')) order by o.id), '[]'::jsonb)
    from pts_hml.d4_co_ordens c join pts_hml.ordens o on o.ordem_id = c.codigo join pts_hml.d4_co_propostas y on y.codigo = c.proposta
    left join lateral (select x i from jsonb_array_elements(y.itens) x where c.demanda ~ ('^' || y.codigo || '-' || (x->>'n') || '(-|$)')) v on true
   where c.proposta = p_codigo and o.estado not in ('concluida','cancelada','recusada') and (o.estado <> 'pendente' or coalesce(o.expira_em, now() + interval '1 day') > now()) $$;
create or replace function pts_hml.d4_co_aviso_aberto(p_codigo text) returns text language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select coalesce((select ' Auditoria já emitida e ainda com o D3: ' || string_agg((x->>'codigo') || ' de "' || (x->>'titulo') || '" (' || case when (x->>'recebida')::boolean then 'já recebida por ele' else 'ainda não recebida' end || ')', '; ')
        || '. O D3 ainda pode receber e concluir; o parecer fica registrado, mas nenhuma correção sai com a proposta suspensa. Para impedir, interrompa a ordem.' from jsonb_array_elements(e.j) x where x->>'tipo' = 'auditar'), '')
      || coalesce((select ' Já com desenvolvedores: ' || string_agg((x->>'codigo') || ' de "' || (x->>'titulo') || '" com ' || pts_hml.d4_co_apelido(x->>'para') || case when (x->>'recebida')::boolean then ' (em andamento)' else ' (ainda não recebida)' end, '; ')
        || '. Só param se você interromper a ordem.' from jsonb_array_elements(e.j) x where x->>'tipo' <> 'auditar'), '') from (select pts_hml.d4_co_em_aberto(p_codigo) j) e $$;

-- o motivo de uma ordem de cancelamento: a última linha do texto da tela, ou o texto inteiro quando veio de outra porta
create or replace function pts_hml.d4_co_motivo(p text) returns text language sql immutable as $$ select coalesce(substring(p from '^Interromper a ordem ORD-[^\n]*\nMotivo: (.*)$'), p) $$;

-- 1ª trava: vale para toda rota que ligue uma ordem a uma demanda de proposta (inclusive pts_d4_acionamento direto)
create or replace function pts_hml.d4_co_guarda_emissao() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare e jsonb; o pts_hml.ordens; m text; pr pts_hml.d4_co_propostas;
begin
  if new.id !~ '^PRP-' then return new; end if;
  if new.codigo is null or (tg_op = 'UPDATE' and new.codigo is not distinct from old.codigo) then return new; end if;
  e := pts_hml.d4_co_esperada(new.id);
  if e ? 'erro' then raise exception 'coordenação: %', e->>'erro' using errcode = 'D4C01'; end if;
  select * into pr from pts_hml.d4_co_propostas where codigo = e->>'proposta' for update;   -- duas emissões da mesma proposta: uma por vez
  m := case when not pts_hml.d4_co_ligado() then 'coordenação desligada' else pts_hml.d4_co_bloqueio(pr.codigo, new.id, e->>'para') end;
  if m is not null then raise exception 'coordenação: %', m using errcode = 'D4C01'; end if;
  if exists (select 1 from pts_hml.d4_co_ordens k join pts_hml.ordens v on v.ordem_id = k.codigo where k.demanda = new.id and v.ordem_id <> new.codigo and v.estado not in ('concluida','cancelada','recusada') and pts_hml.d4_co_conta(v)) then
    raise exception 'coordenação: a demanda % já tem ordem em aberto', new.id using errcode = 'D4C01'; end if;
  select * into o from pts_hml.ordens where ordem_id = new.codigo;
  if o.para is distinct from e->>'para' or o.tipo is distinct from e->>'tipo' or o.tarefa is distinct from e->>'tarefa' or o.texto is distinct from e->>'texto' then
    raise exception 'coordenação: a ordem não é a que o Renato autorizou (destino, tipo, tarefa ou texto)' using errcode = 'D4C01'; end if;
  if o.expira_em > least(pr.autorizada_ate, (pts_hml.d4_co_limites(pr)->>'ate')::timestamptz) then raise exception 'coordenação: a ordem passaria da validade autorizada' using errcode = 'D4C01'; end if;
  insert into pts_hml.d4_co_ordens (codigo, proposta, demanda, para, custo_brl) values (new.codigo, pr.codigo, new.id, o.para, pts_hml.d4_co_custo(o.para));
  return new;
end $$;
drop trigger if exists d4_co_guarda_emissao on pts_hml.d4_ac_demandas;
create trigger d4_co_guarda_emissao before insert or update of codigo on pts_hml.d4_ac_demandas for each row execute function pts_hml.d4_co_guarda_emissao();

-- 2ª trava: cada acionamento, por qualquer rota, confere de novo autorização, conteúdo assinado, aprovação visual e custo (C-3, C-7).
-- C-6: coordenação desligada não inicia nada, mas o que já tinha sido acionado pode ser recuperado (mesma ordem, autorização ainda válida).
create or replace function pts_hml.d4_co_guarda_acionamento() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare pr pts_hml.d4_co_propostas; c record; m text;
begin
  select k.codigo, k.proposta, k.demanda, k.para into c from pts_hml.ordens o join pts_hml.d4_co_ordens k on k.codigo = o.ordem_id where o.id = new.ordem;
  if c.codigo is null then return new; end if;
  select * into pr from pts_hml.d4_co_propostas where codigo = c.proposta for update;   -- dois acionamentos da mesma proposta somam o custo um de cada vez
  m := case when c.para = 'desenvolvedor-3' and pts_hml.d4_co_canal_d3()->>'canal' is distinct from 'central' then 'D3 bloqueado na Central: só pelo canal segregado'
            when not pts_hml.d4_co_ligado() and not exists (select 1 from pts_hml.acionamentos_central a where a.ordem = new.ordem) then 'coordenação desligada'
            else pts_hml.d4_co_bloqueio(pr.codigo, c.demanda, c.para, true) end;
  if m is not null then raise exception 'central: coordenação: acionamento recusado (%: %)', pr.codigo, m using errcode = 'D4C01'; end if;   -- 'central: ' é o prefixo que o ciclo da Edge reconhece como espera; sem ele, uma recusa derrubava a rodada do ciclo
  insert into pts_hml.d4_co_custos (acionamento, codigo, proposta, custo_brl) values (new.id, c.codigo, pr.codigo, pts_hml.d4_co_custo(c.para));
  return new;
end $$;
drop trigger if exists d4_co_guarda_acionamento on pts_hml.acionamentos_central;
create trigger d4_co_guarda_acionamento before insert on pts_hml.acionamentos_central for each row execute function pts_hml.d4_co_guarda_acionamento();

-- por que D1–D3 não podem ser acionados agora (null = podem). D4–D8 continuam com pts_hml.d4_ac_bloqueio. Só leitura: nada vira impedimento.
create or replace function pts_hml.d4_co_espera_central(p_agente text, p_tarefa text) returns text language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare s jsonb; j pts_hml.janelas; c pts_hml.canais; m text := pts_hml.d4_ac_credencial(p_agente);
begin
  if m is not null then return m; end if;   -- R1-A
  if p_agente = 'desenvolvedor-3' and pts_hml.d4_co_canal_d3()->>'canal' = 'segregado' then return 'canal segregado: a auditoria está emitida e espera a rotina do D3 (Ed25519); a Central não o aciona'; end if;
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

-- o rastro da proposta: cada autorização, complemento e suspensão, na ordem, com a hora do servidor
create or replace function pts_hml.d4_co_atos(p_codigo text) returns jsonb language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('ato', q.ato, 'tipo', q.tipo, 'em', q.em, 'motivo', q.motivo) order by q.ato), '[]'::jsonb)
    from (select ato, tipo, em, null::text motivo from pts_hml.d4_co_assinaturas where proposta = p_codigo union all select ato, 'suspender', em, motivo from pts_hml.d4_co_suspensoes where proposta = p_codigo) q $$;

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
    pr.resumo := regexp_replace(btrim(pts_hml.d4_co_limpo(p->>'resumo')), '\s+', ' ', 'g');
    if length(pr.resumo) not between 5 and 500 then return jsonb_build_object('status',422,'erro','resumo de 5 a 500 caracteres'); end if;
    for i in select value from jsonb_array_elements(p->'itens') loop
      n := n + 1;
      if jsonb_typeof(i) <> 'object' then return jsonb_build_object('status',422,'erro','item ' || n || ' fora do formato'); end if;
      if exists (select 1 from jsonb_object_keys(i) k where k not in ('para','titulo','instrucao','tipo','prioridade')) then return jsonb_build_object('status',422,'erro','item ' || n || ': campos não aceitos'); end if;
      if i->>'para' = 'desenvolvedor-3' then return jsonb_build_object('status',422,'erro','item ' || n || ': o D3 audita toda entrega; não recebe execução'); end if;
      if coalesce(i->>'para','') !~ '^(dev1-claude|desenvolvedor-[245678])$' then return jsonb_build_object('status',422,'erro','item ' || n || ': destino desconhecido'); end if;
      if coalesce(i->>'tipo','executar') not in ('executar','revisar') then return jsonb_build_object('status',422,'erro','item ' || n || ': tipo executar ou revisar'); end if;
      if coalesce(i->>'prioridade','3') !~ '^[1-5]$' then return jsonb_build_object('status',422,'erro','item ' || n || ': prioridade de 1 a 5'); end if;
      m := regexp_replace(btrim(pts_hml.d4_co_limpo(i->>'titulo')), '\s+', ' ', 'g');
      if length(m) not between 5 and 160 then return jsonb_build_object('status',422,'erro','item ' || n || ': título de 5 a 160 caracteres'); end if;
      i := i || jsonb_build_object('n', n, 'titulo', m, 'instrucao', btrim(pts_hml.d4_co_limpo(i->>'instrucao'), E' \n\t'), 'tipo', coalesce(i->>'tipo','executar'), 'prioridade', coalesce(i->>'prioridade','3')::int);
      if length(i->>'instrucao') not between 20 and 2500 then return jsonb_build_object('status',422,'erro','item ' || n || ': instrução de 20 a 2500 caracteres'); end if;
      m := pts_hml.d4_co_invisivel((i->>'titulo') || E'\n' || (i->>'instrucao'));
      if m is not null then return jsonb_build_object('status',422,'erro','item ' || n || ': ' || m); end if;
      -- marcas que os leitores do ciclo entendem e a finalidade não entram no texto que vai à ordem
      if (i->>'titulo') || E'\n' || (i->>'instrucao') ~* '(ENTREGA\s*:|PARECER\s*:|JANELA/|COORDENA|\[\s*finalidade)' then
        return jsonb_build_object('status',422,'erro','item ' || n || ': o texto traz marca reservada (ENTREGA:, PARECER:, JANELA/, COORDENA, finalidade)'); end if;
      its := its || i;
    end loop;
    m := pts_hml.d4_co_invisivel(pr.resumo);
    if m is not null then return jsonb_build_object('status',422,'erro','resumo: ' || m); end if;
    if coalesce(p->>'teto_ordens', '1') !~ '^[0-9]{1,2}$' or coalesce(p->>'validade_h', '8') !~ '^[0-9]{1,2}$' then return jsonb_build_object('status',422,'erro','teto_ordens e validade_h são números'); end if;
    pr.teto_ordens := coalesce((p->>'teto_ordens')::int, (select sum(case v->>'tipo' when 'executar' then 4 else 1 end)::int from jsonb_array_elements(its) v));   -- execução, auditoria e uma correção auditada
    pr.validade_h := coalesce((p->>'validade_h')::int, 8);
    n := (select sum(case v->>'tipo' when 'executar' then 2 else 1 end)::int from jsonb_array_elements(its) v);   -- C-4: toda execução leva a sua auditoria
    if pr.teto_ordens not between n and 30 or pr.validade_h not between 1 and 24 then return jsonb_build_object('status',422,'erro','teto_ordens de ' || n || ' (execução e auditoria de cada item) a 30; validade_h de 1 a 24'); end if;
    select max(pts_hml.d4_co_custo(a)) into custo from (select v->>'para' a from jsonb_array_elements(its) v union select 'desenvolvedor-3') z;
    pr.custo_max_brl := pr.teto_ordens * coalesce(custo, 0);
    perform pg_advisory_xact_lock(hashtext('d4-coordenacao:' || pd.protocolo));
    pr.protocolo := pd.protocolo; pr.seq_origem := (p->>'seq')::bigint; pr.projeto := pd.projeto; pr.demanda := pd.demanda; pr.itens := its; pr.hash_conteudo := p->>'hash_conteudo'; pr.proposta_por := t;
    -- o código sai do conteúdo: a mesma proposta repetida é a mesma linha. A que venceu sem assinatura dá lugar a outra, com código novo (CJ-11)
    m := pd.protocolo || '|' || pr.seq_origem || '|' || pr.resumo || '|' || its::text || '|' || pr.teto_ordens || '|' || pr.custo_max_brl || '|' || pr.validade_h || '|' || coalesce(pr.hash_conteudo,'');
    n := 0;
    loop
      sha := estudio_joana._sha(m || case when n > 0 then '|renovada ' || n else '' end);
      select * into ev from pts_hml.d4_co_propostas where protocolo = pd.protocolo and right(codigo, 8) = upper(left(sha, 8));
      exit when not found;
      if ev.estado = 'proposta' and ev.vence_em <= now() then update pts_hml.d4_co_propostas set estado = 'substituida', motivo = 'venceu sem assinatura' where codigo = ev.codigo;
      elsif not (ev.estado = 'substituida' and ev.motivo = 'venceu sem assinatura') then
        return jsonb_build_object('status',200,'ja_existia',true,'proposta',ev.codigo,'estado',ev.estado,'texto',ev.texto,'texto_sha256',ev.texto_sha256); end if;
      n := n + 1;
    end loop;
    if exists (select 1 from pts_hml.d4_co_propostas where protocolo = pd.protocolo and seq_origem > pr.seq_origem) then
      return jsonb_build_object('status',409,'erro','já há proposta para uma mensagem mais nova desta conversa'); end if;
    pr.codigo := 'PRP-' || to_char(now() at time zone 'America/Bahia', 'YYYYMMDD') || '-' || upper(left(sha, 8));
    pr.texto := pts_hml.d4_co_texto(pr); pr.texto_sha256 := estudio_joana._sha(pr.texto);
    update pts_hml.d4_co_propostas set estado = 'substituida', motivo = 'nova proposta ' || pr.codigo where protocolo = pd.protocolo and estado = 'proposta';
    insert into pts_hml.d4_co_propostas (codigo, protocolo, seq_origem, projeto, demanda, itens, resumo, teto_ordens, custo_max_brl, validade_h, hash_conteudo, texto, texto_sha256, proposta_por, vence_em)
      values (pr.codigo, pr.protocolo, pr.seq_origem, pr.projeto, pr.demanda, pr.itens, pr.resumo, pr.teto_ordens, pr.custo_max_brl, pr.validade_h, pr.hash_conteudo, pr.texto, pr.texto_sha256, pr.proposta_por, now() + interval '24 hours');
    return jsonb_build_object('status',201,'ja_existia',false,'proposta',pr.codigo,'estado','proposta','texto',pr.texto,'texto_sha256',pr.texto_sha256,'aviso','só vira tarefa e ordem depois que o Renato assinar no Estúdio');

  -- ---------- tela do Estúdio ----------
  elsif op in ('ver','autorizar','complementar','recusar','suspender','interromper') then
    if coalesce(p->>'pessoa','') !~ '^[0-9a-f-]{36}$' then return jsonb_build_object('status',401,'erro','login obrigatório'); end if;
    select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
    if pd.protocolo is null then return jsonb_build_object('status',404,'erro','protocolo inexistente'); end if;
    -- lê e suspende: quem abriu a conversa ou quem decide no projeto. Autoriza e recusa: só quem decide (e a passkey é a do Renato)
    x := estudio_joana._membro(pd.projeto, (p->>'pessoa')::uuid, case when op in ('ver','suspender') and pd.solicitante::text = p->>'pessoa' then 'ver' else 'decidir' end);
    if x is not null then return x; end if;
    if op = 'ver' then return public.pts_d4_coordenacao('acompanhar', jsonb_build_object('protocolo', pd.protocolo)); end if;
    if op = 'interromper' then return pts_hml.d4_co_interromper(pd.protocolo, p); end if;   -- antes de travar a proposta: a trava do agente vem primeiro
    select * into pr from pts_hml.d4_co_propostas where codigo = p->>'proposta' and protocolo = pd.protocolo for update;
    if pr.codigo is null then return jsonb_build_object('status',404,'erro','proposta inexistente nesta conversa'); end if;
    if pr.estado = 'autorizada' and pts_hml.d4_co_suspensa(pr.codigo) then pr.estado := 'suspensa'; end if;   -- vale o registro, não a coluna
    if op in ('recusar','suspender') then   -- parar nunca exige assinatura; voltar exige
      if length(btrim(coalesce(p->>'motivo',''))) not between 3 and 500 then return jsonb_build_object('status',422,'erro','diga o motivo (3 a 500 caracteres)'); end if;
      m := case op when 'recusar' then 'recusada' else 'suspensa' end;
      if pr.estado = m then return jsonb_build_object('status',200,'ja_existia',true,'estado',m); end if;
      if pr.estado <> (case op when 'recusar' then 'proposta' else 'autorizada' end) then return jsonb_build_object('status',409,'erro','a proposta está ' || pr.estado); end if;
      if op = 'suspender' then insert into pts_hml.d4_co_suspensoes (proposta, ato, motivo, pessoa) values (pr.codigo, pts_hml.d4_co_ato(pr.codigo), btrim(p->>'motivo'), (p->>'pessoa')::uuid); end if;
      update pts_hml.d4_co_propostas set estado = m, motivo = btrim(p->>'motivo') where codigo = pr.codigo;
      return jsonb_build_object('status',200,'estado',m) || case when op = 'suspender' then jsonb_build_object('em_aberto', pts_hml.d4_co_em_aberto(pr.codigo), 'aviso', 'Nenhuma ordem nova será emitida ou acionada, e toda assinatura feita antes desta suspensão deixou de valer.' || pts_hml.d4_co_aviso_aberto(pr.codigo)) else '{}'::jsonb end;
    end if;
    if not pts_hml.d4_co_ligado() then return jsonb_build_object('status',423,'erro','coordenação desligada'); end if;
    if coalesce(p->>'conferida','') <> 'true' then return jsonb_build_object('status',403,'erro','assinatura não conferida pela rota'); end if;
    if exists (select 1 from pts_hml.d4_co_assinaturas where corpo = p->>'corpo' and proposta = pr.codigo) and pr.estado = 'autorizada' then return jsonb_build_object('status',200,'ja_existia',true,'estado',pr.estado,'autorizada_ate',pr.autorizada_ate); end if;
    if op = 'autorizar' then
      if pr.estado not in ('proposta','suspensa','autorizada') then return jsonb_build_object('status',409,'erro','a proposta está ' || pr.estado); end if;
      if pr.estado = 'autorizada' and pr.autorizada_ate > now() then return jsonb_build_object('status',409,'erro','a proposta já está autorizada; para mais saldo, assine um complemento'); end if;
      if pr.estado = 'proposta' and pr.vence_em <= now() then return jsonb_build_object('status',409,'erro','a proposta venceu: peça outra à Joana'); end if;
    else   -- C-4: mais ordens, custo ou prazo para a MESMA proposta em vigor, com os números no corpo assinado
      if pr.estado <> 'autorizada' or pr.autorizada_ate <= now() then return jsonb_build_object('status',409,'erro','complemento só para autorização em vigor; suspensa ou vencida pede nova autorização'); end if;
      if coalesce(p->>'mais_ordens','') !~ '^\d{1,2}$' or coalesce(p->>'mais_custo_brl','') !~ '^\d{1,6}\.\d\d$' or coalesce(p->>'horas','') !~ '^\d{1,2}$' then return jsonb_build_object('status',422,'erro','complemento: mais_ordens, mais_custo_brl (0.00) e horas'); end if;
      if (p->>'mais_ordens')::int > 30 or (p->>'horas')::int not between 1 and 24 or ((p->>'mais_ordens')::int = 0 and (p->>'mais_custo_brl')::numeric = 0) then return jsonb_build_object('status',422,'erro','complemento: até 30 ordens, de 1 a 24 h, e ao menos uma ordem ou custo a mais'); end if;
    end if;
    if coalesce(p->>'em','') !~ '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$' then return jsonb_build_object('status',422,'erro','em fora do formato'); end if;
    begin em := (p->>'em')::timestamptz; exception when others then return jsonb_build_object('status',422,'erro','em inválido'); end;
    if em not between now() - interval '10 minutes' and now() + interval '1 minute' then return jsonb_build_object('status',409,'erro',case when em > now() then 'o relógio do aparelho está adiantado: acerte a hora e assine de novo' else 'a assinatura não é de agora: assine de novo (confira a hora do aparelho)' end); end if;
    n := pts_hml.d4_co_ato(pr.codigo);
    if substring(p->>'corpo' from ' ato=(\d{1,3}) em=') is distinct from n::text then return jsonb_build_object('status',409,'erro','esta assinatura é anterior a uma suspensão ou a outra assinatura desta proposta: atualize a tela e assine de novo','ato',n); end if;
    if p->>'corpo' is distinct from (case op when 'autorizar' then pts_hml.d4_co_corpo(pr, p->>'em', n) else 'COORDENA/1 complementar ' || pr.codigo || ' ' || pr.protocolo || ' ' || pr.projeto || ' sha256:' || pr.texto_sha256
         || ' mais_ordens=' || (p->>'mais_ordens') || ' mais_custo_brl=' || (p->>'mais_custo_brl') || ' horas=' || (p->>'horas') || ' ato=' || n || ' em=' || (p->>'em') end) then return jsonb_build_object('status',409,'erro','a assinatura é de outro conteúdo'); end if;
    if not estudio_joana._assinatura_ligada(p->'assinatura', p->>'corpo') then return jsonb_build_object('status',403,'erro','a passkey assinou outro conteúdo'); end if;
    insert into pts_hml.d4_co_assinaturas (corpo, ato, tipo, proposta, assinatura, pessoa) values (p->>'corpo', n, op, pr.codigo, p->'assinatura', (p->>'pessoa')::uuid) on conflict do nothing;
    if not found then return jsonb_build_object('status',409,'erro','assinatura já usada: assine de novo'); end if;
    x := pts_hml.d4_co_limites(pr);
    if x ? 'erro' then raise exception 'coordenação: %', x->>'erro' using errcode = 'D4C01'; end if;   -- desfaz: o gravado não é o que foi assinado
    update pts_hml.d4_co_propostas set estado = 'autorizada', motivo = null, autorizada_em = case op when 'autorizar' then now() else autorizada_em end, autorizada_ate = (x->>'ate')::timestamptz where codigo = pr.codigo returning * into pr;
    return jsonb_build_object('status',201,'estado','autorizada','autorizada_ate',pr.autorizada_ate,'ordens',x->'ordens','custo_max_brl',x->'custo_max_brl');

  -- ---------- coordenador (servidor) ----------
  elsif op = 'autorizadas' then   -- tudo o que o texto assinado contém e todas as assinaturas, para o coordenador refazer as contas fora do banco (C-1)
    return coalesce((select jsonb_agg(jsonb_build_object('proposta', y.codigo, 'protocolo', y.protocolo, 'seq_origem', y.seq_origem, 'projeto', y.projeto, 'hash_conteudo', y.hash_conteudo, 'resumo', y.resumo, 'itens', y.itens,
        'ligada', y.ligada_em is not null, 'autorizada_ate', y.autorizada_ate, 'saldo', pts_hml.d4_co_saldo(y),
        'assinaturas', (select jsonb_agg(jsonb_build_object('ato', z.ato, 'tipo', z.tipo, 'corpo', z.corpo, 'assinatura', z.assinatura) order by z.ato) from pts_hml.d4_co_assinaturas z where z.proposta = y.codigo
            and z.ato >= (select max(u.ato) from pts_hml.d4_co_assinaturas u where u.proposta = y.codigo and u.tipo = 'autorizar')),
        'atos', pts_hml.d4_co_atos(y.codigo)) order by y.autorizada_em, y.codigo)
      from pts_hml.d4_co_propostas y where y.estado = 'autorizada' and y.autorizada_ate > now()), '[]'::jsonb);   -- F-4: vencida não gera nem aciona nada; não se confere de novo
  elsif op = 'ligar' then
    select * into pr from pts_hml.d4_co_propostas where codigo = p->>'proposta' for update;
    if pr.codigo is null then return jsonb_build_object('status',404,'erro','proposta inexistente'); end if;
    if pr.ligada_em is not null then return jsonb_build_object('status',200,'ja_existia',true); end if;
    m := case when not pts_hml.d4_co_ligado() then 'coordenação desligada' else pts_hml.d4_co_vigencia(pr) end;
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
  elsif op = 'canal_d3' then return pts_hml.d4_co_canal_d3();
  elsif op = 'presas' then   -- por que cada demanda não pode gerar ordem agora: fica fora da distribuição, sem tomar a vez de outra
    x := '{}'::jsonb;
    for t in select value from jsonb_array_elements_text(coalesce(p->'ids', '[]'::jsonb)) loop
      continue when exists (select 1 from pts_hml.d4_co_ordens c join pts_hml.ordens o4 on o4.ordem_id = c.codigo where c.demanda = t and o4.estado not in ('concluida','cancelada','recusada') and pts_hml.d4_co_conta(o4));   -- já tem ordem viva
      select * into pr from pts_hml.d4_co_propostas where codigo = substring(t from '^PRP-\d{8}-[0-9A-F]{8}');
      if pr.estado = 'autorizada' and pr.autorizada_ate <= now() and pts_hml.d4_co_ligado() then x := x || jsonb_build_object(t, pts_hml.d4_co_vigencia(pr)); continue; end if;   -- F-4: vencida, sem refazer a ordem esperada
      e := pts_hml.d4_co_esperada(t);
      m := case when not pts_hml.d4_co_ligado() then 'coordenação desligada' when e ? 'erro' then e->>'erro' else pts_hml.d4_co_bloqueio(e->>'proposta', t, e->>'para') end;
      if m is not null then x := x || jsonb_build_object(t, m); end if;
    end loop;
    return x;
  elsif op = 'a_conferir' then   -- ordens de proposta ainda na fila, com o texto, para o coordenador conferir antes de acionar
    return coalesce((select jsonb_object_agg(o5.ordem_id, jsonb_build_object('proposta', c.proposta, 'estado', (select case when y.estado = 'autorizada' and y.autorizada_ate <= now() then 'vencida' else y.estado end from pts_hml.d4_co_propostas y where y.codigo = c.proposta), 'demanda', c.demanda, 'para', o5.para, 'tipo', o5.tipo, 'tarefa', o5.tarefa, 'texto', o5.texto))
      from pts_hml.d4_co_ordens c join pts_hml.ordens o5 on o5.ordem_id = c.codigo where o5.estado = 'pendente'), '{}'::jsonb);
  elsif op = 'emitir' then
    e := pts_hml.d4_co_esperada(p->'demanda'->>'id');
    if e ? 'erro' then return jsonb_build_object('status',409,'erro',e->>'erro'); end if;
    m := case when not pts_hml.d4_co_ligado() then 'coordenação desligada' else pts_hml.d4_co_bloqueio(e->>'proposta', p->'demanda'->>'id', e->>'para') end;
    if m is not null then return jsonb_build_object('status',423,'erro',m); end if;
    x := jsonb_build_object('id', p->'demanda'->>'id', 'tarefa', e->>'tarefa', 'tipo', e->>'tipo', 'finalidade', e->>'finalidade');
    begin
      if e->>'para' ~ '^desenvolvedor-[4-8]$' then return public.pts_d4_acionamento('emitir', p || jsonb_build_object('demanda', x)); end if;
      if e->>'para' = 'desenvolvedor-3' then   -- bloqueado na Central: só emite se a rotina dele puder buscar pelo canal segregado; nada é desbloqueado nem acionado
        x := x || jsonb_build_object('canal', pts_hml.d4_co_canal_d3()->>'canal');
        if x->>'canal' is null then return jsonb_build_object('status',423,'erro',pts_hml.d4_co_canal_d3()->>'motivo'); end if;
      elsif coalesce((pts_hml._central_politica(e->>'para')->>'bloqueado')::boolean, true) then return jsonb_build_object('status',423,'erro',pts_hml.d4_co_apelido(e->>'para') || ' bloqueado na Central (decisão do Renato)'); end if;
      if q->>'classe' is distinct from 'hml_baixo_risco' then return jsonb_build_object('status',403,'erro','classe não automática'); end if;
      insert into pts_hml.d4_ac_demandas (id, dados) values (x->>'id', x - 'canal') on conflict (id) do nothing;
      select codigo into t from pts_hml.d4_ac_demandas where id = x->>'id' for update;
      if t is not null and not exists (select 1 from pts_hml.ordens where ordem_id = t and estado = 'pendente' and expira_em <= now())
         and not coalesce((pts_hml.d4_co_auditoria_perdida(x->>'id')->>'liberada')::boolean, false) then   -- vencida na fila, ou auditoria perdida com assinatura nova: pode sair outra
        return jsonb_build_object('status',409,'erro','a demanda já gerou a ordem ' || t, 'codigo', t); end if;
      r := public.pts_central_d4('emitir_unico', (p - 'demanda' - 'conhecidas') || jsonb_build_object('rotina','d4_coordenacao'));
      if (r->>'status')::int = 201 then update pts_hml.d4_ac_demandas set codigo = q->>'ordem_id', emitida_em = now(), para = q->>'para' where id = x->>'id'; end if;
      return r || case when x->>'canal' = 'segregado' then jsonb_build_object('acionar', false, 'canal', 'segregado') else '{}'::jsonb end;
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
  elsif op = 'conclusoes' then   -- D1–D3; do D3 só o parecer válido (d4_co_parecer): vinculado e recebido pelo canal Ed25519
    return coalesce((select jsonb_agg(jsonb_build_object('ordem', o6.ordem_id, 'para', o6.para, 'tarefa', o6.tarefa, 'finalidade', pts_hml.d4_finalidade(o6.texto, o6.tipo),
        'detalhe', (select a.detalhe from pts_hml.ordem_atividade a where a.ordem = o6.id and a.fase = 'conclusao' order by a.id desc limit 1)) order by o6.id)
      from pts_hml.d4_co_ordens c join pts_hml.ordens o6 on o6.ordem_id = c.codigo where o6.estado = 'concluida' and o6.para !~ '^desenvolvedor-[4-8]$'
       and case when not pts_hml.d4_co_recente(c.proposta) then false   -- F-4: antes da conta do parecer. O distribuidor aplica cada conclusão uma vez só
         else o6.para <> 'desenvolvedor-3' or (pts_hml.d4_co_parecer(o6.ordem_id)->>'valido')::boolean end), '[]'::jsonb);
  elsif op = 'anotar' then   -- por que cada demanda espera (substitui a anotação anterior)
    delete from pts_hml.d4_co_motivos;
    insert into pts_hml.d4_co_motivos (demanda, motivo) select k, left(v, 400) from jsonb_each_text(coalesce(p->'motivos','{}'::jsonb)) z(k, v) where k ~ '^PRP-' on conflict do nothing;
    return jsonb_build_object('status',200);

  elsif op = 'estados' then   -- C-8: quem registra os estados do PTS é o coordenador, por aqui. Sem a proposta C-8 aplicada pelo D1, não faz nada
    if to_regprocedure('pts_hml.d4_c8_registrar(text)') is null then return jsonb_build_object('status',200,'instalado',false,'tarefas','[]'::jsonb); end if;
    if p->>'tarefa' is null then return jsonb_build_object('status',200,'instalado',true,'tarefas', coalesce((select jsonb_agg(it.tarefa order by it.demanda) from pts_hml.d4_co_itens it join pts_hml.tarefas ta on ta.id = it.tarefa where ta.estado in ('atribuida','em_execucao','executada','em_teste')
        and exists (select 1 from pts_hml.d4_co_ordens c where c.proposta = it.proposta) and pts_hml.d4_co_recente(it.proposta)), '[]'::jsonb)); end if;   -- F-4: sem ordem não há fato a registrar
    if not pts_hml.d4_co_ligado() then return jsonb_build_object('status',423,'erro','coordenação desligada'); end if;
    execute 'select pts_hml.d4_c8_registrar($1)' into r using p->>'tarefa';
    return r;

  -- ---------- acompanhamento e avisos ----------
  elsif op = 'acompanhar' then
    return jsonb_build_object('status',200,'ligado',pts_hml.d4_co_ligado(),'canal_d3',pts_hml.d4_co_canal_d3(),'propostas', coalesce((select jsonb_agg(jsonb_build_object('proposta', y.codigo,
        'estado', case when y.estado = 'autorizada' and pts_hml.d4_co_suspensa(y.codigo) then 'suspensa' when y.estado = 'autorizada' and y.autorizada_ate <= now() then 'autorizacao_vencida' when y.estado = 'proposta' and y.vence_em <= now() then 'vencida' else y.estado end,
        'motivo', coalesce(y.motivo, case when y.estado = 'autorizada' then pts_hml.d4_co_vigencia(y) end), 'texto', y.texto, 'texto_sha256', y.texto_sha256, 'protocolo', y.protocolo, 'projeto', y.projeto,
        'teto_ordens', coalesce((sl.s->>'ordens')::int, y.teto_ordens), 'custo_max_brl', coalesce((sl.s->>'custo_max_brl')::numeric, y.custo_max_brl), 'validade_h', y.validade_h, 'criada_em', y.criada_em, 'vence_em', y.vence_em, 'autorizada_ate', y.autorizada_ate,
        'ordens_usadas', coalesce((sl.s->>'usadas')::int, 0), 'ordens_reservadas', coalesce((sl.s->>'reservadas')::int, 0), 'custo_usado_brl', coalesce((sl.s->>'custo_usado_brl')::numeric, 0), 'custo_reservado_brl', coalesce((sl.s->>'custo_reservado_brl')::numeric, 0),
        'ato', pts_hml.d4_co_ato(y.codigo), 'atos', pts_hml.d4_co_atos(y.codigo), 'em_aberto', pts_hml.d4_co_em_aberto(y.codigo), 'aviso', case when y.estado = 'suspensa' then nullif(btrim(pts_hml.d4_co_aviso_aberto(y.codigo)), '') end,
        'complementos', (select count(*) from pts_hml.d4_co_assinaturas z where z.proposta = y.codigo and z.tipo = 'complementar'),
        'itens', (select jsonb_agg(jsonb_build_object('n', (v->>'n')::int, 'para', v->>'para', 'titulo', v->>'titulo', 'tarefa', it.tarefa,
            'ordens', coalesce((select jsonb_agg(jsonb_build_object('codigo', o2.ordem_id, 'para', o2.para, 'tipo', o2.tipo, 'estado', o2.estado, 'finalidade', pts_hml.d4_finalidade(o2.texto, o2.tipo), 'atualizada_em', o2.atualizada_em,
                    'pode_interromper', o2.estado not in ('concluida','cancelada','recusada') and pts_hml.d4_co_conta(o2))
                  || case when o2.estado = 'cancelada' then jsonb_build_object('interrompida', (select jsonb_build_object('por', kc.emissor_ord, 'em', kc.criada_em, 'motivo', pts_hml.d4_co_motivo(kc.texto)) from pts_hml.ordens kc where kc.classe = 'cancelar' and kc.referencia = o2.ordem_id order by kc.id desc limit 1)) else '{}'::jsonb end
                  || case when o2.para = 'desenvolvedor-3' and o2.estado = 'concluida' then jsonb_build_object('parecer', pts_hml.d4_co_parecer(o2.ordem_id)) else '{}'::jsonb end order by o2.id)
                from pts_hml.d4_co_ordens c2 join pts_hml.ordens o2 on o2.ordem_id = c2.codigo where c2.demanda = it.demanda or c2.demanda like it.demanda || '-%'), '[]'::jsonb),
            'reservas', (select coalesce(jsonb_agg(k), '[]'::jsonb) from jsonb_array_elements_text(coalesce(sl.s->'reservas', '[]'::jsonb)) k where k = it.demanda or k like it.demanda || '-%'),
            'auditoria_a_repetir', (select coalesce(jsonb_agg(k), '[]'::jsonb) from jsonb_array_elements_text(coalesce(sl.s->'a_repetir', '[]'::jsonb)) k where k like it.demanda || '-%'),
            'esperando', (select mo.motivo from pts_hml.d4_co_motivos mo where mo.demanda = it.demanda or mo.demanda like it.demanda || '-%' order by mo.demanda desc limit 1)) order by (v->>'n')::int)
          from jsonb_array_elements(y.itens) v left join pts_hml.d4_co_itens it on it.proposta = y.codigo and it.n = (v->>'n')::int)) order by y.criada_em desc, y.codigo)
      from pts_hml.d4_co_propostas y left join lateral (select pts_hml.d4_co_saldo(y) s where exists (select 1 from pts_hml.d4_co_assinaturas z where z.proposta = y.codigo)) sl on true where y.protocolo = p->>'protocolo'), '[]'::jsonb));
  elsif op = 'comunicar' then   -- a Joana avisa na conversa o que o CANAL já reconheceu como fato (entrega, correção, aprovação, impedimento)
    if not pts_hml.d4_co_ligado() then return jsonb_build_object('status',423,'erro','coordenação desligada'); end if;
    its := '[]'::jsonb;
    for f in select distinct y.protocolo from pts_hml.d4_co_propostas y where y.ligada_em is not null and pts_hml.d4_co_recente(y.codigo) order by y.protocolo loop
      perform pg_advisory_xact_lock(hashtext('estudio_joana.msg:' || f.protocolo));   -- a mesma trava da mensagem que chega
      perform estudio_joana._sincronizar(f.protocolo);
      linhas := '{}'; marcos := '{}'; t := null;
      for ev in
        select * from (
          select 'encaminhada:' || y.codigo marco, y.codigo proposta, 'Encaminhei à equipe o que você autorizou: ' || (select string_agg(pts_hml.d4_co_apelido(v->>'para') || ' com "' || (v->>'titulo') || '"', '; ' order by (v->>'n')::int) from jsonb_array_elements(y.itens) v) || '.' linha, 0::bigint ord
            from pts_hml.d4_co_propostas y where y.protocolo = f.protocolo and y.ligada_em is not null
          union all
          select 'suspensa:' || y.codigo || ':' || u.ato, y.codigo, 'A proposta ' || y.codigo || ' foi suspensa: ' || left(regexp_replace(u.motivo, '\s+', ' ', 'g'), 300) || '. Nada novo será iniciado até o Renato assinar de novo.'
              || case when pts_hml.d4_co_suspensa(y.codigo) then pts_hml.d4_co_aviso_aberto(y.codigo) else '' end, 9000000000000000 + u.ato
            from pts_hml.d4_co_suspensoes u join pts_hml.d4_co_propostas y on y.codigo = u.proposta where y.protocolo = f.protocolo and y.ligada_em is not null
          union all   -- interrompida pela Central, com ordem assinada: por esta tela, pelo painel ou pelo MCP
          select 'interrompida:' || kc.ordem_id, c.proposta, 'A ordem de ' || pts_hml.d4_co_apelido(c.para) || ' para "' || (v->>'titulo') || '" foi interrompida: ' || left(regexp_replace(pts_hml.d4_co_motivo(kc.texto), '\s+', ' ', 'g'), 300) || '. '
              || case when c.demanda ~ '-AUD\d$' then 'A entrega continua registrada, sem auditoria.' else 'Para refazer, é preciso outra proposta.' end, 9100000000000000 + kc.id
            from pts_hml.d4_co_ordens c join pts_hml.ordens oc on oc.ordem_id = c.codigo and oc.estado = 'cancelada' join pts_hml.ordens kc on kc.referencia = c.codigo and kc.classe = 'cancelar' join pts_hml.d4_co_propostas y on y.codigo = c.proposta
              join lateral jsonb_array_elements(y.itens) v on c.demanda ~ ('^' || y.codigo || '-' || (v->>'n') || '(-|$)') where y.protocolo = f.protocolo and y.ligada_em is not null
          union all   -- R1-A: o motivo da espera, uma vez por demanda e situação (anotado pela rodada, antes deste aviso)
          select 'credencial:' || mo.demanda || ':' || estudio_joana._sha(mo.motivo), it.proposta, case when mo.demanda ~ '-AUD\d$' then 'A auditoria de "' else 'A ordem de "' end || (v->>'titulo') || '" está em espera: ' || substring(mo.motivo from '^credencial: (.*)$') || '.', 9200000000000000 + it.n
            from pts_hml.d4_co_motivos mo join pts_hml.d4_co_itens it on mo.demanda = it.demanda or mo.demanda like it.demanda || '-%' join pts_hml.d4_co_propostas y on y.codigo = it.proposta
              join lateral jsonb_array_elements(y.itens) v on (v->>'n')::int = it.n where y.protocolo = f.protocolo and mo.motivo like 'credencial: %'
          union all
          -- C-5: o que o D3 decidiu vem SEMPRE de d4_co_parecer, nunca do rótulo do evento
          select 'evento:' || e1.seq, c.proposta, case
              when e1.tipo = 'entrega' then pts_hml.d4_co_apelido(c.para) || ' entregou "' || (v->>'titulo') || '". A entrega vai para a auditoria do D3.'
              when e1.tipo = 'impedimento' then '"' || (v->>'titulo') || '" parou com ' || pts_hml.d4_co_apelido(c.para) || ' e precisa de decisão: ' || left(regexp_replace(coalesce(e1.texto, 'sem detalhe'), '\s+', ' ', 'g'), 300)
              when e1.dados->>'fase' = 'impedimento' then 'A auditoria de "' || (v->>'titulo') || '" parou com D3 e precisa de decisão: ' || left(regexp_replace(coalesce(e1.texto, 'sem detalhe'), '\s+', ' ', 'g'), 300)   -- CX-4
              when z3.p->>'veredito' = 'CORRIGIR' then 'O D3 auditou "' || (v->>'titulo') || '" e pediu correção.'
              when z3.p->>'veredito' = 'APROVADO' then 'O D3 aprovou "' || (v->>'titulo') || '". Falta a sua decisão no Estúdio; nada foi publicado.'
              else 'A auditoria de "' || (v->>'titulo') || '" terminou sem parecer válido e não conta como aprovação: ' || (z3.p->>'motivo') || '.' end, e1.seq
            from estudio_joana.eventos e1 join pts_hml.d4_co_ordens c on c.codigo = e1.dados->>'ordem' join pts_hml.d4_co_propostas y on y.codigo = c.proposta
              join pts_hml.d4_co_itens it on it.proposta = c.proposta and (c.demanda = it.demanda or c.demanda like it.demanda || '-%') join lateral jsonb_array_elements(y.itens) v on (v->>'n')::int = it.n
              left join lateral (select pts_hml.d4_co_parecer(c.codigo) p where c.para = 'desenvolvedor-3') z3 on true
           where e1.protocolo = f.protocolo and e1.dados->>'fase' is distinct from 'cancelada' and (e1.tipo in ('entrega','impedimento') or (c.para = 'desenvolvedor-3' and e1.dados->>'fase' in ('conclusao','impedimento') and e1.tipo in ('correcao_solicitada','aprovado','revisao')))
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

-- C-9: o que a conferência independente precisa para ver as autorizações e perceber a falta de uma. Quem lê é a listagem da custódia (D1),
-- com a permissão dela; esta função não é porta. As ordens de proposta vêm junto: ordem sem autorização correspondente = autorização apagada.
create or replace function pts_hml.d4_co_custodia(p_desde timestamptz) returns jsonb language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select jsonb_build_object(
    'autorizacoes', coalesce((select jsonb_agg(jsonb_build_object('proposta', a.proposta, 'ato', a.ato, 'tipo', a.tipo, 'corpo', a.corpo, 'em', a.em, 'passkey', a.assinatura) order by a.em, a.corpo) from pts_hml.d4_co_assinaturas a
        where a.proposta in (select z.proposta from pts_hml.d4_co_assinaturas z where z.em >= p_desde union select substring(o.texto from 'Proposta (PRP-\d{8}-[0-9A-F]{8}) ') from pts_hml.ordens o where o.criada_em >= p_desde)), '[]'::jsonb),
    'suspensoes', coalesce((select jsonb_agg(jsonb_build_object('proposta', u.proposta, 'ato', u.ato, 'em', u.em, 'motivo', u.motivo) order by u.proposta, u.ato) from pts_hml.d4_co_suspensoes u), '[]'::jsonb),
    'custos', coalesce((select jsonb_agg(jsonb_build_object('acionamento', k.acionamento, 'codigo', k.codigo, 'proposta', k.proposta, 'custo_brl', k.custo_brl, 'em', k.em) order by k.acionamento) from pts_hml.d4_co_custos k where k.em >= p_desde), '[]'::jsonb),
    'ordens', coalesce((select jsonb_agg(jsonb_build_object('codigo', o.ordem_id, 'proposta', coalesce(c.proposta, substring(o.texto from 'Proposta (PRP-\d{8}-[0-9A-F]{8}) ')), 'para', o.para, 'emitida_em', coalesce(c.em, o.criada_em), 'vencida_sem_receber', not pts_hml.d4_co_conta(o)) order by o.id)
        from pts_hml.ordens o left join pts_hml.d4_co_ordens c on c.codigo = o.ordem_id where o.criada_em >= p_desde and (c.codigo is not null or exists (select 1 from pts_hml.d4_ac_demandas f where f.codigo = o.ordem_id and f.id like 'PRP-%') or (o.tipo <> 'controle' and o.texto ~ 'Proposta PRP-\d{8}-[0-9A-F]{8} '))), '[]'::jsonb)) $$;

-- INTERROMPER uma ordem em andamento (Renato, 23/12/2026, opção A). Não há mecanismo novo: é a ordem assinada da classe 'cancelar' que a
-- Central já tem (C-02 e C-03 do D1). Aqui se confere que a ordem é desta conversa, que o texto assinado é o desta ordem e que a passkey é a
-- do Renato (no banco), e se resolve a disputa com quem está concluindo no mesmo instante. Vale com a coordenação desligada, suspensa ou vencida.
create or replace function pts_hml.d4_co_interromper(p_protocolo text, p jsonb) returns jsonb language plpgsql volatile security definer set search_path = pts_hml, pg_temp as $$
declare c record; o pts_hml.ordens; k pts_hml.ordens; q jsonb := p->'ordem'; ini text; mot text; m text; r jsonb; em timestamptz; ex timestamptz; av text;
begin
  if coalesce(jsonb_typeof(q), '') <> 'object' or (select array_agg(z order by z) from jsonb_object_keys(q) z) is distinct from array['chave_id','classe','emissor','emitida_em','expira_em','ordem_id','referencia','tarefa','texto','versao']
     or exists (select 1 from jsonb_each(q) e where jsonb_typeof(e.value) <> 'string') then return jsonb_build_object('status',422,'erro','ordem de interrupção fora do formato'); end if;
  if q->>'versao' <> 'ORD/1' or q->>'classe' <> 'cancelar' or q->>'emissor' <> 'renato.couto' or q->>'chave_id' <> 'passkey' or q->>'ordem_id' !~ '^ORD-\d{8}-[0-9A-Z]{8}$' then
    return jsonb_build_object('status',422,'erro','interromper é a ordem cancelar assinada pelo Renato'); end if;
  select y.codigo proposta, d.para, (select v->>'titulo' from jsonb_array_elements(y.itens) v where d.demanda ~ ('^' || y.codigo || '-' || (v->>'n') || '(-|$)')) titulo into c
    from pts_hml.d4_co_ordens d join pts_hml.d4_co_propostas y on y.codigo = d.proposta where d.codigo = q->>'referencia' and y.codigo = p->>'proposta' and y.protocolo = p_protocolo;
  if c.proposta is null then return jsonb_build_object('status',404,'erro','a ordem não é desta proposta'); end if;
  -- mesma ordem de travas do acionamento e do recebimento: primeiro o agente, depois a tarefa (CX-2) e a linha. Quem chegou antes decide
  perform pg_advisory_xact_lock(hashtext('central-acionamento:' || c.para));
  perform 1 from pts_hml.tarefas t join pts_hml.ordens x on x.tarefa = t.id where x.ordem_id = q->>'referencia' for key share of t;
  select * into o from pts_hml.ordens where ordem_id = q->>'referencia' for update;
  select * into k from pts_hml.ordens where ordem_id = q->>'ordem_id';
  if k.id is not null and k.ord is distinct from q then return jsonb_build_object('status',409,'erro','esse número de ordem já foi usado: assine de novo'); end if;
  av := 'Nenhuma entrega desta ordem é aceita a partir de agora; o que já foi enviado ao ramo de trabalho permanece lá.' || case when o.tipo = 'auditar' then ' A entrega auditada continua registrada; outra auditoria pede nova assinatura sua.'
    else ' Para refazer este item, peça outra proposta à Joana.' end || ' O resto da proposta não muda.';
  if o.estado = 'cancelada' then return jsonb_build_object('status',200,'ja_existia',true,'codigo',(select ca.ordem_id from pts_hml.ordens ca where ca.classe = 'cancelar' and ca.referencia = o.ordem_id order by ca.id limit 1),'interrompida',o.ordem_id,'aviso','A ordem já está interrompida. ' || av); end if;
  if o.estado in ('concluida','recusada') then return jsonb_build_object('status',409,'erro',case o.estado when 'concluida' then 'a ordem terminou antes da interrupção: nada foi interrompido' else 'a ordem já tinha sido recusada' end,'interrompida',null,'estado',o.estado); end if;
  if not pts_hml.d4_co_conta(o) then return jsonb_build_object('status',409,'erro','a ordem venceu sem ninguém receber: não há o que interromper','interrompida',null,'estado',o.estado); end if;
  begin em := (q->>'emitida_em')::timestamptz; ex := (q->>'expira_em')::timestamptz; exception when others then return jsonb_build_object('status',422,'erro','datas da ordem inválidas'); end;
  if q->>'emitida_em' !~ '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$' or q->>'expira_em' !~ '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$' or ex <= em or ex > em + interval '1 hour' then return jsonb_build_object('status',422,'erro','a interrupção vale por até 1 hora'); end if;
  if em not between now() - interval '10 minutes' and now() + interval '1 minute' or ex <= now() then return jsonb_build_object('status',409,'erro','a assinatura não é de agora: assine de novo (confira a hora do aparelho)'); end if;
  if q->>'tarefa' is distinct from o.tarefa then return jsonb_build_object('status',409,'erro','a assinatura é de outra tarefa'); end if;
  ini := 'Interromper a ordem ' || o.ordem_id || ' da proposta ' || c.proposta || ', com ' || pts_hml.d4_co_apelido(c.para) || ', "' || c.titulo || E'".\nMotivo: ';
  if left(q->>'texto', length(ini)) is distinct from ini then return jsonb_build_object('status',409,'erro','o texto assinado não é o desta ordem: atualize a tela'); end if;
  mot := substr(q->>'texto', length(ini) + 1);
  if length(mot) not between 3 and 500 or mot is distinct from btrim(mot) or mot ~ '\n' then return jsonb_build_object('status',422,'erro','diga o motivo em uma linha (3 a 500 caracteres)'); end if;
  m := pts_hml.d4_co_invisivel(mot); if m is not null then return jsonb_build_object('status',422,'erro','motivo: ' || m); end if;
  if to_regprocedure('pts_hml.d1_canonico(jsonb)') is null or to_regprocedure('pts_hml.d1_passkey_confere(text,jsonb)') is null then return jsonb_build_object('status',503,'erro','conferência da passkey no banco ausente: nada foi interrompido'); end if;
  if exists (select 1 from unnest(array['credencial','autenticador','cliente','assinatura']) campo where jsonb_typeof(p->'assinatura'->campo) is distinct from 'string') then return jsonb_build_object('status',403,'erro','assinatura incompleta'); end if;
  m := pts_hml.d1_passkey_confere(pts_hml.d1_canonico(q), p->'assinatura');
  if m is not null then return jsonb_build_object('status',403,'erro','a passkey do Renato não confere: ' || m); end if;
  r := public.pts_central('emitir', jsonb_build_object('ord', q, 'assinatura', p->'assinatura', 'conferida', true, 'origem', 'painel', 'humano', 'renato.couto'));
  if (r->>'status')::int is distinct from 201 then return jsonb_build_object('status', coalesce((r->>'status')::int, 502), 'erro', coalesce(r->>'erro', 'a Central não aceitou o cancelamento')); end if;
  return jsonb_build_object('status',201,'codigo',q->>'ordem_id','interrompida',o.ordem_id,'aviso',case when o.estado in ('pendente','acionada') then pts_hml.d4_co_apelido(c.para) || ' ainda não tinha recebido a ordem e não vai poder começar. '
    else pts_hml.d4_co_apelido(c.para) || ' recebe o aviso de parar no próximo contato com a Central. ' end || av);
end $$;

-- quem está concluindo no mesmo instante espera a decisão acima e é recusado: ordem interrompida não ganha entrega nem parecer
create or replace function pts_hml.d4_co_guarda_fase() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare e text;
begin
  if new.fase not in ('acionamento','recebida','sessao_iniciada','execucao','impedimento','conclusao','retomada') or not exists (select 1 from pts_hml.d4_co_ordens c join pts_hml.ordens o on o.ordem_id = c.codigo where o.id = new.ordem) then return new; end if;
  -- CX-2: a conclusão trava decisões → tarefa → ordem, como o cancelamento da Central, a decisão segura e a P-1 do D1. Travar a ordem primeiro dava deadlock
  if new.fase = 'conclusao' then
    perform 1 from pts_hml.decisoes d join pts_hml.ordens o on o.tarefa = d.tarefa where o.id = new.ordem and d.decidido_em is null order by d.id for update of d;
    perform 1 from pts_hml.tarefas t join pts_hml.ordens o on o.tarefa = t.id where o.id = new.ordem for update of t; end if;
  select estado into e from pts_hml.ordens where id = new.ordem for no key update;
  if e = 'cancelada' then raise exception 'ordem cancelada: pare' using errcode = 'D4C01'; end if;
  return new;
end $$;
drop trigger if exists d4_co_guarda_fase on pts_hml.ordem_atividade;
create trigger d4_co_guarda_fase before insert on pts_hml.ordem_atividade for each row execute function pts_hml.d4_co_guarda_fase();

do $$ declare s record; begin
  for s in select pr.oid::regprocedure f from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace where ns.nspname = 'pts_hml' and pr.proname like 'd4\_co\_%' loop
    execute 'revoke all on function ' || s.f || ' from public, anon, authenticated, service_role'; end loop; end $$;
revoke all on function public.pts_d4_coordenacao(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_d4_coordenacao(text, jsonb) to service_role;
commit;
