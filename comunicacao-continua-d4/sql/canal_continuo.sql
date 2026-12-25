-- COMUNICAÇÃO CONTÍNUA SOLUTIONS → JOANA (D4, 25/12/2026) — LABORATÓRIO, NÃO APLICADO NO HML. Instala DESLIGADO.
-- Liga duas peças que já existem: a caixa durável do canal (estudio_joana.recebimento, D4 v5.5) e o canal de eventos do D1 (prova_eventos).
-- Não há fila nova nem envio novo: quem decide o que falta avisar passa a ser a CAIXA, e não a hora em que a assinatura nasceu.
-- Muda só dois trechos do canal de eventos, com âncora conferida (senão para com erro e nada muda):
--   1. prova_eventos_ciclo: 'emitir_estudio' (v0.2) → prova_eventos_canal('emitir'). Desligado, ela chama o próprio 'emitir_estudio'.
--   2. prova_eventos, op 'mensagem': a Joana também lê o pedido de correção (hoje ele não gera aviso e a leitura dá 404).
-- NÃO toca na Central, no coordenador, na família solutions.estudio.desenvolvedor, na borda, na agenda nem no canal estudio_joana.
-- Pré-requisitos: eventos v0.2 + despertar v0.3 (com ou sem v0.3.1) e canal D4 v5.5. Ligar: ligar.sql. Volta: canal_continuo_volta.sql.
begin;
set local lock_timeout = '3s';

do $$ begin
  if to_regclass('estudio_joana.recebimento') is null then raise exception 'falta o canal D4 v5.5 (estudio_joana.recebimento)'; end if;
  if to_regclass('prova_eventos.envios') is null or to_regprocedure('public.prova_eventos_ciclo()') is null then raise exception 'falta o canal de eventos v0.2'; end if;
  if to_regclass('prova_eventos.canal_avisos') is not null then raise exception 'já instalado: nada mudou'; end if;
end $$;

create table prova_eventos.canal_config (
  id boolean primary key default true check (id), ligado boolean not null default false,
  desde timestamptz,                                              -- mensagem anterior a isto não é avisada; fixado na 1ª vez que liga
  prazo interval not null default '7 days', lote int not null default 20 check (lote between 1 and 100),
  esperas interval[] not null default '{10 minutes,30 minutes,4 hours,24 hours}');   -- lembretes: quanto esperar depois do último aviso aceito
insert into prova_eventos.canal_config default values;
-- um aviso = (mensagem, assinatura, número). Número 0 = 1º aviso; 1.. = lembretes
create table prova_eventos.canal_avisos (
  event_id text primary key, evento bigint not null, assinatura text not null,   -- sem FK de propósito: a limpeza das tabelas do D1 não pode depender desta
  aviso int not null default 0, pedidos int not null default 1, pedido_em timestamptz not null default clock_timestamp(), unique (evento, assinatura, aviso));
revoke all on prova_eventos.canal_config, prova_eventos.canal_avisos from public, anon, authenticated, service_role;

create function public.prova_eventos_canal(op text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = prova_eventos, pg_temp as $$
declare ev constant text := 'solutions.estudio.mensagem'; c prova_eventos.canal_config; a prova_eventos.assinaturas; e prova_eventos.envios; k prova_eventos.canal_avisos;
  m record; lista jsonb := '[]'::jsonb; eid text; corpo text; tok text; num int; ult timestamptz; cuida boolean; integral boolean; msg text; espera text;
begin
  select * into c from prova_eventos.canal_config;
  if op = 'emitir' then
    if not c.ligado then return public.prova_eventos('emitir_estudio', '{}'::jsonb); end if;
    begin
      if not pg_try_advisory_xact_lock(hashtext('prova_eventos.canal')) then return jsonb_build_object('envios', lista); end if;   -- outro ciclo já está nisto
      -- 1. o que a Joana escreveu por comentar_demanda só entra na conversa quando alguém lê o canal: sem tela aberta, o ciclo faz essa leitura.
      --    Espera curta por trava (menos que o detector de impasse): quem está respondendo tem preferência; o próximo ciclo tenta de novo.
      espera := current_setting('lock_timeout');
      begin
        perform set_config('lock_timeout', '500ms', true); perform estudio_joana._sincronizar_novidades(); perform set_config('lock_timeout', espera, true);
      exception when others then perform public.prova_eventos_canal('erro', jsonb_build_object('em', 'sincronizar', 'erro', sqlerrm)); end;
      -- 2. avisos que o v0.2 já mandou contam (instalação, período desligado)
      insert into prova_eventos.canal_avisos (event_id, evento, assinatura, aviso, pedido_em)
        select v.event_id, (v.corpo::jsonb #>> '{data,seq}')::bigint, v.assinatura, 0, v.criado_em from prova_eventos.envios v
          join prova_eventos.assinaturas s on s.id = v.assinatura and s.nome = ev
         where v.event_id like 'evt_est_%' and v.criado_em > now() - c.prazo and not exists (select 1 from prova_eventos.canal_avisos x where x.event_id = v.event_id)
        on conflict do nothing;
      -- 3. mensagem já respondida: o aviso que ainda não saiu deixa de ser tentado (o 'pendentes' do v0.2 para em 5 tentativas)
      update prova_eventos.envios v set tentativas = 5, erro = 'encerrado: a mensagem já foi respondida ou tratada'
        from prova_eventos.canal_avisos x join estudio_joana.recebimento rc on rc.evento = x.evento
       where v.event_id = x.event_id and v.entregue_em is null and v.tentativas < 5 and rc.situacao <> 'pendente';

      integral := to_regprocedure('joana_memoria._integral_cuida(text,bigint)') is not null;
      for m in select rc.evento, rc.protocolo, rc.tipo, rc.disponivel_em, rc.reservado_ate, pe.projeto
                 from estudio_joana.recebimento rc join estudio_joana.pedidos pe on pe.protocolo = rc.protocolo
                where rc.situacao = 'pendente' and rc.exige_resposta and rc.disponivel_em >= c.desde and rc.disponivel_em > now() - c.prazo
                  and not exists (select 1 from prova_eventos.canal_avisos x join prova_eventos.envios v on v.event_id = x.event_id
                                   where x.evento = rc.evento and v.confirmado_em is not null)
                order by rc.evento loop
        exit when jsonb_array_length(lista) >= c.lote;
        if integral then execute 'select joana_memoria._integral_cuida($1, $2)' into cuida using m.protocolo, m.evento; continue when cuida; end if;
        -- qual aviso falta? o seguinte ao último ACEITO (2xx), por qualquer assinatura
        select coalesce(max(x.aviso) + 1, 0), max(v.entregue_em) into num, ult from prova_eventos.canal_avisos x
          join prova_eventos.envios v on v.event_id = x.event_id where x.evento = m.evento and v.entregue_em is not null;
        if num > 0 then
          continue when num > cardinality(c.esperas) or clock_timestamp() < ult + c.esperas[num] or m.reservado_ate > clock_timestamp(); end if;
        -- UM destino por aviso: quem já está tentando; senão, a assinatura ativa mais nova que ainda não tentou; senão, uma que esgotou
        a := null; e := null; k := null;
        select s.* into a from prova_eventos.assinaturas s join public.mcp_acessos l on l.user_id = s.user_id and l.ativo and l.papel = 'joana'
          left join prova_eventos.canal_avisos x on x.evento = m.evento and x.assinatura = s.id and x.aviso = num
          left join prova_eventos.envios v on v.event_id = x.event_id
         where s.nome = ev and s.cancelada_em is null and s.verificada_em is not null and s.refresh_before > now()
         order by case when v.id is null then 1 when v.tentativas < 5 and coalesce(v.status_http, 0) not in (410, 413) then 0 else 2 end, s.criada_em desc limit 1;
        continue when a.id is null;                               -- sem assinatura: a mensagem espera na caixa
        select x.* into k from prova_eventos.canal_avisos x where x.evento = m.evento and x.assinatura = a.id and x.aviso = num;
        tok := encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'utf8')), 'hex');
        if k.event_id is not null then
          -- mesmo aviso, mesmo eventId e mesmo corpo, só um token novo. De 1 a 4 tentativas quem repete é o 'pendentes' do v0.2.
          select * into e from prova_eventos.envios where event_id = k.event_id for update;
          continue when e.status_http = 413
            or not ((e.tentativas = 0 and k.pedido_em + make_interval(mins => least(power(2, least(k.pedidos, 6)), 60)::int) < clock_timestamp())      -- pedido perdido
                 or (e.tentativas >= 5 or e.status_http = 410) and (a.verificada_em > k.pedido_em or k.pedido_em + interval '1 hour' < clock_timestamp()));   -- esgotado
          update prova_eventos.envios set token_sha = encode(sha256(convert_to(tok, 'utf8')), 'hex') where id = e.id;
          update prova_eventos.canal_avisos set pedidos = pedidos + 1, pedido_em = clock_timestamp() where event_id = k.event_id;
        else
          -- aviso 0 usa a MESMA fórmula do v0.2: o que ele já avisou nunca vira outro evento
          eid := 'evt_est_' || substr(encode(sha256(convert_to(a.id || '|' || m.protocolo || '|' || m.evento || case when num > 0 then '|' || num else '' end, 'utf8')), 'hex'), 1, 24);
          corpo := jsonb_build_object('eventId', eid, 'name', a.nome, 'timestamp', to_char(m.disponivel_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
            'data', jsonb_build_object('protocolo', m.protocolo, 'seq', m.evento, 'tipo', case when m.tipo = 'pedido' then 'pedido' else 'mensagem_solicitante' end,  -- o contrato só tem estes dois
              'projeto', m.projeto, 'em', to_char(m.disponivel_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')), 'cursor', null)::text;
          insert into prova_eventos.envios (event_id, assinatura, corpo, token_sha) values (eid, a.id, corpo, encode(sha256(convert_to(tok, 'utf8')), 'hex')) returning * into e;
          insert into prova_eventos.canal_avisos (event_id, evento, assinatura, aviso) values (eid, m.evento, a.id, num);
          update prova_eventos.envios v set tentativas = 5, erro = 'substituído: o aviso seguiu por outra assinatura' from prova_eventos.canal_avisos x
           where v.event_id = x.event_id and x.evento = m.evento and x.event_id <> eid and v.entregue_em is null and v.tentativas < 5;
        end if;
        lista := lista || jsonb_build_object('envio', e.id, 'token', tok, 'event_id', e.event_id);
      end loop;
      return jsonb_build_object('envios', lista);
    exception when others then
      -- a falha daqui nunca derruba o ciclo (nem o despertar do D1, que roda na mesma transação): registra e o v0.2 segue avisando
      get stacked diagnostics msg = message_text;
      perform public.prova_eventos_canal('erro', jsonb_build_object('em', 'emitir', 'erro', msg));
      return public.prova_eventos('emitir_estudio', '{}'::jsonb);
    end;

  elsif op = 'erro' then       -- o mesmo erro no máximo uma vez por hora
    msg := left((p->>'em') || ': ' || (p->>'erro'), 300);
    insert into prova_eventos.registro (metodo, detalhe) select 'canal_erro', msg
     where not exists (select 1 from prova_eventos.registro r where r.metodo = 'canal_erro' and r.detalhe = msg and r.em > now() - interval '1 hour');
    return '{}'::jsonb;

  elsif op in ('ligar', 'desligar') then
    update prova_eventos.canal_config set ligado = (op = 'ligar'),
      desde = case when op = 'ligar' then coalesce((p->>'desde')::timestamptz, desde, now() - interval '24 hours') else desde end returning * into c;
    return to_jsonb(c) - 'id';

  elsif op = 'situacao' then   -- só leitura, sem texto de mensagem, segredo ou endereço
    return (with x as (
      select rc.evento, rc.protocolo, rc.tipo, rc.disponivel_em, count(v.entregue_em) aceitos, bool_or(v.confirmado_em is not null) confirmada,
             max(coalesce(v.tentativas, 0)) filter (where v.entregue_em is null) tentativas, max(k2.aviso) filter (where v.entregue_em is not null) ultimo
        from estudio_joana.recebimento rc left join prova_eventos.canal_avisos k2 on k2.evento = rc.evento left join prova_eventos.envios v on v.event_id = k2.event_id
       where rc.situacao = 'pendente' and rc.exige_resposta group by rc.evento),
     y as (select x.*, case when x.confirmada then 'confirmada_sem_resposta' when c.desde is null or x.disponivel_em < c.desde then 'anterior_ao_inicio'
        when x.disponivel_em <= now() - c.prazo then 'fora_do_prazo' when x.ultimo >= cardinality(c.esperas) then 'lembretes_esgotados'
        when x.aceitos > 0 then 'avisada_sem_resposta' when x.tentativas > 0 then 'tentando' else 'aguardando_aviso' end estado from x)
     select jsonb_build_object('ligado', c.ligado, 'desde', c.desde,
       'assinatura_ativa_ate', (select max(s.refresh_before) from prova_eventos.assinaturas s where s.nome = ev and s.cancelada_em is null and s.verificada_em is not null and s.refresh_before > now()),
       'pendentes', (select count(*) from y), 'por_estado', coalesce((select jsonb_object_agg(z.estado, z.n) from (select estado, count(*) n from y group by 1) z), '{}'::jsonb),
       'mais_antiga', (select min(disponivel_em) from y),
       'mensagens', coalesce((select jsonb_agg(jsonb_build_object('protocolo', protocolo, 'seq', evento, 'tipo', tipo, 'em', disponivel_em, 'estado', estado, 'avisos_aceitos', aceitos) order by evento) from y), '[]'::jsonb)));
  end if;
  return jsonb_build_object('status', 400);
end $$;
revoke all on function public.prova_eventos_canal(text, jsonb) from public, anon, authenticated, service_role;

do $$
declare d text; t text[]; trocas text[][] := array[
  ['public.prova_eventos_ciclo()', '(public.prova_eventos(''emitir_estudio'', ''{}''::jsonb)->''envios'')', '(public.prova_eventos_canal(''emitir'', ''{}''::jsonb)->''envios'')'],
  ['public.prova_eventos(text, jsonb)', 'ev.seq = (p->>''seq'')::bigint and ev.tipo in (''pedido'', ''mensagem_solicitante'')', 'ev.seq = (p->>''seq'')::bigint and ev.tipo in (''pedido'', ''mensagem_solicitante'', ''correcao_solicitada'')']];
begin
  foreach t slice 1 in array trocas loop
    d := pg_get_functiondef(t[1]::regprocedure);
    if (length(d) - length(replace(d, t[2], ''))) / length(t[2]) <> 1 then raise exception 'canal contínuo: âncora não encontrada exatamente uma vez em %', t[1]; end if;
    execute replace(d, t[2], t[3]);
  end loop;
end $$;
commit;
