-- C-3c (proposta do D1 ao D4, complementa a C-3b do D8): a resposta LIGADA a uma mensagem (dados.responde_a) fecha SÓ essa mensagem.
-- Com a C-3b, a resposta à 2ª mensagem ainda fecha a 1ª (que é anterior), e a 1ª fica sem resposta quando as respostas chegam fora de
-- ordem (2ª antes da 1ª), em mensagens simultâneas e na recuperação da 1ª depois de a 2ª ter sido respondida — provado nos cenários do D1
-- (v13/testes/cenarios.test.mjs, ALVO=v54c3b). Resposta SEM responde_a (ChatGPT antigo, comentar_demanda) continua fechando o fio, como hoje.
-- Aplicar sobre o D4 v5.4 (c7ad67c) puro; substitui a C-3b (não precisa das duas).
do $$ declare d text := pg_get_functiondef('estudio_joana._recebimento_evento()'::regprocedure);
  velho constant text := 'where protocolo = new.protocolo and exige_resposta and situacao = ''pendente'' and evento < new.seq;';
  novo constant text := 'where protocolo = new.protocolo and exige_resposta and situacao = ''pendente'' and evento < new.seq and (new.dados->>''responde_a'' is null or evento = (new.dados->>''responde_a'')::bigint);';
begin
  if position(novo in d) > 0 then return; end if;
  if position(velho in d) = 0 then raise exception 'C-3c: a regra do recebimento não é a do v5.4 conferido; nada aplicado'; end if;
  execute replace(d, velho, novo);
end $$;
