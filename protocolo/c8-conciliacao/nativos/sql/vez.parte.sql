-- ---------- NOVO · c8_nativos_vez: esta tarefa tem vez no caminho geral? ----------
-- SÓ LEITURA. {"vez": "conciliar"} = ciclo nativo apto à espera de gravar; {"vez": "rodada"} = entrega nova aprovada à espera da nota; null = não tem vez.
-- Os dois ramos obedecem a repos e desde de c8_nativos: no primeiro, por c8_foco; no segundo, aqui, pela entrega NOVA. Chave com defeito não deixa entrar ninguém.
-- Erro inesperado fica NESTA tarefa: vira {"erro": …}, ela não entra na fila e as outras seguem. Diagnóstico: select id, pts_hml.c8_nativos_vez(id) from pts_hml.tarefas;
create function pts_hml.c8_nativos_vez(p_tarefa text) returns jsonb language plpgsql stable security invoker set search_path = pts_hml, extensions, pg_temp as $$
declare k jsonb; est text; r jsonb;
begin
  select estado into est from pts_hml.tarefas where id = p_tarefa;
  if est in ('atribuida', 'em_execucao') then return case when pts_hml.c8_foco(p_tarefa)->'nativo' = 'true'::jsonb then '{"vez": "conciliar"}'::jsonb end; end if;
  if est is distinct from 'executada' or not exists (select 1 from joana_memoria.intencoes y where y.tarefa = p_tarefa) then return null; end if;
  k := pts_hml.cfg('c8_nativos');
  if (jsonb_typeof(k) = 'object' and k->'ligado' = 'true'::jsonb and jsonb_typeof(k->'repos') = 'array' and k->>'desde' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$') is not true then return null; end if;
  r := pts_hml.c8_rodada(p_tarefa, false);
  if (r ? 'gravaria' and k->'repos' ? (r->>'repo') and (r->>'entregue_em')::timestamptz >= (k->>'desde')::timestamptz) is true then return '{"vez": "rodada"}'; end if;
  return null;
exception when others then return jsonb_build_object('erro', left(sqlstate || ' ' || sqlerrm, 200));
end $$;
revoke all on function pts_hml.c8_nativos_vez(text) from public, anon, authenticated, service_role;
