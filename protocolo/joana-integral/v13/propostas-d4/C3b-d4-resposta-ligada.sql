-- C-3b (proposta ao D4, provada só no laboratório do D8): a resposta LIGADA a uma mensagem (dados.responde_a, v5.2) só fecha essa
-- mensagem e as anteriores a ela — não as que chegaram DEPOIS dela. Hoje (v5.4, _recebimento_evento) qualquer resposta fecha todas as
-- pendentes com evento < seq da resposta ("fio da conversa"): com duas mensagens seguidas, a resposta da 1ª fecha a 2ª como
-- 'respondida' sem que ninguém a tenha respondido, e o responder da 2ª (responde_a) volta 200 ja_respondida sem gravar nada (I-05/I-06).
-- Resposta SEM responde_a (ChatGPT antigo, comentar_demanda importado) continua como hoje.
do $$ declare d text := pg_get_functiondef('estudio_joana._recebimento_evento()'::regprocedure);
  velho constant text := 'where protocolo = new.protocolo and exige_resposta and situacao = ''pendente'' and evento < new.seq;';
  novo constant text := 'where protocolo = new.protocolo and exige_resposta and situacao = ''pendente'' and evento < new.seq and evento <= coalesce((new.dados->>''responde_a'')::bigint, new.seq);';
begin
  if position(novo in d) > 0 then return; end if;
  if position(velho in d) = 0 then raise exception 'C-3b: a regra do recebimento mudou no D4; revisar a correção'; end if;
  execute replace(d, velho, novo);
end $$;
