-- D1 · L-2 — volta de d1_janela_passkey.sql: desfaz a troca pontual em pts_central_janela e apaga as funções auxiliares.
begin;
do $$ declare d text; n text := 'if op = ''abrir'' then   -- a função já conferiu a passkey do Renato e leu do TEXTO ASSINADO agentes, quantidade, teto24, escopo e fim';
  a text := 'if op = ''abrir'' then   -- L-2 (D1): o BANCO confere a passkey do Renato e que agentes, quantidade, teto24, escopo e fim são os do TEXTO ASSINADO
    bloq := pts_hml.d1_janela_assinada(p); if bloq is not null then return jsonb_build_object(''status'',403,''erro'',''L-2: '' || bloq); end if;';
begin
  d := pg_get_functiondef('public.pts_central_janela(text, jsonb)'::regprocedure);
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'L-2 volta: trecho do D1 não encontrado exatamente uma vez'; end if;
  execute replace(d, a, n);
end $$;
drop function if exists pts_hml.d1_janela_assinada(jsonb);
drop function if exists pts_hml.d1_janela_pares(text);
drop function if exists pts_hml.d1_canonico(jsonb);
commit;
