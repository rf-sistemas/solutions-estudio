-- volta da C-3c: a regra do D4 v5.4 como está (qualquer resposta fecha todas as pendentes anteriores a ela)
do $$ declare d text := pg_get_functiondef('estudio_joana._recebimento_evento()'::regprocedure);
  velho constant text := 'where protocolo = new.protocolo and exige_resposta and situacao = ''pendente'' and evento < new.seq;';
  novo constant text := 'where protocolo = new.protocolo and exige_resposta and situacao = ''pendente'' and evento < new.seq and (new.dados->>''responde_a'' is null or evento = (new.dados->>''responde_a'')::bigint);';
begin if position(novo in d) > 0 then execute replace(d, novo, velho); end if; end $$;
