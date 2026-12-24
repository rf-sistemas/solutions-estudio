-- Volta da continuação por eventos: as duas funções da Central ficam idênticas às de antes (o teste compara o banco inteiro) e o resto sai.
-- Parar na hora, sem voltar: update pts_hml.config set valor = '{"ligado": false}' where chave = 'd1_continuacao'; e 'false' em d1_intervalo_por_conclusao.
begin;
do $$ declare x record; d text; a text := 'ult > now() - make_interval(mins => c.intervalo_min)'; b text := 'pts_hml.d1_no_intervalo(c.agente, ult, c.intervalo_min)';
begin
  for x in select * from (values ('public.pts_central(text,jsonb)', 1), ('public.pts_central_d4(text,jsonb)', 4)) v(f, n) loop
    d := pg_get_functiondef(x.f::regprocedure);
    if (length(d) - length(replace(d, b, ''))) / length(b) <> x.n then raise exception 'volta da continuação: % mudou depois da instalação; nada foi desfeito', x.f; end if;
    execute replace(d, b, a);
  end loop; end $$;
drop trigger d1_ce_campainha on prova_eventos.dev_fila;
drop function pts_hml.d1_ce_campainha(), public.pts_d1_continuacao(text, jsonb), pts_hml.d1_ce_ligado(), pts_hml.d1_no_intervalo(text, timestamptz, int), pts_hml.d1_sessao_encerrada(text);
drop table pts_hml.d1_ce_eventos;
delete from pts_hml.config where chave in ('d1_continuacao', 'd1_intervalo_por_conclusao');
commit;
