-- D8 · teste automático completo — evidências pelos LOGS das funções (ClickHouse, conector Supabase "query_logs"; somente leitura).
-- Passe a janela do teste (iso_timestamp_start/end, no máximo 24 h). Não traz corpo nem token; o login aparece só como status.

-- L1 · cenário 2 (transporte): despachos do banco para a Edge do D1 e chamadas do ChatGPT da Joana no servidor de eventos
select timestamp, log_attributes['request.method'] as metodo, log_attributes['request.url'] as url,
       log_attributes['response.status_code'] as status, log_attributes['execution_time_ms'] as ms
from logs where source = 'function_edge_logs' and log_attributes['request.url'] like '%mcp-eventos-prova%'
order by timestamp;

-- L2 · cenários 4 e 5: a resposta pelo conector (mcp-estudio) e a tela do Renato buscando a conversa (estudio-joana, GET 200)
select timestamp, log_attributes['request.method'] as metodo, log_attributes['request.url'] as url,
       log_attributes['response.status_code'] as status, log_attributes['execution_time_ms'] as ms
from logs where source = 'function_edge_logs'
  and (log_attributes['request.url'] like '%estudio-joana/estudio/v1/%' or log_attributes['request.url'] like '%/mcp-estudio%')
order by timestamp;
