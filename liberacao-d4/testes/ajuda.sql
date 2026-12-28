-- só na bancada: faz o ato do Renato (login fictício dele) pela porta real central_liberacao
create function bancada.libera(modulo text, ex text[], aud text, conv text[], mais jsonb default '{}') returns jsonb language plpgsql as $$ begin
  perform set_config('request.jwt.claim.sub', (select valor #>> '{}' from joana_memoria.config where chave = 'renato_uid'), true);
  return public.central_liberacao('liberar', jsonb_build_object('projeto', 'mr', 'modulo', modulo, 'sistema_inteiro', modulo is null, 'repositorio', 'rf-sistemas/contas-por-empresa', 'executores', ex, 'auditor', aud, 'conversas', conv, 'dados', 'ficticios', 'dias', 30, 'motivo', 'piloto da NAFS em laboratório') || mais); end $$;
create function bancada.revoga() returns jsonb language plpgsql as $$ begin
  perform set_config('request.jwt.claim.sub', (select valor #>> '{}' from joana_memoria.config where chave = 'renato_uid'), true);
  return (select jsonb_agg(public.central_liberacao('revogar', jsonb_build_object('id', id, 'motivo', 'fim'))) from (select id from pts_hml.liberacoes where revogado_em is null) l); end $$;
-- troca a liberação em vigor mudando só o que for pedido; sem liberação, nada
create function bancada.troca(ex text[], aud text, conv text[]) returns void language plpgsql as $$ declare l pts_hml.liberacoes; r jsonb; begin
  select * into l from pts_hml.liberacoes where revogado_em is null; if l.id is null then return; end if; perform bancada.revoga();
  r := bancada.libera(l.modulo, coalesce(ex, l.executores), coalesce(aud, l.auditor), coalesce(conv, l.conversas)); if (r->>'status')::int <> 201 then raise exception '%', r; end if; end $$;
