-- SÓ LEITURA, depois de instalado: o que está sem resposta, em que estado, até quando vale a assinatura, e erros recentes. Sem texto de mensagem.
select jsonb_pretty(public.prova_eventos_canal('situacao'));
select em, detalhe from prova_eventos.registro where metodo = 'canal_erro' order by id desc limit 10;
