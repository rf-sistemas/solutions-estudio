-- volta da C-3b (laboratório): a regra do D4 v5.4 como está
do $$ declare d text := pg_get_functiondef('estudio_joana._recebimento_evento()'::regprocedure);
  velho constant text := 'where protocolo = new.protocolo and exige_resposta and situacao = ''pendente'' and evento < new.seq;';
  novo constant text := 'where protocolo = new.protocolo and exige_resposta and situacao = ''pendente'' and evento < new.seq and evento <= coalesce((new.dados->>''responde_a'')::bigint, new.seq);';
begin if position(novo in d) > 0 then execute replace(d, novo, velho); end if; end $$;
