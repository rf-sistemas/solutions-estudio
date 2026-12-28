-- Volta de instalar.sql: devolve as funções ao texto exato de antes (conferido por md5) e retira a nova. Nenhum dado muda.
begin;
set local lock_timeout = '5s';
do $t$ declare x record; d text; begin
  if to_regprocedure('pts_hml._d3_espera_429(bigint)') is null then raise exception 'PARAR: a correção não está instalada'; end if;
  for x in select * from (values
    ('pts_hml._d3_despertar_recusa(bigint)', ' where x.ordem = o.id and x.status_http is distinct from 429;', ' where x.ordem = o.id;'),
    ('pts_hml._d3_despertar_recusa(bigint)', ' and (x.estado <> ''pendente'' or x.id < o.id)', ''),
    ('pts_hml._jd_proxima(text)', 'or (exists (select 1 from pts_hml.acionamentos_central a where a.ordem = o.id and a.status_http is distinct from 429) and not pts_hml._d3_espera_429(o.id))', 'or exists (select 1 from pts_hml.acionamentos_central a where a.ordem = o.id and a.status_http is distinct from 429)'),
    ('pts_hml.d3_parada_ciclo()', ' and not (x.expira_em >= now() + make_interval(mins => vm) and pts_hml._d3_espera_429(x.id))', ''),
    ('pts_hml.d3_parada_ciclo()', ' vm int := coalesce((pts_hml.cfg(''d3_despertar'')->>''validade_min'')::int, 60);', ''),
    ('pts_hml.d3_parada_ciclo()', '
    if pts_hml._d3_espera_429(o.id) then det := ''ordem '' || o.ordem_id || '' não chegou ao D3: o plano recusou o disparo por limite (429) e a validade que resta não alcança os '' || vm || '' min que a sessão exige. Reabrir não resolve: é preciso nova ordem''; end if;', '')) v(f, de, para) loop
    d := pg_get_functiondef(to_regprocedure(x.f)); if strpos(d, x.de) = 0 then raise exception 'PARAR: trecho não encontrado em %', x.f; end if; execute replace(d, x.de, x.para); end loop;
  for x in select * from (values ('pts_hml._d3_despertar_recusa(bigint)', '618792a38c538e239b73dae1d386cca8'), ('pts_hml._jd_proxima(text)', '3a2fbdd4d306ce02d1aa0b9d71917418'), ('pts_hml.d3_parada_ciclo()', 'b36ddc5d04d1749ffa31d0449cc994c4')) v(f, m) loop
    if (select md5(prosrc) from pg_proc where oid = to_regprocedure(x.f)) <> x.m then raise exception 'PARAR: a volta não devolveu o texto de antes em %', x.f; end if; end loop; end $t$;
drop function pts_hml._d3_espera_429(bigint);
commit;
