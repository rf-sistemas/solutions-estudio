-- PRÉ-VERIFICAÇÃO da A4 (v5.12 + v5.13) no pts_hml de HOMOLOGAÇÃO — UMA ÚNICA CONSULTA, só leitura.
-- Quem roda: o Renato, no SQL Editor do hml, DEPOIS do backup (passo 2 do roteiro) e ANTES de colar a v5.12.
-- Esperado: 9 linhas com ok = true e "total" = "9 de 9". Qualquer false = NÃO aplicar.
with v(n, item, ok) as (values
  (1, 'v5.10 aplicada (_central_impedir e janelas)', to_regprocedure('pts_hml._central_impedir(pts_hml.ordens,text,text)') is not null
        and to_regclass('pts_hml.janelas') is not null),
  (2, 'v5.11 aplicada (pts_central_v511 e central_travas)', to_regprocedure('public.pts_central_v511(text,jsonb)') is not null
        and to_regclass('pts_hml.central_travas') is not null),
  (3, 'v5.12 ainda não aplicada', to_regclass('pts_hml.fila_intervalo') is null),
  (4, 'v5.13 ainda não aplicada', to_regclass('pts_hml.eventos_maestro') is null),
  (5, 'nenhuma janela aberta', not exists (select 1 from pts_hml.janelas where encerrada_em is null and fim > now())),
  (6, 'nenhum acionamento em voo', not exists (select 1 from pts_hml.acionamentos_central where resultado = 'pendente')),
  (7, 'nenhuma ordem acionada, recebida ou em execução', not exists (select 1 from pts_hml.ordens where estado in ('acionada','recebida','em_execucao'))),
  (8, 'backup pts_hml_bkp_a4 feito (6 tabelas)', (select count(*) = 6 from pg_tables where schemaname = 'pts_hml_bkp_a4'
        and tablename in ('ordens','acionamentos_central','alertas','ordem_atividade','eventos','tarefas'))),
  (9, 'backup fechado (anon/authenticated sem acesso)', case when to_regnamespace('pts_hml_bkp_a4') is null then false
        else not has_schema_privilege('anon', 'pts_hml_bkp_a4', 'usage') and not has_schema_privilege('authenticated', 'pts_hml_bkp_a4', 'usage') end))
select n, item, coalesce(ok, false) as ok,
       count(*) filter (where coalesce(ok, false)) over () || ' de ' || count(*) over () as total
from v order by n;
