-- Volta SÓ do conciliador (A-5 do D3): para quando o C-8 completo (D1/D4) também está instalado e usa a regra única.
-- Tira c8_conciliar, c8_ler e a chave c8_repos_autorizados, que são só desta entrega. NÃO tira d1_fato_estado nem diagnostico_central_pts, e NÃO mexe em
-- c8_estados_central, porque a regra do C-8 completo também a lê: desligá-la é outra decisão. Estados já registrados ficam.
-- Ordem das voltas: 1) este arquivo; 2) volta do D4 (c8_registro_regra_unica_volta.sql ou d4_c8_registro_volta.sql); 3) volta do D1
-- (d1_custodia_estados_volta.sql); 4) c8_conciliacao_volta.sql, que tira o que sobrou. Fora de ordem, o banco recusa e nada muda.
begin;
drop function if exists pts_hml.c8_conciliar(text, boolean, boolean);
drop function if exists pts_hml.c8_ler(text, text);
delete from pts_hml.config where chave = 'c8_repos_autorizados';
commit;
