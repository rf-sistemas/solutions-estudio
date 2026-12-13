-- Volta da ponte da Joana v2 → v1 (OD 015): restaura a função do backup. MCP: reimplantar mcp-estudio com supabase/functions/mcp-estudio-ativo/index.ts (v2).
do $$ declare f text; begin
  select definicao into f from pts_hml_bkp_od015.funcoes where nome = 'pts_hml_joana(text,jsonb)';
  if f is null then raise exception 'backup da ponte v1 não encontrado'; end if; execute f; end $$;
revoke all on function public.pts_hml_joana(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_hml_joana(text, jsonb) to service_role;
