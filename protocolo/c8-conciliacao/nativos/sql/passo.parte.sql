-- ---------- c8_nativos_passo: o caminho geral, UMA tarefa por chamada. INERTE sem c8_nativos; este delta não o agenda ----------
-- Só passa por aqui quem c8_nativos_vez aceita. Quem confere e grava é c8_conciliar, sem aceite para acionar ninguém.
-- A vez roda com o minuto. Erro ao AVALIAR uma tarefa a tira da fila; erro ao SIMULAR a da vez gasta só a vez dela. Os dois saem no resultado e como WARNING no log.
-- Falha no meio da GRAVAÇÃO continua sendo erro e desfaz tudo: a trava E-M3 do registro não aceita estado gravado dentro de bloco EXCEPTION.
create or replace function pts_hml.c8_nativos_passo() returns jsonb language plpgsql volatile security invoker set search_path = pts_hml, extensions, pg_temp as $$
declare n int; alvo text; vez text; erros jsonb; r jsonb;
begin
  if (pts_hml.cfg('c8_nativos') -> 'ligado') is distinct from 'true'::jsonb then return '{"status": 409, "motivo": "c8_nativos desligada (decisão do Renato)"}'; end if;
  with c as materialized (select t.id, pts_hml.c8_nativos_vez(t.id) as v from pts_hml.tarefas t where t.estado in ('atribuida', 'em_execucao', 'executada')),
    q as (select c.id, c.v->>'vez' as vez, row_number() over (order by c.id) - 1 as i, count(*) over () as n from c where c.v ? 'vez')
  select q.id, q.vez, q.n, (select jsonb_object_agg(c.id, c.v->'erro') from c where c.v ? 'erro') into alvo, vez, n, erros
    from (select 1) u left join q on q.i = floor(extract(epoch from now()) / 60)::bigint % q.n;
  if erros is not null then raise warning 'C-8 nativos: fora da fila por erro: %', left(erros::text, 1000); end if;
  if alvo is null then return jsonb_strip_nulls(jsonb_build_object('status', 200, 'motivo', 'nenhuma tarefa nativa à espera', 'com_erro', erros)); end if;
  if vez = 'conciliar' then
    begin r := pts_hml.c8_conciliar(alvo);   -- só simula: nada é gravado dentro deste bloco
    exception when others then
      raise warning 'C-8 nativos: erro ao simular %: % %', alvo, sqlstate, left(sqlerrm, 200);
      return jsonb_build_object('status', 500, 'tarefa', alvo, 'a_espera', n, 'falta', left(sqlstate || ' ' || sqlerrm, 200), 'com_erro', coalesce(erros, '{}'));
    end;
    r := pts_hml.c8_conciliar(alvo, true);
  else r := pts_hml.c8_rodada(alvo, true); end if;
  return jsonb_build_object('status', r->'status', 'tarefa', alvo, 'a_espera', n, 'falta', r->'falta', 'resultado', r - 'ordens', 'com_erro', coalesce(erros, '{}'));
end $$;
