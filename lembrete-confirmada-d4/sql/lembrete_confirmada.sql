-- CN-2 · LEMBRETE DA MENSAGEM CONFIRMADA E NÃO RESPONDIDA (D4, 25/12/2026) — LABORATÓRIO, NÃO APLICADO NO HML.
-- Achado do D3 (solutions-tests@ac537f9): confirmado o aviso, a mensagem sem resposta não era lembrada e prendia, sem alerta, os avisos da coordenação.
-- Agora ela segue a mesma régua das outras (canal_config.esperas: 10 min, 30 min, 4 h e 24 h; no máximo 4 lembretes), contada da confirmação.
-- Para quando a mensagem é respondida ou tratada. Muda SÓ public.prova_eventos_canal (D4). Não cria tabela, coluna, agenda nem envio paralelo, e não liga nada.
-- Aplicar DEPOIS dos 19 passos do pacote 8712f73 (ou, no mínimo, de canal_continuo.sql). Volta: lembrete_confirmada_volta.sql, ANTES das voltas do pacote.
begin;
set local lock_timeout = '3s';
do $$
declare d text; t text[]; trocas text[][] := array[
  [$a$
                  and not exists (select 1 from prova_eventos.canal_avisos x join prova_eventos.envios v on v.event_id = x.event_id
                                   where x.evento = rc.evento and v.confirmado_em is not null)
                order by rc.evento loop$a$,
   $b$
                order by rc.evento loop   -- CN-2: confirmada e sem resposta também é lembrada$b$],
  [$a$        select coalesce(max(x.aviso) + 1, 0), max(v.entregue_em) into num, ult from prova_eventos.canal_avisos x
          join prova_eventos.envios v on v.event_id = x.event_id where x.evento = m.evento and v.entregue_em is not null;$a$,
   $b$        -- CN-2: aviso confirmado chegou, mesmo que o 2xx tenha se perdido; e a espera do lembrete conta da confirmação, se ela veio depois
        select coalesce(max(x.aviso) + 1, 0), max(greatest(v.entregue_em, v.confirmado_em)) into num, ult from prova_eventos.canal_avisos x
          join prova_eventos.envios v on v.event_id = x.event_id where x.evento = m.evento and (v.entregue_em is not null or v.confirmado_em is not null);$b$],
  [$a$
      integral := to_regprocedure('joana_memoria._integral_cuida(text,bigint)') is not null;$a$,
   $b$
      -- CN-2: aviso já confirmado cujo 2xx se perdeu: o 'pendentes' do v0.2 não o entrega outra vez
      update prova_eventos.envios v set tentativas = 5, erro = 'encerrado: a Joana já confirmou este aviso'
        from prova_eventos.canal_avisos x where v.event_id = x.event_id and v.confirmado_em is not null and v.entregue_em is null and v.tentativas < 5;
      integral := to_regprocedure('joana_memoria._integral_cuida(text,bigint)') is not null;$b$],
  [$a$max(k2.aviso) filter (where v.entregue_em is not null) ultimo$a$,
   $b$max(k2.aviso) filter (where v.entregue_em is not null or v.confirmado_em is not null) ultimo$b$],
  [$a$case when x.confirmada then 'confirmada_sem_resposta' when c.desde is null$a$,
   $b$case when c.desde is null$b$],
  [$a$when x.ultimo >= cardinality(c.esperas) then 'lembretes_esgotados'
$a$,
   $b$when x.ultimo >= cardinality(c.esperas) then 'lembretes_esgotados' when x.confirmada then 'confirmada_sem_resposta'
$b$]];
begin
  if to_regprocedure('public.prova_eventos_canal(text, jsonb)') is null then raise exception 'falta a comunicação contínua (canal_continuo.sql)'; end if;
  d := pg_get_functiondef('public.prova_eventos_canal(text, jsonb)'::regprocedure);
  if strpos(d, 'CN-2:') > 0 then raise exception 'já instalado: nada mudou'; end if;
  foreach t slice 1 in array trocas loop
    if (length(d) - length(replace(d, t[1], ''))) / length(t[1]) <> 1 then raise exception 'CN-2: âncora não encontrada exatamente uma vez: %', left(btrim(t[1], E' \n'), 60); end if;
    d := replace(d, t[1], t[2]);
  end loop;
  execute d;
end $$;
commit;
