-- VOLTA do ajuste da comunicação (D4): as duas funções ficam idênticas às de antes. Nenhum dado muda. Rodar ANTES de canal_continuo_volta.sql.
begin;
set local lock_timeout = '3s';
do $$
declare d text; t text[]; trocas text[][] := array[
  ['public.prova_eventos_canal(text, jsonb)', $a$                where rc.situacao = 'pendente' and rc.exige_resposta and rc.disponivel_em >= c.desde$a$,
   $b$                where rc.situacao = 'pendente' and rc.exige_resposta and exists (select 1 from estudio_joana.eventos q where q.seq = rc.evento and q.autor = 'solicitante') and rc.disponivel_em >= c.desde$b$],
  ['public.prova_eventos_canal(text, jsonb)', $a$       where rc.situacao = 'pendente' and rc.exige_resposta group by rc.evento)$a$,
   $b$       where rc.situacao = 'pendente' and rc.exige_resposta and exists (select 1 from estudio_joana.eventos q where q.seq = rc.evento and q.autor = 'solicitante') group by rc.evento)$b$],
  ['public.estudio_joana(text, jsonb)', $a$    if not p ? 'responde_a' and coalesce(p->>'avulsa', '') <> 'true'
$a$, $b$    if not p ? 'responde_a' and coalesce(p->>'avulsa', '') = 'true' then   -- IC-2: a avulsa não encerra o que o solicitante espera
      perform pg_advisory_xact_lock(hashtext('estudio_joana.cadeia'));   -- toda mensagem que chega passa por esta trava: ou já se vê aqui, ou entra depois
      if exists (select 1 from estudio_joana.recebimento r0 join estudio_joana.eventos q on q.seq = r0.evento and q.autor = 'solicitante' where r0.protocolo = pd.protocolo and r0.exige_resposta and r0.situacao = 'pendente') then
        return jsonb_build_object('status', 409, 'erro', 'há mensagem do solicitante esperando resposta: ' || (select string_agg(r0.evento::text, ', ' order by r0.evento) from estudio_joana.recebimento r0 join estudio_joana.eventos q
          on q.seq = r0.evento and q.autor = 'solicitante' where r0.protocolo = pd.protocolo and r0.exige_resposta and r0.situacao = 'pendente') || '. Responda cada uma com responde_a; a avulsa a encerraria sem resposta'); end if;
    end if;
    if not p ? 'responde_a' and coalesce(p->>'avulsa', '') <> 'true'
$b$]];
begin
  if to_regprocedure('public.prova_eventos_canal(text, jsonb)') is null then raise exception 'volta fora de ordem: esta vem ANTES de canal_continuo_volta.sql'; end if;
  foreach t slice 1 in array trocas loop
    d := pg_get_functiondef(t[1]::regprocedure);
    if strpos(d, t[3]) = 0 and strpos(d, t[2]) > 0 then continue; end if;      -- este trecho já está sem o ajuste
    if (length(d) - length(replace(d, t[3], ''))) / length(t[3]) <> 1 then raise exception 'volta do ajuste: trecho não encontrado exatamente uma vez em %', t[1]; end if;
    execute replace(d, t[3], t[2]);
  end loop;
end $$;
commit;
