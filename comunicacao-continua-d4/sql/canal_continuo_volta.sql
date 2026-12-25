-- VOLTA da comunicação contínua (D4): ciclo e leitura idênticos aos de antes. Mensagens, respostas, envios e confirmações já gravados ficam.
begin;
set local lock_timeout = '3s';
do $$
declare d text; t text[]; trocas text[][] := array[
  ['public.prova_eventos_ciclo()', '(public.prova_eventos_canal(''emitir'', ''{}''::jsonb)->''envios'')', '(public.prova_eventos(''emitir_estudio'', ''{}''::jsonb)->''envios'')'],
  ['public.prova_eventos(text, jsonb)', 'ev.tipo in (''pedido'', ''mensagem_solicitante'', ''correcao_solicitada'')', 'ev.tipo in (''pedido'', ''mensagem_solicitante'')']];
begin
  foreach t slice 1 in array trocas loop
    d := pg_get_functiondef(t[1]::regprocedure);
    if strpos(d, t[2]) = 0 and strpos(d, t[3]) > 0 then continue; end if;      -- a volta do v0.3 do D1 já regravou o ciclo do v0.2
    if (length(d) - length(replace(d, t[2], ''))) / length(t[2]) <> 1 then raise exception 'volta: trecho não encontrado exatamente uma vez em %', t[1]; end if;
    execute replace(d, t[2], t[3]);
  end loop;
end $$;
drop function public.prova_eventos_canal(text, jsonb);
drop table prova_eventos.canal_avisos, prova_eventos.canal_config;
commit;
