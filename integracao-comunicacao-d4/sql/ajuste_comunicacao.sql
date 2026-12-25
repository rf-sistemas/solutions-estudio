-- AJUSTE DA COMUNICAÇÃO NO CONJUNTO (D4, 25/12/2026) — LABORATÓRIO, NÃO APLICADO NO HML. Dois defeitos que só aparecem com as peças juntas:
--   IC-1  o parecer CORRIGIR do D3 entra na caixa da conversa e a comunicação contínua o anunciava à Joana como se fosse mensagem do solicitante.
--         Passa a avisar tudo o que espera resposta, menos o que veio do REVISOR. A conclusão do D3 continua chegando pelo despertar do D1.
--         CN-1 (parecer D3 ac537f9): a correção que o Renato pede na comparação visual é gravada com autor 'servidor' e tem de ser avisada.
--   IC-2  uma mensagem "avulsa" da Joana (por iniciativa dela, ex.: ao saber de uma entrega) encerrava, sem resposta, a mensagem do solicitante que
--         ainda esperava. Passa a ser recusada (409, nada gravado), com os números das mensagens abertas para ela usar em responde_a.
--         É o que a ferramenta já diz: avulsa vale "quando não há mensagem pendente no pedido". A coordenação já esperava por conta própria.
-- Troca só trechos com âncora conferida, em duas funções do D4: prova_eventos_canal (f7c38a9) e estudio_joana (v5.5). Nada do D1 muda.
-- Aplicar DEPOIS de canal_continuo.sql. Volta: ajuste_comunicacao_volta.sql, ANTES de canal_continuo_volta.sql.
begin;
set local lock_timeout = '3s';
do $$
declare d text; t text[]; n int := 0; trocas text[][] := array[
  ['public.prova_eventos_canal(text, jsonb)', $a$                where rc.situacao = 'pendente' and rc.exige_resposta and rc.disponivel_em >= c.desde$a$,
   $b$                where rc.situacao = 'pendente' and rc.exige_resposta and exists (select 1 from estudio_joana.eventos q where q.seq = rc.evento and q.autor <> 'revisor') and rc.disponivel_em >= c.desde$b$],
  ['public.prova_eventos_canal(text, jsonb)', $a$       where rc.situacao = 'pendente' and rc.exige_resposta group by rc.evento)$a$,
   $b$       where rc.situacao = 'pendente' and rc.exige_resposta and exists (select 1 from estudio_joana.eventos q where q.seq = rc.evento and q.autor <> 'revisor') group by rc.evento)$b$],
  ['public.estudio_joana(text, jsonb)', $a$    if not p ? 'responde_a' and coalesce(p->>'avulsa', '') <> 'true'
$a$, $b$    if not p ? 'responde_a' and coalesce(p->>'avulsa', '') = 'true' then   -- IC-2: a avulsa não encerra o que o solicitante espera
      perform pg_advisory_xact_lock(hashtext('estudio_joana.cadeia'));   -- toda mensagem que chega passa por esta trava: ou já se vê aqui, ou entra depois
      if exists (select 1 from estudio_joana.recebimento r0 join estudio_joana.eventos q on q.seq = r0.evento and q.autor <> 'revisor' where r0.protocolo = pd.protocolo and r0.exige_resposta and r0.situacao = 'pendente') then
        return jsonb_build_object('status', 409, 'erro', 'há mensagem do solicitante esperando resposta: ' || (select string_agg(r0.evento::text, ', ' order by r0.evento) from estudio_joana.recebimento r0 join estudio_joana.eventos q
          on q.seq = r0.evento and q.autor <> 'revisor' where r0.protocolo = pd.protocolo and r0.exige_resposta and r0.situacao = 'pendente') || '. Responda cada uma com responde_a; a avulsa a encerraria sem resposta'); end if;
    end if;
    if not p ? 'responde_a' and coalesce(p->>'avulsa', '') <> 'true'
$b$]];
begin
  if to_regprocedure('public.prova_eventos_canal(text, jsonb)') is null then raise exception 'falta a comunicação contínua (canal_continuo.sql)'; end if;
  foreach t slice 1 in array trocas loop
    d := pg_get_functiondef(t[1]::regprocedure);
    if strpos(d, t[3]) > 0 then continue; end if;      -- este trecho já está ajustado (só o outro arquivo foi reaplicado)
    if (length(d) - length(replace(d, t[2], ''))) / length(t[2]) <> 1 then raise exception 'ajuste da comunicação: âncora não encontrada exatamente uma vez em %', t[1]; end if;
    execute replace(d, t[2], t[3]); n := n + 1;
  end loop;
  if n = 0 then raise exception 'já instalado: nada mudou'; end if;
end $$;
commit;
