-- Volta do registro v5.1 (OD 015) para o v5 implantado: restaura pts_api e ancora_instalar do backup pts_hml_bkp_od015
-- e retira a configuração nova. A cadeia de provas instalada e as decisões tomadas NÃO são tocadas.
begin;
do $$ declare f record; begin
  for f in select definicao from pts_hml_bkp_od015.funcoes where nome in ('public.pts_api(text,jsonb)', 'pts_hml.ancora_instalar(integer,text,integer,text,text)') loop
    execute f.definicao; end loop; end $$;
delete from pts_hml.config where chave in ('ver_agentes', 'ancora_janela_instalacao', 'ancora_instalada_por_janela');
revoke all on function public.pts_api(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_api(text, jsonb) to service_role;
commit;
-- Função pts-hml: reimplantar a versão 9 (código do commit b65bfab, ramo od013).
