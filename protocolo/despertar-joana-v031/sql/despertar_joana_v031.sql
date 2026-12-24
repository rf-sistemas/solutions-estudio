-- DESPERTAR DA JOANA · v0.3.1 (D1, 24/12/2026, ORD-20261224-SJXLFKGA) — LABORATÓRIO, NÃO APLICADO NO HML.
-- Delta sobre o v0.3 (e085645). Só a família solutions.estudio.desenvolvedor. Troca trechos pontuais, com âncora conferida: se o banco
-- não tiver exatamente o v0.3, para com erro e nada muda. Não toca em public.prova_eventos (v0.2), assinaturas, gatilhos, RLS ou agenda.
--   L-A  endereço novo: o pendente passa para a assinatura nova quando nenhuma outra assinatura ativa da mesma pessoa responde por ele.
--        A primeira assinatura continua sem puxar o passado, e duas assinaturas ao mesmo tempo não repetem fato (DJ-13).
--   L-B  envio que nunca foi pego pela borda (0 tentativas: assinatura vencida entre a emissão e o despacho, ou pedido perdido) é pedido de novo.
--   L-C  envio encerrado (410, ou 5 tentativas) ganha nova chance quando a mesma assinatura é verificada de novo.
-- Volta: despertar_joana_v031_volta.sql (funções idênticas ao v0.3).
begin;
set local lock_timeout = '3s';

alter table prova_eventos.dev_envios add column pedidos int not null default 1, add column pedido_em timestamptz;
update prova_eventos.dev_envios d set pedido_em = v.criado_em from prova_eventos.envios v where v.event_id = d.event_id;
alter table prova_eventos.dev_envios alter column pedido_em set default clock_timestamp(), alter column pedido_em set not null;

-- a assinatura nova p_nova herda o fato? (só leitura) Exige: assinatura anterior da MESMA pessoa e do MESMO evento que já valia na hora do fato,
-- fato de até 48 h, e nenhuma outra assinatura ativa dela respondendo por ele (respondendo = já valia no fato ou já tem o envio, e não esgotou).
create function prova_eventos._dev_herda(p_nova text, p_atividade bigint) returns boolean language sql stable set search_path = prova_eventos, pg_temp as $$
  select exists (
    select 1 from prova_eventos.assinaturas a join prova_eventos.dev_fila q on q.atividade = p_atividade
     where a.id = p_nova and q.em > now() - interval '48 hours'
       and exists (select 1 from prova_eventos.assinaturas s where s.user_id = a.user_id and s.nome = a.nome and s.id <> a.id and s.verificada_em is not null and s.criada_em <= q.em)
       and not exists (select 1 from prova_eventos.assinaturas b where b.user_id = a.user_id and b.nome = a.nome and b.id <> a.id
             and b.cancelada_em is null and b.verificada_em is not null and b.refresh_before > now()
             and (b.criada_em <= q.em or exists (select 1 from prova_eventos.dev_envios d where d.assinatura = b.id and d.atividade = q.atividade))
             and not exists (select 1 from prova_eventos.dev_envios d join prova_eventos.envios v on v.event_id = d.event_id
                   where d.assinatura = b.id and d.atividade = q.atividade and v.entregue_em is null and (v.tentativas >= 5 or v.status_http = 413))))
$$;
-- número do aviso: 0 no primeiro; no herdado, quantos a pessoa já recebeu (até 2) — o endereço novo continua a contagem, não recomeça
create function prova_eventos._dev_numero(p_assinatura text, p_atividade bigint) returns int language sql stable set search_path = prova_eventos, pg_temp as $$
  select least(count(*), 2)::int from prova_eventos.dev_envios d join prova_eventos.envios v on v.event_id = d.event_id
    join prova_eventos.assinaturas s on s.id = d.assinatura join prova_eventos.assinaturas a on a.id = p_assinatura
   where d.atividade = p_atividade and s.user_id = a.user_id and s.nome = a.nome and s.id <> a.id and v.entregue_em is not null
     and not exists (select 1 from prova_eventos.dev_fila q where q.atividade = p_atividade and q.em >= a.criada_em)
$$;
revoke all on function prova_eventos._dev_herda(text, bigint), prova_eventos._dev_numero(text, bigint) from public, anon, authenticated, service_role;

do $$
declare d text; par text[]; trocas text[][] := array[
  -- L-A
  ['q.em >= a.criada_em and q.entrou_em', '(q.em >= a.criada_em or prova_eventos._dev_herda(a.id, q.atividade)) and q.entrou_em'],
  [E'order by q.atividade loop\n        eid :=', E'order by q.atividade loop\n        n := prova_eventos._dev_numero(a.id, f.atividade);\n        eid :='],
  ['f.atividade || ''|0'', ''utf8'')', 'f.atividade || ''|'' || n, ''utf8'')'],
  ['''lembrete'', 0), ''cursor''', '''lembrete'', n), ''cursor'''],
  ['values (eid, f.atividade, a.id, 0);', 'values (eid, f.atividade, a.id, n);'],
  -- lembrete de um envio pedido de novo conta da entrega, não da criação (senão o 1º lembrete sairia colado no aviso atrasado)
  ['min(v.criado_em) primeiro', 'case when max(d.pedidos) > 1 then min(v.entregue_em) else min(v.criado_em) end primeiro'],
  -- L-B e L-C: mesmo eventId e mesmo corpo, só um token novo; espera 2, 4, 8, 16, 32 e depois 60 min entre pedidos; até 48 h
  [E'  elsif op = ''lembrar'' then', $n$  elsif op = 'reenviar' then
    for x in select v.id, v.event_id from prova_eventos.dev_envios d join prova_eventos.envios v on v.event_id = d.event_id
               join prova_eventos.dev_fila q on q.atividade = d.atividade join prova_eventos.assinaturas s on s.id = d.assinatura
              where q.tratada_em is null and v.entregue_em is null and v.criado_em > now() - interval '48 hours'
                and s.cancelada_em is null and s.verificada_em is not null and s.refresh_before > now()
                and ((v.tentativas = 0 and d.pedido_em + make_interval(mins => least(power(2, least(d.pedidos, 6)), 60)::int) < clock_timestamp())
                  or (coalesce(v.status_http, 0) <> 413 and (v.status_http = 410 or v.tentativas >= 5) and s.verificada_em > d.pedido_em))
              order by v.id for update of v skip locked loop
      tok := encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'utf8')), 'hex');
      update prova_eventos.envios set token_sha = encode(sha256(convert_to(tok, 'utf8')), 'hex') where id = x.id;
      update prova_eventos.dev_envios set pedidos = pedidos + 1, pedido_em = clock_timestamp() where event_id = x.event_id;
      lista := lista || jsonb_build_object('envio', x.id, 'token', tok, 'event_id', x.event_id);
    end loop;
    return jsonb_build_object('envios', lista);

  elsif op = 'lembrar' then$n$]];
begin
  d := pg_get_functiondef('public.prova_eventos_dev(text, jsonb)'::regprocedure);
  foreach par slice 1 in array trocas loop
    if (length(d) - length(replace(d, par[1], ''))) / length(par[1]) <> 1 then raise exception 'v0.3.1: âncora não encontrada exatamente uma vez: %', left(par[1], 60); end if;
    d := replace(d, par[1], par[2]);
  end loop;
  execute d;
  d := pg_get_functiondef('public.prova_eventos_ciclo()'::regprocedure);
  par := array['(public.prova_eventos_dev(''emitir'', ''{}''::jsonb)->''envios'')', '(public.prova_eventos_dev(''reenviar'', ''{}''::jsonb)->''envios'') || (public.prova_eventos_dev(''emitir'', ''{}''::jsonb)->''envios'')'];
  if (length(d) - length(replace(d, par[1], ''))) / length(par[1]) <> 1 then raise exception 'v0.3.1: âncora do ciclo não encontrada exatamente uma vez'; end if;
  execute replace(d, par[1], par[2]);
end $$;
commit;
