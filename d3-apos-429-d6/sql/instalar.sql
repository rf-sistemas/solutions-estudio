-- D6 · ordem do D3 que recebeu 429 (28/12/2026). LABORATÓRIO: não aplicado no HML.
-- A Central já devolve a ordem à espera quando o plano recusa o disparo (_jd_sem_recurso). Só que, no D3, a recusa contava como "já despertou":
-- a ordem nunca mais saía e a vigia dos 45 min a impedia. Aqui a recusa por 429 deixa de contar como despertar, e a vigia espera enquanto ainda cabe nova tentativa.
-- Troca por trecho, sobre a função em uso; texto diferente do conferido = PARAR, sem mudar nada. Não toca em missão, retorno, _ret_avaliar, D1 nem em recuperar_agente_parado.
begin;
set local lock_timeout = '5s';
do $i$ declare x record; begin
  if to_regprocedure('pts_hml._d3_espera_429(bigint)') is not null then raise exception 'PARAR: a correção já está instalada'; end if;
  for x in select * from (values ('pts_hml._d3_despertar_recusa(bigint)', '618792a38c538e239b73dae1d386cca8'), ('pts_hml._jd_proxima(text)', '3a2fbdd4d306ce02d1aa0b9d71917418'), ('pts_hml.d3_parada_ciclo()', 'b36ddc5d04d1749ffa31d0449cc994c4')) v(f, m) loop
    if to_regprocedure(x.f) is null or (select md5(prosrc) from pg_proc where oid = to_regprocedure(x.f)) <> x.m then raise exception 'PARAR: % não é a versão conferida', x.f; end if; end loop; end $i$;

-- a ordem do D3 está só esperando o plano? O último disparo foi recusado com 429 e nenhum outro ficou sem a sua retomada registrada (não há sessão que possa ter aberto)
create function pts_hml._d3_espera_429(p_ordem bigint) returns boolean language sql stable security definer set search_path to 'pts_hml', 'pg_temp' as $f$
  select exists (select 1 from pts_hml.ordens o where o.id = p_ordem and o.para = 'desenvolvedor-3' and o.estado = 'pendente')
    and coalesce((select a.status_http = 429 from pts_hml.acionamentos_central a where a.ordem = p_ordem order by a.id desc limit 1), false)
    and (select count(*) from pts_hml.acionamentos_central a where a.ordem = p_ordem and a.status_http is distinct from 429) <= (select count(*) from pts_hml.ordem_atividade f where f.ordem = p_ordem and f.fase = 'retomada') $f$;
-- mesma permissão da função vizinha que a chama
do $p$ begin execute 'revoke all on function pts_hml._d3_espera_429(bigint) from public'; if exists (select 1 from pg_roles where rolname = 'service_role') then execute 'grant execute on function pts_hml._d3_espera_429(bigint) to service_role'; end if; end $p$;

do $t$ declare x record; d text; begin
  for x in select * from (values
    -- 1. a recusa do plano não é um despertar (a guarda geral, _jd_guarda, já conta assim)
    ('pts_hml._d3_despertar_recusa(bigint)', 'from pts_hml.acionamentos_central x where x.ordem = o.id;', 'from pts_hml.acionamentos_central x where x.ordem = o.id and x.status_http is distinct from 429;', 1),
    -- 1b. com duas ordens na fila, uma segurava a outra e nenhuma saía. Regra da E-1 do D1, já auditada (7f3291a): a pendente mais antiga vai primeiro, a mais nova espera
    ('pts_hml._d3_despertar_recusa(bigint)', 'x.estado in (''pendente'',''acionada'',''recebida'',''em_execucao'')', 'x.estado in (''pendente'',''acionada'',''recebida'',''em_execucao'') and (x.estado <> ''pendente'' or x.id < o.id)', 1),
    -- 2. ordem do D3 reaberta ou retomada que levou 429: também volta à fila
    ('pts_hml._jd_proxima(text)', 'or exists (select 1 from pts_hml.acionamentos_central a where a.ordem = o.id and a.status_http is distinct from 429)', 'or (exists (select 1 from pts_hml.acionamentos_central a where a.ordem = o.id and a.status_http is distinct from 429) and not pts_hml._d3_espera_429(o.id))', 1),
    -- 3. a vigia dos 45 min espera quem só espera o plano, enquanto a validade ainda permite despertar o D3 (60 min). Depois disso impede, com o motivo certo
    ('pts_hml.d3_parada_ciclo()', 'x.atualizada_em < now() - make_interval(mins => prazo)', 'x.atualizada_em < now() - make_interval(mins => prazo) and not (x.expira_em >= now() + make_interval(mins => vm) and pts_hml._d3_espera_429(x.id))', 2),
    ('pts_hml.d3_parada_ciclo()', 'det text; ciclo int;', 'det text; ciclo int; vm int := coalesce((pts_hml.cfg(''d3_despertar'')->>''validade_min'')::int, 60);', 1),
    ('pts_hml.d3_parada_ciclo()', 'Para retomar: ordem assinada da classe reabrir'';', 'Para retomar: ordem assinada da classe reabrir'';
    if pts_hml._d3_espera_429(o.id) then det := ''ordem '' || o.ordem_id || '' não chegou ao D3: o plano recusou o disparo por limite (429) e a validade que resta não alcança os '' || vm || '' min que a sessão exige. Reabrir não resolve: é preciso nova ordem''; end if;', 1)) v(f, de, para, vezes) loop
    d := pg_get_functiondef(to_regprocedure(x.f));
    if (length(d) - length(replace(d, x.de, ''))) / length(x.de) <> x.vezes then raise exception 'PARAR: trecho não encontrado em %', x.f; end if;
    execute replace(d, x.de, x.para); end loop; end $t$;
commit;
