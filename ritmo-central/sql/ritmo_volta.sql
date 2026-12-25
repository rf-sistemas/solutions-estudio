-- Volta de ritmo.sql: pts_central e pts_central_d4 ficam idênticas às de antes e o resto sai. Se ligar.sql foi aplicado, rodar desligar.sql antes.
begin;
do $$ declare x record; d text; begin
  if exists (select 1 from pts_hml.janelas where encerrada_em is null) then raise exception 'PARAR: há janela aberta; encerre antes'; end if;
  if pts_hml.cfg('d1_intervalo_por_conclusao') = 'true'::jsonb then raise exception 'PARAR: ainda ligado; rode desligar.sql antes'; end if;
  if to_regprocedure('public.pts_d1_continuacao(text,jsonb)') is not null then raise exception 'PARAR: a continuação por eventos está instalada; use a volta dela'; end if;
  for x in select * from (values
      ('public.pts_central(text,jsonb)', 1, 'ult > now() - make_interval(mins => c.intervalo_min)', 'pts_hml.d1_no_intervalo(c.agente, ult, c.intervalo_min)'),
      ('public.pts_central(text,jsonb)', 1, $a$'intervalo_min',cc.intervalo_min$a$, $b$'intervalo_min',case when pts_hml.d1_sessao_encerrada(cc.agente) then 0 else cc.intervalo_min end$b$),
      ('public.pts_central_d4(text,jsonb)', 4, 'ult > now() - make_interval(mins => c.intervalo_min)', 'pts_hml.d1_no_intervalo(c.agente, ult, c.intervalo_min)')) v(f, n, a, b) loop
    d := pg_get_functiondef(x.f::regprocedure);
    if (length(d) - length(replace(d, x.b, ''))) / length(x.b) <> x.n then raise exception 'PARAR: % mudou depois da instalação; nada foi desfeito', x.f; end if;
    execute replace(d, x.b, x.a);
  end loop; end $$;
drop function pts_hml.d1_no_intervalo(text, timestamptz, int), pts_hml.d1_sessao_encerrada(text);
delete from pts_hml.config where chave = 'd1_intervalo_por_conclusao';
commit;
