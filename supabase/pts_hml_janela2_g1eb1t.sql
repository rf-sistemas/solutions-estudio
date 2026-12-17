-- Central · janela personalizada (TSK-20261217-G1EB1T, 17/12/2026) — PREPARADO, NÃO APLICADO.
-- Base: v5.10 no ar em 17/12/2026. Aditivo e independente das migrações pendentes v5.11..v5.15, que reescrevem public.pts_central:
-- esta migração NÃO toca pts_central nem central_ciclo; a regra nova mora em pts_central_janela e num GATILHO em
-- acionamentos_central, que vale para qualquer caminho (painel, ciclo, MCP da Joana e qualquer pts_central futuro).
--
-- O que muda
--  1. Política por agente (pts_hml.config 'central_politica', decisão humana): teto das últimas 24 h, máximo por janela,
--     custo estimado por acionamento, orçamento das 24 h e bloqueio. Sem política, com valor fora dos limites duros ou com custo/
--     orçamento ausente, o agente NÃO é acionado (não verificável = não aciona). Não existe modo ilimitado.
--  2. Dois contadores separados: (a) acionamentos autorizados NA JANELA (assinados); (b) teto das ÚLTIMAS 24 h, contado na
--     tabela acionamentos_central e que não zera ao fechar e reabrir janela. O saldo real é o menor dos dois (e do orçamento).
--  3. Janela de 1 a 24 h, em qualquer horário (o texto assinado JANELA/2 leva agentes, quantidade, teto24 visto, escopo e validade).
--  4. Abrir confere tudo de novo no banco, com trava: agente bloqueado, política diferente da assinada, saldo insuficiente,
--     orçamento insuficiente → recusa com motivo. Abrir NÃO muda o limite_dia do canal e NÃO reativa ordens antigas.
--  5. Gatilho acionamento_guarda (BEFORE INSERT, trava por agente): só deixa gravar acionamento com janela aberta que liste o
--     agente, dentro do escopo, dentro da quantidade da janela, do teto 24 h e do orçamento, e com o agente não bloqueado.
--  6. Ciclo: além de fechar no fim e quando o trabalho termina, fecha se um agente da janela for bloqueado pela política.
--  7. 'avaliar': a função pergunta ANTES do /fire e, se não puder, a ordem vira impedimento com o motivo (sem acionar).
--  8. 'situacao' devolve o saldo real por agente (usados 24 h, teto, saldo, libera em, orçamento, bloqueio).
-- Volta: supabase/procedimentos/g1eb1t_volta_janela2.sql
begin;

-- 1. política (decisão humana; valores iniciais = os tetos vigentes: D1 12/24 h; D2 e D3 BLOQUEADOS)
insert into pts_hml.config (chave, valor) values ('central_politica', '{
  "dev1-claude":     {"teto_24h": 12, "max_janela": 12, "custo_brl_acionamento": 0, "orcamento_brl_24h": 0, "bloqueado": false,
                      "obs": "rotina do D1 no plano Claude já contratado: sem despesa por acionamento"},
  "desenvolvedor-2": {"teto_24h": 12, "max_janela": 12, "custo_brl_acionamento": 0, "orcamento_brl_24h": 0, "bloqueado": true,
                      "motivo": "D2/Maestro bloqueado até decisão do Renato"},
  "desenvolvedor-3": {"teto_24h": 6,  "max_janela": 6,  "custo_brl_acionamento": 0, "orcamento_brl_24h": 0, "bloqueado": true,
                      "motivo": "canal antigo do D3 bloqueado: D3 só pelo canal segregado, depois da autorização"}
}'::jsonb) on conflict (chave) do nothing;

-- 2. a janela guarda o que foi assinado (imutável como o resto)
alter table pts_hml.janelas add column if not exists versao text not null default 'JANELA/1';
alter table pts_hml.janelas add column if not exists escopo jsonb;      -- null = qualquer tarefa ("escopo *" assinado)
alter table pts_hml.janelas add column if not exists teto24 jsonb;      -- teto das 24 h que o Renato viu e assinou

create or replace function pts_hml._janela_imutavel() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'janela não se apaga'; end if;
  if old.encerrada_em is not null or new.ordem_id <> old.ordem_id or new.ord <> old.ord or new.agentes <> old.agentes or new.fim <> old.fim or new.inicio <> old.inicio
     or new.versao is distinct from old.versao or new.escopo is distinct from old.escopo or new.teto24 is distinct from old.teto24
    then raise exception 'janela só muda para encerrar'; end if;
  return new;
end $$;

-- 3. política de um agente, conferida contra os limites duros (null = não verificável)
create or replace function pts_hml._central_politica(p_agente text) returns jsonb language plpgsql stable security definer
set search_path = pts_hml, pg_temp as $$
declare pl jsonb := pts_hml.cfg('central_politica') -> p_agente;
begin
  if pl is null or jsonb_typeof(pl) <> 'object' then return null; end if;
  if jsonb_typeof(pl->'teto_24h') <> 'number' or jsonb_typeof(pl->'max_janela') <> 'number'
     or jsonb_typeof(pl->'custo_brl_acionamento') <> 'number' or jsonb_typeof(pl->'orcamento_brl_24h') <> 'number'
     or jsonb_typeof(pl->'bloqueado') <> 'boolean' then return null; end if;
  if (pl->>'teto_24h')::numeric not between 1 and 24 or (pl->>'teto_24h')::numeric <> trunc((pl->>'teto_24h')::numeric)
     or (pl->>'max_janela')::numeric not between 1 and 12 or (pl->>'max_janela')::numeric <> trunc((pl->>'max_janela')::numeric)
     or (pl->>'max_janela')::int > (pl->>'teto_24h')::int
     or (pl->>'custo_brl_acionamento')::numeric < 0 or (pl->>'orcamento_brl_24h')::numeric < 0 then return null; end if;
  return pl;
end $$;

-- 4. saldo real de um agente agora (a janela considerada é a aberta, se listar o agente)
create or replace function pts_hml._central_saldo(p_agente text) returns jsonb language plpgsql stable security definer
set search_path = pts_hml, pg_temp as $$
declare pl jsonb := pts_hml._central_politica(p_agente); j pts_hml.janelas; u24 int; ujan int := 0; qjan int; custo numeric; orc numeric;
  gasto numeric; s24 int; sjan int; sorc int; saldo int; motivo text; libera timestamptz;
begin
  select count(*) into u24 from pts_hml.acionamentos_central where agente = p_agente and em > now() - interval '24 hours';
  select min(em) + interval '24 hours' into libera from pts_hml.acionamentos_central where agente = p_agente and em > now() - interval '24 hours';
  select * into j from pts_hml.janelas where encerrada_em is null and fim > now() and agentes ? p_agente;
  if j.id is not null then
    qjan := (j.agentes->>p_agente)::int;
    select count(*) into ujan from pts_hml.acionamentos_central where agente = p_agente and em >= j.inicio;
  end if;
  if pl is null then
    return jsonb_build_object('agente', p_agente, 'usados_24h', u24, 'pode', false, 'motivo', 'politica', 'detalhe', 'sem política válida para o agente (não verificável): não aciona');
  end if;
  custo := (pl->>'custo_brl_acionamento')::numeric; orc := (pl->>'orcamento_brl_24h')::numeric; gasto := u24 * custo;
  s24 := greatest((pl->>'teto_24h')::int - u24, 0);
  sorc := case when custo = 0 then s24 else greatest(floor((orc - gasto) / custo)::int, 0) end;
  sjan := case when j.id is null then null else greatest(qjan - ujan, 0) end;
  saldo := least(s24, sorc, coalesce(sjan, s24));
  motivo := case when (pl->>'bloqueado')::boolean then 'bloqueado'
                 when s24 = 0 then 'teto_24h' when sorc = 0 then 'orcamento'
                 when j.id is null then 'sem_janela' when sjan = 0 then 'janela' end;
  return jsonb_build_object('agente', p_agente, 'bloqueado', (pl->>'bloqueado')::boolean, 'motivo_bloqueio', pl->>'motivo',
    'teto_24h', (pl->>'teto_24h')::int, 'max_janela', (pl->>'max_janela')::int, 'usados_24h', u24, 'saldo_24h', s24,
    'libera_em', case when s24 = 0 then libera end, 'proximo_libera_em', libera,
    'custo_brl_acionamento', custo, 'orcamento_brl_24h', orc, 'gasto_brl_24h', gasto, 'saldo_orcamento', sorc,
    'janela', j.ordem_id, 'quantidade_janela', qjan, 'usados_janela', case when j.id is null then null else ujan end, 'saldo_janela', sjan,
    'saldo', case when motivo in ('bloqueado') then 0 else saldo end,
    'pode', motivo is null, 'motivo', motivo,
    'detalhe', case motivo
      when 'bloqueado' then 'agente bloqueado pela política: ' || coalesce(pl->>'motivo', 'sem motivo registrado')
      when 'teto_24h' then 'teto das últimas 24 h atingido (' || u24 || ' de ' || (pl->>'teto_24h') || '); libera às ' || to_char(libera at time zone 'America/Bahia', 'DD/MM HH24:MI')
      when 'orcamento' then 'orçamento das 24 h esgotado ou zero (R$ ' || orc || ', custo R$ ' || custo || ' por acionamento)'
      when 'sem_janela' then 'sem janela aberta que liste o agente'
      when 'janela' then 'quantidade autorizada na janela já usada (' || ujan || ' de ' || qjan || ')' end);
end $$;

-- 5. gatilho: nenhum acionamento entra sem janela, escopo, saldo e orçamento (vale para todo caminho)
create or replace function pts_hml._acionamento_guarda() returns trigger language plpgsql security definer
set search_path = pts_hml, pg_temp as $$
declare s jsonb; tarefa text; j pts_hml.janelas;
begin
  perform pg_advisory_xact_lock(hashtext('central-acionamento:' || new.agente));   -- concorrência: um por vez por agente
  s := pts_hml._central_saldo(new.agente);
  if not coalesce((s->>'pode')::boolean, false) then
    raise exception 'central: acionamento de % recusado (%): %', new.agente, s->>'motivo', s->>'detalhe' using errcode = 'P0001';
  end if;
  select * into j from pts_hml.janelas where encerrada_em is null and fim > now() and agentes ? new.agente;
  select o.tarefa into tarefa from pts_hml.ordens o where o.id = new.ordem;
  if j.escopo is not null and not (j.escopo ? coalesce(tarefa, '')) then
    raise exception 'central: acionamento de % recusado (escopo): a tarefa % está fora do escopo assinado da janela %', new.agente, coalesce(tarefa, '?'), j.ordem_id using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists acionamento_guarda on pts_hml.acionamentos_central;
create trigger acionamento_guarda before insert on pts_hml.acionamentos_central for each row execute function pts_hml._acionamento_guarda();

-- 6. janela: abrir/encerrar/ciclo/situacao/avaliar
create or replace function public.pts_central_janela(op text, p jsonb) returns jsonb language plpgsql security definer
set search_path = pts_hml, pg_temp as $$
declare j pts_hml.janelas; a text; ant jsonb := '{}'::jsonb; r record; n int; feitas jsonb := '[]'::jsonb; s jsonb; pl jsonb;
  o pts_hml.ordens; q int; v_fim timestamptz; horas numeric; v text := coalesce(p->>'versao', 'JANELA/1'); bloq text;
begin
  if op = 'abrir' then   -- a função já conferiu a passkey do Renato e leu do TEXTO ASSINADO agentes, quantidade, teto24, escopo e fim
    perform pg_advisory_xact_lock(hashtext('central-janela'));
    if exists (select 1 from pts_hml.janelas where encerrada_em is null) then return jsonb_build_object('status',409,'erro','já há uma janela aberta; encerre antes'); end if;
    v_fim := (p->>'fim')::timestamptz;
    if v_fim <= now() then return jsonb_build_object('status',409,'erro','validade expirada: o fim da janela já passou'); end if;
    horas := extract(epoch from v_fim - now()) / 3600;
    if v = 'JANELA/2' and horas > 24 + 5.0/60 then return jsonb_build_object('status',422,'erro','janela de no máximo 24 h'); end if;
    if v = 'JANELA/1' and horas > 12 + 5.0/60 then return jsonb_build_object('status',422,'erro','janela de no máximo 12 h'); end if;
    if jsonb_typeof(p->'agentes') <> 'object' or (select count(*) from jsonb_object_keys(p->'agentes')) = 0 then return jsonb_build_object('status',422,'erro','janela sem agentes'); end if;
    for a in select jsonb_object_keys(p->'agentes') loop
      perform pg_advisory_xact_lock(hashtext('central-acionamento:' || a));
      select * into r from pts_hml.canais where agente = a;
      if r.agente is null then return jsonb_build_object('status',422,'erro','canal inexistente: ' || a); end if;
      if r.tipo <> 'claude_code_api' then return jsonb_build_object('status',422,'erro','canal ' || a || ' não é rotina por API'); end if;
      pl := pts_hml._central_politica(a);
      if pl is null then return jsonb_build_object('status',403,'erro','agente ' || a || ' sem política válida (teto, orçamento, custo): não verificável, não abre'); end if;
      if (pl->>'bloqueado')::boolean then return jsonb_build_object('status',403,'erro','agente bloqueado: ' || a || ' — ' || coalesce(pl->>'motivo','sem motivo')); end if;
      q := (p->'agentes'->>a)::int;
      if q is null or q < 1 or q > (pl->>'max_janela')::int then return jsonb_build_object('status',422,'erro','quantidade de ' || a || ' fora de 1..' || (pl->>'max_janela') || ' (máximo por janela da política)'); end if;
      if v = 'JANELA/2' and coalesce((p->'teto24'->>a)::int, -1) <> (pl->>'teto_24h')::int then
        return jsonb_build_object('status',409,'erro','a política de ' || a || ' mudou depois da assinatura (assinado teto24=' || coalesce(p->'teto24'->>a,'?') || ', vigente ' || (pl->>'teto_24h') || '): assine de novo'); end if;
      s := pts_hml._central_saldo(a);
      if (s->>'saldo_24h')::int < q then
        return jsonb_build_object('status',409,'erro','saldo insuficiente para ' || a || ': usados ' || (s->>'usados_24h') || ' de ' || (s->>'teto_24h') || ' nas últimas 24 h, saldo ' || (s->>'saldo_24h') || ', pedido ' || q, 'saldo', s); end if;
      if (s->>'saldo_orcamento')::int < q then
        return jsonb_build_object('status',409,'erro','orçamento insuficiente para ' || a || ': cabem ' || (s->>'saldo_orcamento') || ' acionamento(s), pedido ' || q, 'saldo', s); end if;
      ant := ant || jsonb_build_object(a, jsonb_build_object('ativo', r.ativo, 'limite_dia', r.limite_dia));
    end loop;
    insert into pts_hml.janelas (ordem_id, ord, assinatura, humano, agentes, anterior, fim, versao, escopo, teto24)
      values (p->'ord'->>'ordem_id', p->'ord', p->'assinatura', p->>'humano', p->'agentes', ant, v_fim, v,
              case when jsonb_typeof(p->'escopo') = 'array' then p->'escopo' end, p->'teto24') returning * into j;
    for a in select jsonb_object_keys(j.agentes) loop
      update pts_hml.canais set ativo = true where agente = a;   -- G1EB1T: limite_dia NÃO muda; ordens antigas NÃO são reativadas
    end loop;
    return jsonb_build_object('status',201,'janela',j.ordem_id,'agentes',j.agentes,'fim',j.fim,'escopo',j.escopo,
      'saldos', (select jsonb_object_agg(k, pts_hml._central_saldo(k)) from jsonb_object_keys(j.agentes) k));
  elsif op = 'encerrar' then
    select * into j from pts_hml.janelas where encerrada_em is null;
    if j.id is null then return jsonb_build_object('status',404,'erro','nenhuma janela aberta'); end if;
    return pts_hml.janela_fechar(j.id, coalesce(p->>'motivo','encerrada pelo Renato'));
  elsif op = 'ciclo' then
    for j in select * from pts_hml.janelas where encerrada_em is null loop
      bloq := (select string_agg(k, ', ') from jsonb_object_keys(j.agentes) k where coalesce((pts_hml._central_politica(k)->>'bloqueado')::boolean, true));
      if j.fim <= now() then feitas := feitas || pts_hml.janela_fechar(j.id, 'fim do prazo assinado');
      elsif bloq is not null then feitas := feitas || pts_hml.janela_fechar(j.id, 'agente bloqueado ou sem política válida: ' || bloq);
      else
        n := 0;
        for a in select jsonb_object_keys(j.agentes) loop
          if (select count(*) from pts_hml.acionamentos_central x where x.agente = a and x.em >= j.inicio) < (j.agentes->>a)::int
             or exists (select 1 from pts_hml.ordens o2 where o2.para = a and (o2.estado in ('acionada','recebida','em_execucao') or (o2.estado = 'pendente' and o2.reacionar))) then n := n + 1; end if;
        end loop;
        if n = 0 then feitas := feitas || pts_hml.janela_fechar(j.id, 'trabalho da janela concluído (quantidade usada e nada em andamento)'); end if;
      end if;
    end loop;
    return jsonb_build_object('fechadas', feitas);
  elsif op = 'avaliar' then   -- antes do /fire: se não pode, vira impedimento com motivo (o gatilho é a segunda camada)
    select * into o from pts_hml.ordens where id = (p->>'id')::bigint;
    if o.id is null then return jsonb_build_object('pode', false, 'motivo', 'ordem inexistente'); end if;
    s := pts_hml._central_saldo(o.para);
    select * into j from pts_hml.janelas where encerrada_em is null and fim > now() and agentes ? o.para;
    if coalesce((s->>'pode')::boolean, false) and j.escopo is not null and not (j.escopo ? o.tarefa) then
      s := s || jsonb_build_object('pode', false, 'motivo', 'escopo', 'detalhe', 'a tarefa ' || o.tarefa || ' está fora do escopo assinado da janela ' || j.ordem_id);
    end if;
    if coalesce((s->>'pode')::boolean, false) then return jsonb_build_object('pode', true, 'saldo', s); end if;
    if s->>'motivo' = 'sem_janela' then return jsonb_build_object('pode', false, 'motivo', s->>'detalhe', 'saldo', s); end if;   -- espera a janela, como hoje
    return pts_hml._central_impedir(o, s->>'motivo', s->>'detalhe') || jsonb_build_object('pode', false, 'saldo', s);
  elsif op = 'situacao' then
    return jsonb_build_object(
      'aberta', (select jsonb_build_object('janela',ordem_id,'versao',versao,'agentes',agentes,'escopo',escopo,'teto24',teto24,'inicio',inicio,'fim',fim) from pts_hml.janelas where encerrada_em is null),
      'saldos', coalesce((select jsonb_object_agg(c.agente, pts_hml._central_saldo(c.agente)) from pts_hml.canais c), '{}'::jsonb),
      'limites', jsonb_build_object('horas_min', 1, 'horas_max', 24, 'quantidade_max', 12, 'teto24_max', 24),
      'ultimas', coalesce((select jsonb_agg(jsonb_build_object('janela',x.ordem_id,'versao',x.versao,'agentes',x.agentes,'escopo',x.escopo,'inicio',x.inicio,'fim',x.fim,'encerrada_em',x.encerrada_em,'motivo',x.motivo_fim) order by x.id desc)
                           from (select * from pts_hml.janelas order by id desc limit 5) x), '[]'::jsonb));
  end if;
  return jsonb_build_object('status',400,'erro','operação desconhecida');
end $$;

revoke all on function public.pts_central_janela(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_central_janela(text, jsonb) to service_role;
revoke all on function pts_hml._central_politica(text) from public, anon, authenticated;
revoke all on function pts_hml._central_saldo(text) from public, anon, authenticated;
revoke all on function pts_hml._acionamento_guarda() from public, anon, authenticated;
commit;
