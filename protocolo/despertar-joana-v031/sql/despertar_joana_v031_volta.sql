-- DESPERTAR DA JOANA · volta do v0.3.1: funções idênticas ao v0.3 (e085645). Envios e confirmações já gravados ficam.
-- Para voltar até o v0.2, rode esta primeiro e depois a despertar_joana_v03_volta.sql.
begin;
set local lock_timeout = '3s';
do $$
declare d text; par text[]; i int; j int; trocas text[][] := array[
  ['(q.em >= a.criada_em or prova_eventos._dev_herda(a.id, q.atividade)) and q.entrou_em', 'q.em >= a.criada_em and q.entrou_em'],
  [E'        n := prova_eventos._dev_numero(a.id, f.atividade);\n', ''],
  ['f.atividade || ''|'' || n, ''utf8'')', 'f.atividade || ''|0'', ''utf8'')'],
  ['''lembrete'', n), ''cursor''', '''lembrete'', 0), ''cursor'''],
  ['case when max(d.pedidos) > 1 then min(v.entregue_em) else min(v.criado_em) end primeiro', 'min(v.criado_em) primeiro'],
  ['values (eid, f.atividade, a.id, n);', 'values (eid, f.atividade, a.id, 0);']];
begin
  d := pg_get_functiondef('public.prova_eventos_dev(text, jsonb)'::regprocedure);
  i := strpos(d, '  elsif op = ''reenviar'' then'); j := strpos(d, '  elsif op = ''lembrar'' then');
  if i = 0 or j <= i then raise exception 'volta v0.3.1: trecho reenviar não encontrado'; end if;
  d := left(d, i - 1) || substr(d, j);
  foreach par slice 1 in array trocas loop
    if (length(d) - length(replace(d, par[1], ''))) / length(par[1]) <> 1 then raise exception 'volta v0.3.1: trecho não encontrado exatamente uma vez: %', left(par[1], 60); end if;
    d := replace(d, par[1], par[2]);
  end loop;
  execute d;
  d := pg_get_functiondef('public.prova_eventos_ciclo()'::regprocedure);
  par := array['(public.prova_eventos_dev(''reenviar'', ''{}''::jsonb)->''envios'') || ', ''];
  if (length(d) - length(replace(d, par[1], ''))) / length(par[1]) <> 1 then raise exception 'volta v0.3.1: trecho do ciclo não encontrado exatamente uma vez'; end if;
  execute replace(d, par[1], par[2]);
end $$;
drop function prova_eventos._dev_herda(text, bigint);
drop function prova_eventos._dev_numero(text, bigint);
alter table prova_eventos.dev_envios drop column pedidos, drop column pedido_em;
commit;
