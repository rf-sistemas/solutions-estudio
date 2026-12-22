-- D4 · S20 — conferência ANTES de aplicar, SÓ LEITURA. As três listas precisam vir vazias (ou com decisão tomada linha a linha).
-- 1) duas ordens ativas na mesma chave: d4_ordem_unica.sql se recusa a instalar enquanto houver
select 'ordens ativas repetidas' as conferencia, chave as item, string_agg(codigo || ' (' || estado || ')', ', ' order by id) as detalhe from pts_hml.d4_fila_classificada(now())
 where categoria in ('pendente_valida','em_andamento','duplicada','sem_validade_legado') group by chave having count(*) > 1
union all
-- 2) projeto com ordem viva e sem repositório de entrega na lista do S20-1 (as entregas dele passariam a ser recusadas)
select 'projeto fora da lista', t.projeto, string_agg(distinct f.codigo, ', ') from pts_hml.d4_fila_classificada(now()) f join pts_hml.tarefas t on t.id = f.tarefa
 where f.categoria in ('pendente_valida','em_andamento','duplicada','impedida','sem_validade_legado') and t.projeto not in ('sol','iap','teste') group by t.projeto
union all
-- 3) o cadastro oficial de projetos discorda da lista do S20-1
select 'cadastro diferente', p.id, p.repo from public.projetos p where (p.id = 'sol' and p.repo <> 'rf-sistemas/solutions-estudio') or (p.id = 'iap' and p.repo <> 'rf-sistemas/ia-propria-solutions');
