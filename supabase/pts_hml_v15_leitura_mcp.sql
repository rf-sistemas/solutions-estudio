-- mcp-estudio v15 · leitura para a coordenação (DEV102, 20/12/2026) — PREPARADO, NÃO APLICADO.
-- Só LEITURA. Uma função nova, public.pts_central_leitura(op, p), só para service_role (o MCP da Joana já usa service_role).
-- Não altera pts_central, pts_central_janela, central_ciclo, gatilhos, tabelas nem dados.
--
--  op 'janela'  (M-3, B-2, P-6 do parecer D3 63dff03 e do parecer D5 e2ed4bb)
--     por canal: tipo, ativo, limite_dia, intervalo_min, acionamentos nas últimas 24 h (igual ao painel) e, para a janela vigente que
--     lista o agente, inicio, acionamentos desde o início e o último acionamento — A MESMA CONSULTA de acionar_checar
--     (count(*) e max(em) de acionamentos_central com em >= início da janela). Também a validade mínima configurada
--     (central_validade_min_min, padrão 25, como acionar_checar) e o total de ordens criadas no período do painel (dias 1..30)
--     com o aviso de que o painel corta em 200.
--  op 'abertas' (M-4, item 4 da ordem de 20/12 11h35)
--     ordens ABERTAS: estado pendente, acionada, recebida, em_execucao ou impedida; tipo <> 'controle'; dentro da validade.
--     Filtro opcional por para, tarefa e finalidade (formatos fechados). Devolve o TOTAL e até 100, das mais recentes. Sem texto da ordem;
--     de cada ordem vai a FINALIDADE (item 4, 20/12 12h41): o mesmo cálculo de pts_hml.d4_finalidade do D4 (1e0fdff: espaço só ASCII) — "[finalidade: x]"
--     no início do texto, em minúsculas; sem marca, o tipo. Assim o M-4 no MCP usa a mesma chave da trava definitiva no banco.
-- Volta: procedimentos/v15_leitura_volta.sql (drop da função). Nada mais a desfazer.
create or replace function public.pts_central_leitura(op text, p jsonb) returns jsonb language plpgsql stable security definer
set search_path = pts_hml, pg_temp as $$
declare d int; v_para text := p->>'para'; v_tarefa text := p->>'tarefa'; v_fin text := p->>'finalidade';
begin
  if op = 'janela' then
    d := coalesce(nullif(p->>'dias', '')::int, 7);
    if d not between 1 and 30 then return jsonb_build_object('status', 400, 'erro', 'dias de 1 a 30'); end if;
    return jsonb_build_object(
      'validade_min_min', coalesce((pts_hml.cfg('central_validade_min_min'))::text::int, 25),
      'ordens_no_periodo', jsonb_build_object('dias', d, 'total', (select count(*) from pts_hml.ordens o where o.criada_em > now() - make_interval(days => d)), 'limite_painel', 200),
      'canais', coalesce((select jsonb_agg(jsonb_build_object(
          'agente', c.agente, 'tipo', c.tipo, 'ativo', c.ativo, 'limite_dia', c.limite_dia, 'intervalo_min', c.intervalo_min,
          'acionamentos_24h', (select count(*) from pts_hml.acionamentos_central a where a.agente = c.agente and a.em > now() - interval '1 day'),
          'janela_inicio', j.inicio,
          'acionamentos_na_janela', case when j.inicio is null then null else (select count(*) from pts_hml.acionamentos_central a where a.agente = c.agente and a.em >= j.inicio) end,
          'ultimo_acionamento_na_janela_em', case when j.inicio is null then null else (select max(a.em) from pts_hml.acionamentos_central a where a.agente = c.agente and a.em >= j.inicio) end)
        order by c.agente)
        from pts_hml.canais c left join lateral (select jn.inicio from pts_hml.janelas jn where jn.encerrada_em is null and jn.fim > now() and jn.agentes ? c.agente limit 1) j on true), '[]'::jsonb));
  elsif op = 'abertas' then
    if v_para is not null and v_para !~ '^[a-z0-9][a-z0-9-]{0,39}$' then return jsonb_build_object('status', 400, 'erro', 'para fora do formato'); end if;
    if v_tarefa is not null and v_tarefa !~ '^TSK-[0-9]{8}-[0-9A-Z]{6}$' then return jsonb_build_object('status', 400, 'erro', 'tarefa fora do formato'); end if;
    if v_fin is not null and v_fin !~ '^([a-z0-9][a-z0-9_-]{0,39}|[?])$' then return jsonb_build_object('status', 400, 'erro', 'finalidade fora do formato'); end if;
    return (with ab as (select o.id, o.ordem_id, o.para, o.tarefa, o.tipo, o.estado, o.criada_em, o.expira_em,
                coalesce(substring(lower(coalesce(o.texto, '')) from '^[ \t\n\r\f\v]*\[finalidade:[ \t\n\r\f\v]*([a-z0-9][a-z0-9_-]{0,39})[ \t\n\r\f\v]*\]'), coalesce(o.tipo, '?')) as finalidade from pts_hml.ordens o
              where o.estado in ('pendente', 'acionada', 'recebida', 'em_execucao', 'impedida') and o.tipo <> 'controle'
                and (o.expira_em is null or o.expira_em > now()) and (v_para is null or o.para = v_para) and (v_tarefa is null or o.tarefa = v_tarefa)
                and (v_fin is null or coalesce(substring(lower(coalesce(o.texto, '')) from '^[ \t\n\r\f\v]*\[finalidade:[ \t\n\r\f\v]*([a-z0-9][a-z0-9_-]{0,39})[ \t\n\r\f\v]*\]'), coalesce(o.tipo, '?')) = v_fin))
      select jsonb_build_object('total', (select count(*) from ab),
        'ordens', coalesce((select jsonb_agg(jsonb_build_object('codigo', x.ordem_id, 'para', x.para, 'tarefa', x.tarefa, 'tipo', x.tipo, 'finalidade', x.finalidade, 'estado', x.estado, 'criada_em', x.criada_em, 'expira_em', x.expira_em) order by x.id desc)
                            from (select * from ab order by id desc limit 100) x), '[]'::jsonb)));
  end if;
  return jsonb_build_object('status', 400, 'erro', 'operação desconhecida');
end $$;
revoke all on function public.pts_central_leitura(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_central_leitura(text, jsonb) to service_role;
