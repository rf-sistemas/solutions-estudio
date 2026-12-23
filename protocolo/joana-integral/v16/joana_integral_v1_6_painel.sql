-- Joana integral v1.6 · PAINEL DO SOLUTIONS para a Joana do Estúdio (D1, 22/12/2026). PROPOSTA, NÃO APLICADA. Sobre a v1.5 (RC5).
-- Achado da homologação física da RC5: a Joana do Estúdio responde rápido (1–3 s) mas só recebia as 5 linhas de instrução, a memória
-- aprovada (0 itens no HML) e a conversa do pedido. Nada de regras, Maestro (PTS), desenvolvedores ou demandas.
-- Esta versão NÃO muda nenhuma função existente nem o canal: cria uma porta SÓ DE LEITURA, que a função chama EM PARALELO com o
-- 'contexto' (latência ~ igual). Fontes, cada uma conferida na hora (to_regclass), com limite de tamanho:
--   regras        public.regras (status vigente)                      → regras do ecossistema
--   equipe        pts_hml.agentes (sem os agentes *-teste)             → situação e último sinal de cada desenvolvedor/agente
--   maestro       pts_hml.tarefas                                      → contagem por estado + tarefas abertas (Maestro/PTS)
--   demandas      public.demandas (não concluídas)                    → fila de demandas da Joana
--   sugestoes     maestro.sugestoes, se existir                       → sugestões do Maestro (fase 2 do D1), quando implantado
-- op 'painel'   → resumo para TODA resposta (cabe em ~1,5 mil tokens)
-- op 'consulta' → detalhe sob demanda (ferramenta consultar_maestro; só quando ferramentas = true): tarefa, executor, estado, projeto
-- Só o service_role (a função do Estúdio) executa. Nada é gravado.
begin;
do $$ begin
  if to_regprocedure('public.joana_integral(text,jsonb)') is null or to_regprocedure('joana_memoria._servico()') is null
     or to_regprocedure('joana_memoria._anexos_da_mensagem(text,bigint)') is null then
    raise exception 'v1.5 ausente: nada aplicado'; end if;
end $$;

create or replace function public.joana_integral_painel(op text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql stable
  security definer set search_path = joana_memoria, public, pg_temp as $$
declare r jsonb := '{}'::jsonb; t jsonb; lim int; aberto text[] := array['criada','atribuida','aceita','em_execucao','aguardando_aprovacao','erro','bloqueada','em_revisao','correcao'];
begin
  if not joana_memoria._servico() then return jsonb_build_object('status', 403, 'erro', 'só a função do Estúdio'); end if;
  if p is null or jsonb_typeof(p) <> 'object' then p := '{}'::jsonb; end if;

  if op = 'painel' then
    if to_regclass('public.regras') is not null then
      execute $q$ select coalesce(jsonb_agg(jsonb_build_object('titulo', titulo, 'texto', left(texto, 1200), 'escopo', escopo, 'projeto', projeto)
                  order by (escopo = 'ecossistema') desc, criado_em), '[]') from public.regras where status = 'vigente' $q$ into t;
      r := r || jsonb_build_object('regras', t);
    end if;
    if to_regclass('pts_hml.agentes') is not null then
      execute $q$ select coalesce(jsonb_agg(jsonb_build_object('id', id, 'ativo', ativo, 'situacao', situacao, 'modo', modo, 'ultimo_sinal', ultimo_batimento)
                  order by ativo desc, id), '[]') from pts_hml.agentes where id !~ '-teste$' $q$ into t;
      r := r || jsonb_build_object('equipe', t);
    end if;
    if to_regclass('pts_hml.tarefas') is not null then
      execute $q$ select jsonb_build_object(
                    'por_estado', (select coalesce(jsonb_object_agg(estado, n), '{}') from (select estado, count(*) n from pts_hml.tarefas group by 1) x),
                    'abertas', (select coalesce(jsonb_agg(x order by x.atualizado desc), '[]') from (
                       select id, projeto, estado, executor, revisor, left(coalesce(envelope #>> '{tarefa,titulo}', ''), 120) titulo,
                              (envelope #>> '{tarefa,demanda}') demanda, left(coalesce(bloqueio::text, ''), 160) bloqueio, atualizado_em atualizado
                         from pts_hml.tarefas where estado = any($1) and executor !~ '-teste$'
                        order by atualizado_em desc limit 12) x),
                    'ultima_atualizacao', (select max(atualizado_em) from pts_hml.tarefas)) $q$ into t using aberto;
      r := r || jsonb_build_object('maestro', t);
    end if;
    if to_regclass('public.demandas') is not null then
      execute $q$ select coalesce(jsonb_agg(x order by x.atualizado desc), '[]') from (
                   select id, projeto, left(titulo, 120) titulo, tipo, prioridade, status, atualizado_em atualizado
                     from public.demandas where status <> 'concluida' order by atualizado_em desc limit 10) x $q$ into t;
      r := r || jsonb_build_object('demandas', t);
    end if;
    if to_regclass('maestro.sugestoes') is not null then
      execute $q$ select coalesce(jsonb_agg(to_jsonb(s) order by s.id desc), '[]') from (select * from maestro.sugestoes order by id desc limit 8) s $q$ into t;
      r := r || jsonb_build_object('sugestoes_maestro', t);
    end if;
    return jsonb_build_object('status', 200, 'em', now()) || r;

  elsif op = 'consulta' then   -- ferramenta consultar_maestro: filtros opcionais, até 15 tarefas com descrição e histórico curto
    if to_regclass('pts_hml.tarefas') is null then return jsonb_build_object('status', 404, 'erro', 'Maestro (PTS) indisponível neste ambiente'); end if;
    lim := least(greatest(coalesce((p->>'limite')::int, 10), 1), 15);
    execute $q$ select coalesce(jsonb_agg(x order by x.atualizado desc), '[]') from (
                 select id, projeto, estado, executor, revisor, (envelope #>> '{tarefa,titulo}') titulo, left(coalesce(envelope #>> '{tarefa,descricao}', ''), 600) descricao,
                        (envelope #>> '{tarefa,demanda}') demanda, left(coalesce(bloqueio::text, ''), 300) bloqueio, tentativas, custo_usd,
                        (select coalesce(jsonb_agg(h order by (h->>'seq')::int desc), '[]') from (select h from jsonb_array_elements(coalesce(envelope #> '{status,historico}', '[]')) h
                           order by (h->>'seq')::int desc limit 5) z) historico, criado_em criada, atualizado_em atualizado
                   from pts_hml.tarefas
                  where ($1 is null or id = $1) and ($2 is null or executor = $2) and ($3 is null or estado = $3) and ($4 is null or projeto = $4)
                  order by atualizado_em desc limit $5) x $q$
      into t using nullif(p->>'tarefa', ''), nullif(p->>'executor', ''), nullif(p->>'estado', ''), nullif(p->>'projeto', ''), lim;
    return jsonb_build_object('status', 200, 'tarefas', t);
  end if;
  return jsonb_build_object('status', 400, 'erro', 'operação desconhecida');
end $$;
revoke all on function public.joana_integral_painel(text, jsonb) from public, anon, authenticated;
grant execute on function public.joana_integral_painel(text, jsonb) to service_role;
commit;
