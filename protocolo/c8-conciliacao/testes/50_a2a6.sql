-- A-2 e A-4 do D3: o mesmo roteiro roda no SQL de antes (4638379) e no corrigido. Tudo é desfeito no fim.
\set ON_ERROR_STOP 1
begin;
select lab.ligar() \g /dev/null
select 'a2=' || (lab.gr('TARDIO')->>'status') || '/acionados:' || lab.motor('TARDIO');
update pts_hml.agentes set ativo = false where id in ('revisor-auto', 'desenvolvedor-3');
select 'a4=' || (r->>'status') || '/' || lab.est('REPDIV') from lab.gr('REPDIV') r;
rollback;
