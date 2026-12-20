-- D4 · volta do complemento H-3 (d4_ordem_unica.sql): o gatilho e a função dele. Rodar ANTES de sql/d4_volta.sql.
begin;
drop trigger if exists d4_ordem_unica on pts_hml.ordens;
drop function if exists pts_hml.d4_ordem_unica();
commit;
