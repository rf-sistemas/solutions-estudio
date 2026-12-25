-- SÓ LEITURA. Rodar no HML antes de instalar. Não mostra texto de mensagem, segredo nem endereço.
-- 1) as três linhas têm de dar "ok"; senão, não instalar
select 'ciclo: trecho único' item, case when (length(d) - length(replace(d, t, ''))) / length(t) = 1 then 'ok' else 'NÃO INSTALAR' end resultado
  from (select pg_get_functiondef(to_regprocedure('public.prova_eventos_ciclo()')) d, '(public.prova_eventos(''emitir_estudio'', ''{}''::jsonb)->''envios'')'::text t) x
union all select 'leitura: trecho único', case when (length(d) - length(replace(d, t, ''))) / length(t) = 1 then 'ok' else 'NÃO INSTALAR' end
  from (select pg_get_functiondef(to_regprocedure('public.prova_eventos(text,jsonb)')) d, 'ev.seq = (p->>''seq'')::bigint and ev.tipo in (''pedido'', ''mensagem_solicitante'')'::text t) x
union all select 'canal D4 v5.5', case when to_regprocedure('estudio_joana.mensagem_respondida(text,bigint)') is not null then 'ok' else 'NÃO INSTALAR' end;
-- 2) o ChatGPT troca o endereço ao renovar? Uma linha por assinatura do evento de mensagens
select left(id, 12) assinatura, criada_em, verificada_em, refresh_before, cancelada_em, cancelada_em is null and refresh_before > now() ativa
  from prova_eventos.assinaturas where nome = 'solutions.estudio.mensagem' order by criada_em;
-- 3) mensagens sem resposta hoje: as "ultimas_24h" podem ser avisadas ao ligar; as anteriores ficam só listadas, para a Joana decidir
select count(*) filter (where disponivel_em > now() - interval '24 hours') ultimas_24h, count(*) filter (where disponivel_em <= now() - interval '24 hours') anteriores, min(disponivel_em) mais_antiga
  from estudio_joana.recebimento where situacao = 'pendente' and exige_resposta;
