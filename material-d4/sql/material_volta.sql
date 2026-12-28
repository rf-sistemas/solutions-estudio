-- Volta do MATERIAL/1: retira só o que material.sql pôs. As notas MATERIAL/1 já gravadas ficam (são trilha comum da tarefa).
begin;
set local lock_timeout = '5s';
do $p$ declare d text; n text; begin
  if to_regprocedure('pts_hml._material_doc(text,text,text,text[])') is null then raise exception 'PARAR: MATERIAL/1 não instalado'; end if;
  d := pg_get_functiondef('joana_memoria._ret_avaliar(bigint,boolean)'::regprocedure);
  if array_length(string_to_array(d, '/*material*/'), 1) <> 3 or array_length(string_to_array(d, '/*fim*/'), 1) <> 3 then raise exception 'PARAR: o encaixe em _ret_avaliar não está como material.sql deixou; nada foi mudado'; end if;
  n := regexp_replace(d, '    /\*material\*/c := [^\n]*/\*fim\*/\n', ''); n := replace(n, $a$/*material*/ || (c->>'linha')/*fim*/$a$, '');
  if strpos(n, 'material') > 0 then raise exception 'PARAR: sobrou encaixe; nada foi mudado'; end if; execute n;
  d := pg_get_functiondef('pts_hml._jd_precisa(text)'::regprocedure); n := regexp_replace(d, '/\*material\*/\(x\.entrou_em > \$1 or [^\n]*?/\*fim\*/', 'x.entrou_em > $1');
  if array_length(string_to_array(d, '/*material*/'), 1) <> 2 or strpos(n, 'material_incompleto') > 0 then raise exception 'PARAR: o encaixe em _jd_precisa não está como material.sql deixou; nada foi mudado'; end if; execute n; end $p$;
drop trigger material_guarda on pts_hml.ordens;
drop function pts_hml._material_guarda(), pts_hml.material_conferir(text,text,text,text), pts_hml._material_correcao(text,text,text,text,text,text), pts_hml._material_parecer(text,text,text,text,text), pts_hml._material_falta(text,text,text), pts_hml._material_partes(text,text), pts_hml._material_doc(text,text,text,text[]), pts_hml._material_cfg();
delete from pts_hml.config where chave = 'material';
commit;
