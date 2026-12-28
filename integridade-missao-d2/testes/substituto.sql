-- SUBSTITUTO DE LABORATÓRIO da missão autônoma. NÃO é o código do HML (que fica no solutions-tests, fora desta rotina). Só as duas âncoras de joana_missao, os nomes e as colunas são os reais;
-- o resto foi escrito aqui para exercitar o pacote. Real nesta bancada: _missao_etapa (integracao-d2/testes/hml-tarde.sql), Central, PTS, canal do D3, encaminhamento, retorno nativo e janelas.
alter table joana_memoria.intencoes drop constraint intencoes_finalidade_check, drop constraint intencoes_autorizada_por_check, drop constraint intencoes_protocolo_seq_finalidade_key;
alter table joana_memoria.intencoes add constraint intencoes_finalidade_check check (finalidade in ('desenvolvimento', 'missao')), add constraint intencoes_autorizada_por_check check (autorizada_por in ('comando', 'confirmacao', 'condicao', 'retomada', 'missao'));
create unique index intencoes_uma_por_mensagem on joana_memoria.intencoes (protocolo, seq) where finalidade = 'desenvolvimento';
create table joana_memoria.missoes (id bigserial primary key, codigo text not null unique, protocolo text not null references estudio_joana.pedidos (protocolo), seq bigint not null, solicitante uuid not null, projeto text not null, objetivo text not null, texto_sha256 text not null,
  estado text not null default 'ativa' check (estado in ('ativa', 'parada', 'concluida', 'cancelada')), motivo text, etapa_atual int not null default 1, em timestamptz not null default clock_timestamp(), atualizado_em timestamptz not null default clock_timestamp(), unique (protocolo, seq));
create table joana_memoria.missao_etapas (missao bigint not null references joana_memoria.missoes (id), n int not null, titulo text not null, objetivo text not null, estado text not null default 'pendente' check (estado in ('pendente', 'em_curso', 'parada', 'concluida')), intencao bigint references joana_memoria.intencoes (id), motivo text, atualizado_em timestamptz not null default clock_timestamp(), primary key (missao, n), constraint missao_etapas_intencao_key unique (intencao));
create table joana_memoria.missao_passos (id bigserial primary key, missao bigint not null references joana_memoria.missoes (id), passo text not null, detalhe jsonb not null default '{}', em timestamptz not null default clock_timestamp());
create table joana_memoria.lab_avisos (missao bigint, chave text, texto text);
create function joana_memoria._missao_passo(p bigint, x text, d jsonb) returns void language sql as $f$ insert into joana_memoria.missao_passos (missao, passo, detalhe) values (p, x, d) $f$;
create function joana_memoria._missao_avisar(m joana_memoria.missoes, c text, t text) returns void language sql as $f$ insert into joana_memoria.lab_avisos values (m.id, c, t) $f$;
create function joana_memoria._missao_vetada(m joana_memoria.missoes) returns bigint language sql stable as $f$
  select min(l.seq) from joana_memoria.intencao_leituras l where l.protocolo = m.protocolo and l.seq > m.seq and l.efeito in ('veto', 'desistencia') $f$;
create function public.joana_missao(op text, p jsonb default '{}') returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $f$
declare ev estudio_joana.eventos; pd estudio_joana.pedidos; m joana_memoria.missoes; e jsonb; k int := 0; v_id bigint;
begin
  select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo'; select * into ev from estudio_joana.eventos where protocolo = pd.protocolo and seq = (p->>'seq')::bigint;
  if op = 'situacao' then return jsonb_build_object('status', 200, 'intencoes_de_missao', (select coalesce(jsonb_agg(i.id), '[]') from joana_memoria.intencoes i where i.protocolo = pd.protocolo and i.finalidade = 'missao')); end if;
  perform pg_advisory_xact_lock(hashtext('joana_encaminhar:' || pd.protocolo));
  select * into m from joana_memoria.missoes y where y.protocolo = pd.protocolo and y.seq = ev.seq; if m.id is not null then return jsonb_build_object('status', 200, 'ja_existia', true, 'missao', m.codigo); end if;
  insert into joana_memoria.missoes (codigo, protocolo, seq, solicitante, projeto, objetivo, texto_sha256) values ('MIS-20261227-' || upper(substr(md5(random()::text), 1, 6)), pd.protocolo, ev.seq, pd.solicitante, pd.projeto, p->>'objetivo', encode(sha256(convert_to(ev.texto, 'UTF8')), 'hex')) returning * into m;
  for e in select * from jsonb_array_elements(p->'etapas') loop k := k + 1;
      insert into joana_memoria.missao_etapas (missao, n, titulo, objetivo) values (m.id, k, e->>'titulo', e->>'objetivo'); end loop;
  v_id := joana_memoria._missao_etapa(m.id, 1);
  return jsonb_build_object('status', 201, 'missao', m.codigo, 'intencao', v_id);
end $f$;
revoke all on function public.joana_missao(text, jsonb) from public, anon, authenticated; grant execute on function public.joana_missao(text, jsonb) to service_role;
-- como o D3 descreveu a rotina real (nota 7, C-4): quem anda a missão é o ciclo, pela intenção, e a etapa seguinte só nasce se etapa_atual apontar para ela
create function joana_memoria._missao_avancar(p_intencao bigint) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $f$
declare m joana_memoria.missoes; e joana_memoria.missao_etapas;
begin
  select * into e from joana_memoria.missao_etapas y where y.intencao = p_intencao; select * into m from joana_memoria.missoes where id = e.missao for update; select * into e from joana_memoria.missao_etapas y where y.intencao = p_intencao for update;
  if m.estado <> 'ativa' or e.estado <> 'em_curso' or m.etapa_atual <> e.n then return; end if;
  update joana_memoria.missao_etapas set estado = 'concluida' where missao = e.missao and n = e.n;
  if exists (select 1 from joana_memoria.missao_etapas y where y.missao = e.missao and y.n = e.n + 1) then update joana_memoria.missoes set etapa_atual = e.n + 1 where id = m.id; else update joana_memoria.missoes set estado = 'concluida' where id = m.id; end if;
end $f$;
create function joana_memoria.missao_criar_etapa() returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $f$
declare x record; n int := 0;
begin
  for x in select e.intencao from joana_memoria.missao_etapas e join joana_memoria.missoes m on m.id = e.missao and m.estado = 'ativa' where e.estado = 'em_curso' and exists (select 1 from joana_memoria.retornos r where r.intencao = e.intencao and r.decisao = 'concluir') loop perform joana_memoria._missao_avancar(x.intencao); end loop;
  for x in select m, e.n from joana_memoria.missoes m join joana_memoria.missao_etapas e on e.missao = m.id and e.n = m.etapa_atual where m.estado = 'ativa' loop
    if joana_memoria._missao_vetada(x.m) is not null then update joana_memoria.missoes set estado = 'parada' where id = (x.m).id;
    elsif exists (select 1 from joana_memoria.missao_etapas y where y.missao = (x.m).id and y.n = x.n and y.estado = 'pendente') then if joana_memoria._missao_etapa((x.m).id, x.n) is not null then n := n + 1; end if; end if; end loop;
  return jsonb_build_object('criadas', n);
end $f$;
revoke all on function joana_memoria.missao_criar_etapa(), joana_memoria._missao_avancar(bigint) from public, anon, authenticated;
