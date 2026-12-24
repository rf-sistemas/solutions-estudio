-- A-1 do parecer do D3 (ORD-20261224-LA7AN0FS): o mesmo roteiro roda no SQL auditado e no corrigido. Tudo é desfeito no fim.
\set ON_ERROR_STOP 1
begin;
insert into pts_hml.config values ('c8_estados_central', 'true');
select lab.autoriza() \g /dev/null
select 'gravar_nulo=' || (r->>'status') || '/' || lab.est('PIL02X') from pts_hml.c8_conciliar(lab.tk('PIL02X'), null) r;
update pts_hml.agentes set ativo = true where id = 'revisor-auto';
select 'revisor_nulo=' || (r->>'status') || '/' || lab.est('REVLIG') from pts_hml.c8_conciliar(lab.tk('REVLIG'), true, null) r;
rollback;
