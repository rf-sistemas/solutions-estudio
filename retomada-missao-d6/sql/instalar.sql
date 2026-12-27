-- D6 · retomada autorizada de um retorno encerrado por limite_rodadas dentro de uma missão. LEIA-ME.md explica. Instalar NÃO retoma nada.
-- psql -v ON_ERROR_STOP=1 -f instalar.sql   (uma transação; para sozinho se a base mudou)
begin;
do $$ begin
  if to_regclass('joana_memoria.missoes') is null or to_regprocedure('pts_hml._jd_abrir(text,boolean,text,text,integer,integer)') is null then raise exception 'PARE: falta a missão autônoma ou a delegação de janelas'; end if;
  if to_regprocedure('joana_memoria.retorno_recuperar(text,bigint,text)') is not null then raise exception 'PARE: já instalado'; end if;
  if md5(pg_get_functiondef('joana_memoria._ret_protegido()'::regprocedure)) <> '8299325a4b7c2b01c721d5b376a45f99' then raise exception 'PARE: joana_memoria._ret_protegido mudou; refazer o pacote sobre a versão nova'; end if;
end $$;

-- a fotografia do que havia antes: só acréscimo. Uma retomada por retorno, para sempre
create table if not exists joana_memoria.retorno_recuperacoes (
  atividade bigint primary key references joana_memoria.retornos (atividade), missao bigint not null references joana_memoria.missoes (id), etapa integer not null,
  autorizacao text not null check (length(btrim(autorizacao)) >= 10), executado_por text not null default session_user, limite integer not null, auditorias integer not null, janela jsonb, original jsonb not null, em timestamptz not null default now());
alter table joana_memoria.retorno_recuperacoes enable row level security;
revoke all on joana_memoria.retorno_recuperacoes from public, anon, authenticated, service_role;
drop trigger if exists retorno_recuperacoes_imutaveis on joana_memoria.retorno_recuperacoes;
create trigger retorno_recuperacoes_imutaveis before delete or update or truncate on joana_memoria.retorno_recuperacoes for each statement execute function pts_hml.imutavel();

CREATE OR REPLACE FUNCTION joana_memoria._ret_protegido()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
begin
  if tg_op = 'DELETE' then raise exception 'retorno não se apaga' using errcode = '42501'; end if;
  if (new.atividade, new.intencao, new.protocolo, new.tarefa, new.ordem_codigo, new.agente, new.fase, new.sessao, new.em, new.entrou_em, new.origem) is distinct from (old.atividade, old.intencao, old.protocolo, old.tarefa, old.ordem_codigo, old.agente, old.fase, old.sessao, old.em, old.entrou_em, old.origem)
     or (old.estado in ('feito', 'encerrado')
         -- D6 27/12: única exceção, a retomada autorizada de limite_rodadas, e só dentro da transação que a gravou (em = now())
         and not (old.estado = 'encerrado' and old.codigo = 'limite_rodadas' and new.estado = 'aguardando' and exists (select 1 from joana_memoria.retorno_recuperacoes c where c.atividade = old.atividade and c.em = now()))) then raise exception 'retorno: origem não muda e o que terminou não reabre' using errcode = '42501'; end if;
  new.atualizado_em := clock_timestamp(); return new;
end $function$;

create function joana_memoria.retorno_recuperar(p_missao text, p_atividade bigint, p_autorizacao text) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog', 'pg_temp' as $function$
declare m joana_memoria.missoes; e joana_memoria.missao_etapas; r joana_memoria.retornos; ult joana_memoria.missao_passos; v jsonb; jan jsonb; n int; lim int; motivo text;
begin
  if length(btrim(coalesce(p_autorizacao, ''))) < 10 then return jsonb_build_object('status', 422, 'codigo', 'autorizacao', 'erro', 'diga qual ordem do titular autoriza a retomada'); end if;
  select * into m from joana_memoria.missoes where codigo = p_missao; if m.id is null then return jsonb_build_object('status', 404, 'codigo', 'missao', 'erro', 'missão inexistente'); end if;
  -- mesma ordem de travas do ciclo: pedido, retorno, missão, janelas
  perform pg_advisory_xact_lock(hashtext('joana_encaminhar:' || m.protocolo));
  select * into r from joana_memoria.retornos where atividade = p_atividade for update;
  if exists (select 1 from joana_memoria.retorno_recuperacoes c where c.atividade = p_atividade) then return jsonb_build_object('status', 200, 'codigo', 'ja_retomado', 'retorno', r.atividade, 'estado', r.estado, 'situacao', r.codigo); end if;
  select * into m from joana_memoria.missoes where id = m.id for update; select * into e from joana_memoria.missao_etapas where missao = m.id and missao_etapas.n = m.etapa_atual for update;
  select * into ult from joana_memoria.missao_passos where missao = m.id order by id desc limit 1;
  motivo := case
    when r.atividade is null or r.intencao is distinct from e.intencao then 'o retorno não é da etapa atual desta missão'
    when r.estado <> 'encerrado' or r.decisao is distinct from 'titular' or r.codigo is distinct from 'limite_rodadas' then 'só retorno encerrado por limite_rodadas é retomado aqui'
    when m.estado <> 'parada' or e.estado <> 'parada' or ult.passo <> 'parada' or (ult.detalhe->>'retorno')::bigint is distinct from r.atividade then 'a missão não está parada por este retorno'
    when exists (select 1 from joana_memoria.missoes y where y.protocolo = m.protocolo and y.id <> m.id and (y.estado = 'ativa' or y.id > m.id and y.estado <> 'cancelada')) then 'há outra missão ativa ou mais nova neste pedido: ' || (select string_agg(y.codigo, ', ') from joana_memoria.missoes y where y.protocolo = m.protocolo and y.id <> m.id and (y.estado = 'ativa' or y.id > m.id and y.estado <> 'cancelada')) || '. Retomar esta repetiria o trabalho'
    when joana_memoria._missao_vetada(m) is not null then 'o titular pediu para não seguir (mensagem ' || joana_memoria._missao_vetada(m) || ')'
    when exists (select 1 from joana_memoria.retornos y where y.intencao = r.intencao and y.atividade > r.atividade) then 'há retorno mais novo nesta etapa'
    when exists (select 1 from joana_memoria.retorno_ordens q where q.atividade = r.atividade) then 'este retorno já emitiu ordem' end;
  if motivo is not null then return jsonb_build_object('status', 409, 'codigo', 'nao_cabe', 'erro', motivo); end if;
  -- a decisão é a do próprio ciclo, refeita agora: limite atual, veto, parecer autenticado, ordem por outra via
  v := joana_memoria._ret_avaliar(r.atividade);
  if v->>'decisao' is distinct from 'corrigir' then return jsonb_build_object('status', 409, 'codigo', v->>'codigo', 'erro', v->>'motivo'); end if;
  lim := joana_memoria._ret_cfg('retorno_max_rodadas')::int;
  select count(*) into n from joana_memoria.retorno_ordens x join pts_hml.ordens y on y.ordem_id = x.ordem_id where x.intencao = r.intencao and x.tipo = 'auditar' and y.estado = 'concluida';
  begin
    -- a janela do D1 pode ter fechado "sem trabalho" depois deste retorno, e a rodada não olha para trás: pede pela porta da delegação já assinada, com todas as travas dela
    perform pg_advisory_xact_lock(hashtext('central-janela'));
    jan := pts_hml._jd_abrir('dev1-claude', false, 'rotina', 'retomada autorizada da missão ' || m.codigo);
    if coalesce((jan->>'status')::int, 500) not in (200, 201) then raise exception using errcode = 'P0D06', message = 'a delegação não abriu a janela do D1: ' || coalesce(jan->>'erro', jan->>'codigo', 'sem resposta'); end if;
    v := joana_memoria._ret_avaliar(r.atividade);
    if v->>'acao' <> 'emitir' and coalesce(v->>'codigo', '') not in ('intervalo', 'agente_ocupado') then raise exception using errcode = 'P0D06', message = coalesce(v->>'motivo', 'o ciclo não aceitaria a correção agora'); end if;
    insert into joana_memoria.retorno_recuperacoes (atividade, missao, etapa, autorizacao, limite, auditorias, janela, original)
      values (r.atividade, m.id, e.n, btrim(p_autorizacao), lim, n, jan, jsonb_build_object('retorno', to_jsonb(r), 'missao', to_jsonb(m), 'etapa', to_jsonb(e)));
    update joana_memoria.retornos set estado = 'aguardando', decisao = 'corrigir', codigo = 'retomada', motivo = 'retomada autorizada; o limite passou a ' || lim || ' auditorias', retomar_em = null, reserva = null, reserva_ate = null, fila_em = clock_timestamp(), proxima_em = clock_timestamp() where atividade = r.atividade;
    insert into joana_memoria.retorno_passos (atividade, passo, detalhe) values (r.atividade, 'retomada_autorizada', jsonb_build_object('autorizacao', btrim(p_autorizacao), 'antes', r.codigo, 'limite', lim, 'auditorias', n, 'janela', jan->>'janela'));
    update joana_memoria.missao_etapas set estado = 'em_curso', motivo = null, atualizado_em = clock_timestamp() where missao = m.id and missao_etapas.n = e.n;
    update joana_memoria.missoes set estado = 'ativa', motivo = null, atualizado_em = clock_timestamp() where id = m.id returning * into m;
    perform joana_memoria._missao_passo(m.id, 'retomada', jsonb_build_object('etapa', e.n, 'retorno', r.atividade, 'limite', lim, 'autorizacao', btrim(p_autorizacao)));
  exception when sqlstate 'P0D06' then return jsonb_build_object('status', 409, 'codigo', 'nao_retomada', 'erro', sqlerrm); end;   -- desfaz tudo, inclusive a janela
  perform joana_memoria._missao_avisar(m, 'retomada:' || r.atividade, 'etapa ' || e.n || ' retomada com a sua autorização; a correção pedida pelo D3 sai sozinha ao D1 e volta ao D3 (auditoria ' || (n + 1) || ' de até ' || lim || ').');
  return jsonb_build_object('status', 200, 'codigo', 'retomado', 'missao', m.codigo, 'etapa', e.n, 'retorno', r.atividade, 'proxima', v->>'finalidade', 'limite', lim, 'janela', jan);
end $function$;
revoke all on function joana_memoria.retorno_recuperar(text, bigint, text) from public, anon, authenticated, service_role;
commit;
