-- Ajudantes da suíte v5.12/v5.13 (PG16 local, banco descartável). O tempo é simulado recuando colunas MUTÁVEIS
-- (acionamentos_central.em, janelas.inicio com o gatilho desligado só no teste, fila_intervalo.liberada_em, ordens.proxima_em/expira_em).
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;
set check_function_bodies = off;   -- os ajudantes também carregam na base sem v5.12 (contraprova)
create or replace function pg_temp.ok(c boolean, nome text) returns void language plpgsql as $$
begin if c is not true then raise exception 'FALHOU: %', nome; end if; raise notice 'ok - %', nome; end $$;
create or replace function pg_temp.id(cod text) returns bigint language sql as $$ select id from pts_hml.ordens where ordem_id = cod $$;
create or replace function pg_temp.est(cod text) returns text language sql as $$ select estado from pts_hml.ordens where ordem_id = cod $$;
create or replace function pg_temp.fila(cod text) returns text language sql as $$ select estado from pts_hml.fila_intervalo where ordem = cod $$;
create or replace function pg_temp.emitir(cod text, validade interval default '10 hours', para text default 'dev1-claude') returns jsonb language sql as $$
  select public.pts_central('emitir', jsonb_build_object('conferida','true','origem','joana_mcp','humano','joana','prioridade','normal',
    'assinatura', jsonb_build_object('alg','Ed25519','sig','assinatura-de-' || cod),
    'ord', jsonb_build_object('versao','ORD/1','ordem_id',cod,'para',para,'tarefa','TSK-20261213-DEV102','tipo','executar','texto','teste ' || cod,
      'emissor','joana','chave_id','j1','classe','hml_baixo_risco','expira_em', to_char((now() + validade) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')))) $$;
-- a porta de produção da central (casca), como a função pts-hml chama
create or replace function pg_temp.acionar(cod text) returns jsonb language sql as $$
  select public.pts_central('acionar_checar', jsonb_build_object('id', pg_temp.id(cod))) $$;
create or replace function pg_temp.varrer() returns jsonb language sql as $$ select public.pts_central('fila_varrer', '{}'::jsonb) $$;
create or replace function pg_temp.ultimo_ac(cod text) returns bigint language sql as $$ select max(id) from pts_hml.acionamentos_central where ordem = pg_temp.id(cod) $$;
create or replace function pg_temp.tok(cod text) returns text language sql as $$ select md5(cod) || md5(cod || '#sessao') $$;
create or replace function pg_temp.fase(cod text, f text, det text default 'ok') returns jsonb language sql as $$
  select public.pts_central('fase', jsonb_build_object('emissor','dev1-claude','codigo',cod,'fase',f,'token',pg_temp.tok(cod),'detalhe',det,'sessao','sessão de teste')) $$;
-- a sessão do agente chega e conclui (libera a trava): resultado 200 do /fire + recebida → sessao_iniciada → execucao → conclusao
create or replace function pg_temp.concluir(cod text) returns boolean language plpgsql as $$
begin
  perform public.pts_central('acionamento_resultado', jsonb_build_object('acionamento', pg_temp.ultimo_ac(cod), 'status_http', 200, 'resposta', 'ok'));
  if pg_temp.fase(cod, 'recebida')->>'status' <> '201' or pg_temp.fase(cod, 'sessao_iniciada')->>'status' <> '201'
     or pg_temp.fase(cod, 'execucao')->>'status' <> '201' or pg_temp.fase(cod, 'conclusao', 'feito')->>'status' <> '201' then return false; end if;
  return pg_temp.est(cod) = 'concluida';
end $$;
-- "passa o tempo": recua acionamentos, o início da janela aberta, as liberações da fila e as esperas das ordens
create or replace function pg_temp.passar(mins int) returns void language plpgsql as $$
begin
  update pts_hml.acionamentos_central set em = em - make_interval(mins => mins);
  alter table pts_hml.janelas disable trigger janelas_imutavel;
  update pts_hml.janelas set inicio = inicio - make_interval(mins => mins) where encerrada_em is null;
  alter table pts_hml.janelas enable trigger janelas_imutavel;
  update pts_hml.fila_intervalo set liberada_em = liberada_em - make_interval(mins => mins) where estado = 'pendente';
  update pts_hml.ordens set proxima_em = proxima_em - make_interval(mins => mins) where proxima_em is not null;
  update pts_hml.ordens set aviso_espera = 'intervalo:' || proxima_em where aviso_espera like 'intervalo:%';
end $$;
create or replace function pg_temp.consumo() returns int language sql as $$
  select n from pts_hml._fila_consumo('dev1-claude', (select inicio from pts_hml.janelas where encerrada_em is null)) $$;
create or replace function pg_temp.abrir(teto int) returns jsonb language sql as $$
  select public.pts_central_janela('abrir', jsonb_build_object('ord', jsonb_build_object('ordem_id','ORD-20261216-JAN' || lpad(teto::text || (random()*99999)::int::text, 5, '0')),
    'assinatura', '{}'::jsonb, 'humano','renato.couto','agentes', jsonb_build_object('dev1-claude', teto), 'fim', now() + interval '6 hours')) $$;
-- efeitos em sequência garantida (plpgsql), para não depender da ordem de avaliação dentro de um mesmo select
create or replace function pg_temp.barrar(cod text, validade interval default '10 hours') returns jsonb language plpgsql as $$
declare e jsonb;
begin
  e := pg_temp.emitir(cod, validade);
  if e->>'status' <> '201' then return jsonb_build_object('emitir', e); end if;
  return pg_temp.acionar(cod);
end $$;
create or replace function pg_temp.aciona_conclui(cod text) returns boolean language plpgsql as $$
begin
  if pg_temp.emitir(cod)->>'status' <> '201' then return false; end if;
  if pg_temp.acionar(cod)->>'acionar' <> 'true' then return false; end if;
  return pg_temp.concluir(cod);
end $$;
create or replace function pg_temp.resultado(cod text, extra jsonb) returns jsonb language sql as $$
  select public.pts_central('fila_resultado', jsonb_build_object('codigo', cod, 'acionamento', pg_temp.ultimo_ac(cod)) || extra) $$;
