-- SÓ LEITURA. Tempos reais de cada aviso, dos últimos 7 dias, separando os trechos. Serve no v0.3 e no v0.3.1.
-- aceite_http = o ChatGPT respondeu 2xx ao webhook. NÃO é leitura. primeira_chamada = a primeira ferramenta do conector de EVENTOS usada pelo mesmo login depois
-- do aceite e antes do aviso seguinte. O registro não guarda o nome da ferramenta nem o eventId: com dois avisos próximos, a atribuição é aproximada, e uma leitura
-- feita pelo outro conector (central_atividade) não aparece. chamadas_no_servidor = 0 com aceite: nenhum pedido chegou, a parada foi antes do nosso servidor.
select q.atividade, q.ordem_codigo, d.lembrete, q.origem, q.em as fato, v.tentativas, v.status_http,
       round(extract(epoch from v.criado_em - q.em)::numeric, 2) as s_fato_emissao, round(extract(epoch from v.entregue_em - q.em)::numeric, 2) as s_fato_aceite_http,
       round(extract(epoch from c.primeira - v.entregue_em)::numeric, 2) as s_aceite_primeira_chamada, round(extract(epoch from c.primeira - q.em)::numeric, 2) as s_fato_primeira_chamada,
       round(extract(epoch from v.confirmado_em - q.em)::numeric, 2) as s_fato_confirmacao, c.chamadas as chamadas_no_servidor, v.obs like 'junto com %' as confirmado_por_outro
  from prova_eventos.dev_fila q join prova_eventos.dev_envios d on d.atividade = q.atividade join prova_eventos.envios v on v.event_id = d.event_id
  join prova_eventos.assinaturas s on s.id = d.assinatura
  left join lateral (select min(r.em) as primeira, count(*) as chamadas from prova_eventos.registro r where r.user_id = s.user_id and r.metodo = 'tools/call' and r.em >= v.entregue_em
       and r.em < coalesce((select min(v2.entregue_em) from prova_eventos.envios v2 join prova_eventos.assinaturas s2 on s2.id = v2.assinatura where s2.user_id = s.user_id and v2.entregue_em > v.entregue_em), 'infinity')) c on true
 where q.em > now() - interval '7 days' order by q.atividade, d.lembrete;
