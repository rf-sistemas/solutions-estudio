-- D8 · indicadores M1–M4 — LOGS das funções para M4 (tela), o custo HTTP do MCP e o despacho (ClickHouse, conector Supabase
-- "query_logs"; somente leitura). Passe a janela do teste (iso_timestamp_start/end, no máximo 24 h). Salve a saída como logs.json e
-- entregue ao indicadores.mjs (--logs). Não traz corpo, token nem pessoa: só hora, método, caminho, status e duração.
select timestamp as em, log_attributes['request.method'] as metodo,
       replaceRegexpAll(log_attributes['request.url'], '^https://[^/]+/functions/v1', '') as url,
       log_attributes['response.status_code'] as status, log_attributes['execution_time_ms'] as ms
from logs
where source = 'function_edge_logs'
  and ((log_attributes['request.url'] like '%estudio-joana/estudio/v1/pedidos/DEM-%' and log_attributes['request.method'] = 'GET')
       or log_attributes['request.url'] like '%/mcp-estudio%' or log_attributes['request.url'] like '%mcp-eventos-prova%')
order by timestamp;
