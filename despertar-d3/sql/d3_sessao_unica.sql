-- A-1 do parecer do D3 (ORD-20261224-7Y02L5F6) · ORD-20261224-J25R8P9L · LABORATÓRIO, NÃO APLICADO. Aplicar ANTES de d3_despertar.sql.
-- Defeito: d3_executar grava na CADEIA o 403 da segunda sessão. A cabeça (n, hash) anda sem a primeira saber, o próximo pedido dela
-- leva 409 e ela para. Esses 403 também gastam o teto de 12 pedidos por ciclo da primeira.
-- Correção: a recusa da sessão concorrente é decidida ANTES e guardada FORA da cadeia (d3_concorrentes, com mensagem e assinatura).
-- d3_executar, pts_central e central_ciclo ficam INTACTAS. Só muda uma linha de pts_d3: 'executar' passa pela barreira.
-- Também: vigia da ordem parada (a sessão relatou e sumiu), por um cron próprio que não dispara nada. Volta: d3_sessao_unica_volta.sql.
begin;
do $$ begin
  if to_regprocedure('pts_hml.d3_executar_sessao(jsonb)') is not null then raise exception 'PARAR: já instalado'; end if;
  -- os corpos auditados (d3-direto-edge.sql em 25bf7d2). Diferente disso, a troca abaixo não foi testada
  if (select md5(prosrc) from pg_proc where oid = to_regprocedure('pts_hml.d3_executar(jsonb)')) is distinct from '205b7b651752a0f32b6e8261601cfa90'
     or (select md5(prosrc) from pg_proc where oid = to_regprocedure('public.pts_d3(text,jsonb)')) is distinct from 'f40eff6b995fd15a79405173138dd149' then
    raise exception 'PARAR: d3_executar ou pts_d3 diferente da versão conferida'; end if;
end $$;

create table if not exists pts_hml.d3_concorrentes (id bigserial primary key, emissor text not null, ordem text not null, sessao text not null, sessao_dona text not null,
  chave_id text not null, op text not null, hash text not null unique check (hash ~ '^[0-9a-f]{64}$'), mensagem text not null, assinatura text not null, corpo bytea not null, em timestamptz not null default now());
revoke all on pts_hml.d3_concorrentes from public, anon, authenticated;
create or replace trigger so_acrescimo before update or delete on pts_hml.d3_concorrentes for each row execute function pts_hml._d3_so_acrescimo();
create or replace trigger so_acrescimo_t before truncate on pts_hml.d3_concorrentes for each statement execute function pts_hml._d3_so_acrescimo();

-- sessão dona da ordem no ciclo atual: MESMA regra de d3_executar (C-2). null = ninguém relatou ainda.
create function pts_hml._d3_sessao_dona(p_emissor text, p_codigo text) returns text language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select s.sessao from pts_hml.d3_registros_situacao s where s.emissor = p_emissor and s.ordem = p_codigo and s.situacao = 'valido' and s.op = 'fase' and s.resultado < 300
     and s.gravado_em >= coalesce((select max(x.em) from pts_hml.ordem_atividade x join pts_hml.ordens o on o.id = x.ordem where o.ordem_id = p_codigo and x.fase in ('emitida', 'acionamento', 'retomada')), '-infinity')
   order by s.n limit 1 $$;

create function pts_hml.d3_executar_sessao(p jsonb) returns jsonb language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare c jsonb; em text; at pts_hml.d3_documentos; dona text; r jsonb; oid_ bigint;
begin
  perform 1 from pts_hml.config where chave = 'd3_direto' for update;      -- a mesma fila de d3_executar
  c := pts_hml.cfg('d3_direto'); em := c->>'emissor'; at := pts_hml.d3_chave_ativa(em);
  -- só decide o que d3_executar aceitaria como autêntico; o resto segue para ela, que responde 401 como hoje
  if (c->'ativo') = 'true'::jsonb and at.chave_id = p->>'chave_id' and abs(extract(epoch from now() - (p->>'criado_em')::timestamptz)) <= 300
     and p->>'op' in ('fase', 'evento') and p->>'sessao' ~ '^[0-9a-f]{32}$' and p->>'hash' ~ '^[0-9a-f]{64}$' then
    dona := pts_hml._d3_sessao_dona(em, p->>'ordem');
    if dona <> p->>'sessao' then
      -- cadeia, nonces, teto da ordem e estado ficam como estavam; no máximo 12 recusas guardadas por ordem
      if (select count(*) from pts_hml.d3_concorrentes x where x.ordem = p->>'ordem') < 12 then
        insert into pts_hml.d3_concorrentes (emissor, ordem, sessao, sessao_dona, chave_id, op, hash, mensagem, assinatura, corpo)
          values (em, p->>'ordem', p->>'sessao', dona, p->>'chave_id', p->>'op', p->>'hash', p->>'mensagem', p->>'assinatura', decode(p->>'corpo_hex', 'hex')) on conflict (hash) do nothing;
      end if;
      select o.id into oid_ from pts_hml.ordens o where o.ordem_id = p->>'ordem';
      insert into pts_hml.alertas (chave, tipo, agente, ordem, detalhe) values ('d3concorrente:' || oid_ || ':' || dona, 'd3_sessao_concorrente', 'desenvolvedor-3', oid_,
        'outra sessão tentou relatar a ordem ' || (p->>'ordem') || ', que é da sessão ' || left(dona, 8) || '; recusada sem efeito') on conflict (chave) do nothing;
      -- mesmo formato das outras recusas sem registro (401 e 409): sem "d3", porque nada entrou na cadeia
      return jsonb_build_object('status', 403, 'erro', 'ordem vinculada a outra sessão até reabertura ou reacionamento');
    end if;
  end if;
  perform set_config('pts.d3_direto', '1', true);
  r := pts_hml.d3_executar(p);
  perform set_config('pts.d3_direto', '', true);
  return r;
end $$;

-- Enquanto so_ed25519 = false, o caminho antigo (HMAC) não informa a sessão: ordem já presa a uma sessão do canal direto não aceita fase por ele.
create function pts_hml._d3_fase_da_dona() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare em text := pts_hml.cfg('d3_direto')->>'emissor';
begin
  if new.por = em and coalesce(current_setting('pts.d3_direto', true), '') <> '1' and pts_hml._d3_sessao_dona(em, (select o.ordem_id from pts_hml.ordens o where o.id = new.ordem)) is not null then
    raise exception 'central: ordem vinculada a uma sessão do canal direto; fase por outro caminho recusada' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger d3_fase_da_dona before insert on pts_hml.ordem_atividade for each row when (new.agente = 'desenvolvedor-3') execute function pts_hml._d3_fase_da_dona();

-- Vigia: ordem do D3 que a Central DISPAROU e ficou sem andar além do prazo de sessão. Vira impedimento com alerta e decisão; NÃO dispara de novo.
-- Recuperação: classe 'reabrir', assinada, que abre outro ciclo (outra sessão pode assumir; a antiga passa a ser a concorrente).
-- 'acionada' continua com central_ciclo. Ordem do Modo M (Run now, sem acionamento) não é tocada.
create function pts_hml.d3_parada_ciclo() returns int language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare o pts_hml.ordens; n int := 0; prazo int := coalesce((pts_hml.cfg('d3_parada_min'))::text::int, 45); det text; ciclo int;
begin
  for o in select x.* from pts_hml.ordens x where x.para = 'desenvolvedor-3' and x.tipo <> 'controle' and (x.estado in ('recebida', 'em_execucao') or (x.estado = 'pendente' and not x.reacionar))
             and x.atualizada_em < now() - make_interval(mins => prazo) and exists (select 1 from pts_hml.acionamentos_central a where a.ordem = x.id) for update of x skip locked loop
    det := 'ordem ' || o.ordem_id || ' parada em "' || o.estado || '" há mais de ' || prazo || ' min; não foi disparada de novo. Para retomar: ordem assinada da classe reabrir';
    select count(*) into ciclo from pts_hml.ordem_atividade a where a.ordem = o.id and a.fase = 'retomada';
    perform pts_hml._fase(o.id, o.para, 'impedimento', 'central: ' || det, null, 'central');
    insert into pts_hml.alertas (chave, tipo, agente, ordem, detalhe) values ('d3parada:' || o.id || ':' || ciclo, 'd3_ordem_parada', o.para, o.id, det) on conflict (chave) do nothing;
    if not exists (select 1 from pts_hml.decisoes where tarefa = o.tarefa and motivo = 'agente_parado' and decidido_em is null) then
      insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (o.tarefa, 'agente_parado', det); end if;
    n := n + 1;
  end loop;
  return n;
end $$;
insert into pts_hml.config (chave, valor) values ('d3_parada_min', '45');
select cron.schedule('pts-hml-d3-parada', '*/2 * * * *', $c$select pts_hml.d3_parada_ciclo()$c$);

do $$ declare d text := pg_get_functiondef('public.pts_d3(text,jsonb)'::regprocedure); begin
  execute replace(d, 'return pts_hml.d3_executar(p);', 'return pts_hml.d3_executar_sessao(p);');
end $$;
revoke all on function pts_hml._d3_sessao_dona(text, text), pts_hml.d3_executar_sessao(jsonb), pts_hml._d3_fase_da_dona(), pts_hml.d3_parada_ciclo() from public, anon, authenticated;
commit;
