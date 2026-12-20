-- PROPOSTA (D4 · Demanda 20) — controle de custos de IA. NÃO APLICADA em ambiente nenhum.
-- Schema próprio `custos_ia`: não altera tabela de outro agente (uso_ia, ia_precos, pts_hml.*, ia_orcamento_reservas da IAP).
-- Mesmo desenho do protótipo em JS (nucleo/*.mjs): reserva do pior caso sob trava, livro só-acrescenta com hash
-- encadeado, alertas 50/80/100 %, trava automática no estouro, autorização individual do Renato com teto.
-- Dinheiro em bigint de micro-R$ (1 = R$ 0,000001). Dia e mês no fuso America/Bahia.
-- Quem grava: só service_role (funções do Estúdio/IAP/Maestro). A tela do operador só lê, via custos_ia.painel().

create schema if not exists custos_ia;

create table if not exists custos_ia.regras (
  id text primary key,
  dimensao text not null check (dimensao in ('global','ia','provedor','rota','funcionario','projeto','cliente','demanda','ordem','autorizacao')),
  valor text not null default '*',
  periodo text not null check (periodo in ('dia','mes','total')),
  limite_micro bigint not null check (limite_micro >= 0),
  base text not null default 'api' check (base in ('api','total')),
  alertas_pct int[] not null default '{50,80,100}',
  ativa boolean not null default true,
  criada_em timestamptz not null default now(),
  check (dimensao <> 'global' or valor = '*'));

create table if not exists custos_ia.autorizacoes (
  id text primary key check (id ~ '^AUT-\d{8}-[A-Z0-9]{4,12}$'),
  emissor text not null check (emissor = 'renato'),
  emitida_em timestamptz not null, valida_ate timestamptz not null,
  funcionarios text[] not null check (cardinality(funcionarios) > 0 and not ('*' = any(funcionarios))),
  projetos text[] not null check (cardinality(projetos) > 0 and not ('*' = any(projetos))),
  modelos text[] not null check (cardinality(modelos) > 0 and not ('*' = any(modelos))),
  demandas text[],
  teto_micro bigint not null check (teto_micro > 0),
  max_por_chamada_micro bigint check (max_por_chamada_micro is null or max_por_chamada_micro > 0),
  finalidade text not null check (length(trim(finalidade)) >= 5),
  texto_canonico text not null, assinatura text not null,
  conferida_por text not null,                 -- função que conferiu a passkey (ex.: 'estudio-custos@conferirPasskey')
  registrada_em timestamptz not null default now(),
  revogada_em timestamptz, revogada_motivo text,
  check (valida_ate > emitida_em and valida_ate - emitida_em <= interval '30 days'));

create table if not exists custos_ia.reservas (
  id bigint generated always as identity primary key,
  ia text not null, provedor text not null, rota text not null, funcionario text not null, projeto text not null, cliente text not null,
  demanda text, ordem text, autorizacao text references custos_ia.autorizacoes(id),
  valor_micro bigint not null check (valor_micro >= 0),
  situacao text not null default 'ativa' check (situacao in ('ativa','liquidada','liberada')),
  criada_em timestamptz not null default now(),
  dia date not null, mes text not null);
create index if not exists reservas_ativas on custos_ia.reservas (dia) where situacao = 'ativa';

create table if not exists custos_ia.lancamentos (
  seq bigint generated always as identity primary key,
  em timestamptz not null default now(), dia date not null, mes text not null,
  ia text not null, provedor text not null, rota text not null check (rota in ('local','remoto_autorizado','externo')),
  funcionario text not null, projeto text not null, cliente text not null, demanda text, ordem text, tipo text,
  autorizacao text, reserva bigint references custos_ia.reservas(id),
  tokens_entrada bigint not null default 0 check (tokens_entrada >= 0), tokens_saida bigint not null default 0 check (tokens_saida >= 0),
  usd_micro bigint not null default 0 check (usd_micro >= 0), brl_micro bigint not null default 0 check (brl_micro >= 0),
  energia_brl_micro bigint not null default 0 check (energia_brl_micro >= 0), infra_brl_micro bigint not null default 0 check (infra_brl_micro >= 0),
  cambio numeric(10,4), duracao_s numeric(10,1) not null default 0,
  resultado text not null default 'ok' check (resultado in ('ok','falha','incerto')),
  simulado boolean not null default false, aprovada_por_humano boolean not null default false, ancora_aprovacao text,
  prova_sha256 text check (prova_sha256 is null or prova_sha256 ~ '^[0-9a-f]{64}$'), homologacao text,
  referencia_ia text, referencia_brl_micro bigint,
  hash_ant text not null, hash text not null unique);

create table if not exists custos_ia.alertas (
  id bigint generated always as identity primary key, em timestamptz not null default now(),
  tipo text not null check (tipo in ('aviso','limite_atingido','bloqueio','estouro_trava','destravada')),
  regra text not null, chave text not null, periodo_ref text, limiar int, gasto_micro bigint, limite_micro bigint, detalhe text);
create unique index if not exists alerta_uma_vez on custos_ia.alertas (regra, chave, periodo_ref, limiar) where limiar is not null;
create table if not exists custos_ia.travas (
  regra text not null, chave text not null, desde timestamptz not null default now(), motivo text not null,
  destravada_em timestamptz, destravada_por text, destravada_motivo text);
create unique index if not exists trava_aberta on custos_ia.travas (regra, chave) where destravada_em is null;

-- ===== só acrescenta =====
create or replace function custos_ia._so_acrescenta() returns trigger language plpgsql as $$
begin raise exception '%: registro só acrescenta (% proibido)', tg_table_name, tg_op; end $$;
drop trigger if exists lanc_imutavel on custos_ia.lancamentos;
create trigger lanc_imutavel before update or delete on custos_ia.lancamentos for each row execute function custos_ia._so_acrescenta();
drop trigger if exists lanc_sem_truncate on custos_ia.lancamentos;
create trigger lanc_sem_truncate before truncate on custos_ia.lancamentos for each statement execute function custos_ia._so_acrescenta();
drop trigger if exists alerta_imutavel on custos_ia.alertas;
create trigger alerta_imutavel before update or delete on custos_ia.alertas for each row execute function custos_ia._so_acrescenta();

-- hash encadeado: calculado no banco, sob trava, na ordem de gravação
create or replace function custos_ia._encadear() returns trigger language plpgsql as $$
declare ant text;
begin
  perform pg_advisory_xact_lock(hashtext('custos_ia.lancamentos'));
  select hash into ant from custos_ia.lancamentos order by seq desc limit 1;
  new.hash_ant := coalesce(ant, repeat('0', 64));
  new.dia := (new.em at time zone 'America/Bahia')::date; new.mes := to_char(new.dia, 'YYYY-MM');
  new.hash := encode(sha256(convert_to(new.hash_ant || (to_jsonb(new) - 'hash' - 'hash_ant' - 'seq')::text, 'UTF8')), 'hex');
  return new;
end $$;
drop trigger if exists lanc_encadeia on custos_ia.lancamentos;
create trigger lanc_encadeia before insert on custos_ia.lancamentos for each row execute function custos_ia._encadear();

-- conferência da cadeia inteira: devolve o primeiro seq quebrado (null = íntegra)
create or replace function custos_ia.conferir_livro() returns bigint language plpgsql stable as $$
declare l custos_ia.lancamentos; ant text := repeat('0', 64);
begin
  for l in select * from custos_ia.lancamentos order by seq loop
    if l.hash_ant <> ant or l.hash <> encode(sha256(convert_to(ant || (to_jsonb(l) - 'hash' - 'hash_ant' - 'seq')::text, 'UTF8')), 'hex') then return l.seq; end if;
    ant := l.hash;
  end loop;
  return null;
end $$;

-- ===== regras aplicáveis a um evento =====
create or replace function custos_ia._chave(r custos_ia.regras, d jsonb) returns text language sql immutable as $$
  select case when r.dimensao = 'global' then '*'
              when d->>r.dimensao is null then null
              when r.valor <> '*' and r.valor <> d->>r.dimensao then null
              else d->>r.dimensao end $$;
create or replace function custos_ia._ref(r custos_ia.regras, em timestamptz) returns text language sql immutable as $$
  select case r.periodo when 'total' then 'total' when 'dia' then ((em at time zone 'America/Bahia')::date)::text
         else to_char((em at time zone 'America/Bahia')::date, 'YYYY-MM') end $$;

create or replace function custos_ia._gasto(r custos_ia.regras, chave text, ref text) returns bigint language sql stable as $$
  select coalesce(sum(case when r.base = 'total' then l.brl_micro + l.energia_brl_micro + l.infra_brl_micro else l.brl_micro end), 0)::bigint
  from custos_ia.lancamentos l
  where (ref = 'total' or (r.periodo = 'dia' and l.dia::text = ref) or (r.periodo = 'mes' and l.mes = ref))
    and custos_ia._chave(r, to_jsonb(l)) = chave $$;
create or replace function custos_ia._reservado(r custos_ia.regras, chave text, ref text) returns bigint language sql stable as $$
  select coalesce(sum(x.valor_micro), 0)::bigint from custos_ia.reservas x
  where x.situacao = 'ativa' and (ref = 'total' or (r.periodo = 'dia' and x.dia::text = ref) or (r.periodo = 'mes' and x.mes = ref))
    and custos_ia._chave(r, to_jsonb(x)) = chave $$;

-- ===== reservar o pior caso (atômico) =====
create or replace function custos_ia.reservar(p jsonb, p_valor bigint) returns jsonb language plpgsql security definer set search_path = custos_ia, public as $$
declare r custos_ia.regras; ch text; rf text; g bigint; rs bigint; t custos_ia.travas; novo bigint; agora timestamptz := now();
begin
  if p_valor is null or p_valor < 0 then raise exception 'valor da reserva inválido' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('custos_ia.orcamento'));
  for r in select * from custos_ia.regras where ativa order by id loop
    ch := custos_ia._chave(r, p); continue when ch is null;
    select * into t from custos_ia.travas where regra = r.id and chave = ch and destravada_em is null;
    if found then return jsonb_build_object('ok', false, 'codigo', 'trava', 'regra', r.id, 'chave', ch, 'motivo', t.motivo); end if;
    rf := custos_ia._ref(r, agora); g := custos_ia._gasto(r, ch, rf); rs := custos_ia._reservado(r, ch, rf);
    if g + rs + p_valor > r.limite_micro then
      insert into custos_ia.alertas (tipo, regra, chave, periodo_ref, gasto_micro, limite_micro, detalhe)
        values ('bloqueio', r.id, ch, rf, g, r.limite_micro, format('gasto %s + reservado %s + pedido %s > limite %s', g, rs, p_valor, r.limite_micro));
      return jsonb_build_object('ok', false, 'codigo', 'bloqueio_limite', 'regra', r.id, 'chave', ch,
        'gasto_micro', g, 'reservado_micro', rs, 'limite_micro', r.limite_micro);
    end if;
  end loop;
  insert into custos_ia.reservas (ia, provedor, rota, funcionario, projeto, cliente, demanda, ordem, autorizacao, valor_micro, dia, mes, criada_em)
    values (p->>'ia', p->>'provedor', p->>'rota', p->>'funcionario', p->>'projeto', p->>'cliente', p->>'demanda', p->>'ordem', p->>'autorizacao',
            p_valor, (agora at time zone 'America/Bahia')::date, to_char((agora at time zone 'America/Bahia')::date, 'YYYY-MM'), agora)
    returning id into novo;
  return jsonb_build_object('ok', true, 'reserva', novo);
end $$;

-- ===== liquidar (custo real; nunca recusado) e conferir limiares =====
create or replace function custos_ia.liquidar(p_reserva bigint, p_real jsonb) returns jsonb language plpgsql security definer set search_path = custos_ia, public as $$
declare x custos_ia.reservas; l custos_ia.lancamentos; r custos_ia.regras; ch text; rf text; g bigint; lim int; pct numeric;
begin
  perform pg_advisory_xact_lock(hashtext('custos_ia.orcamento'));
  select * into x from custos_ia.reservas where id = p_reserva for update;
  if not found or x.situacao <> 'ativa' then raise exception 'reserva % não está ativa', p_reserva using errcode = '22023'; end if;
  insert into custos_ia.lancamentos (ia, provedor, rota, funcionario, projeto, cliente, demanda, ordem, tipo, autorizacao, reserva,
      tokens_entrada, tokens_saida, usd_micro, brl_micro, cambio, duracao_s, resultado, hash_ant, hash, dia, mes)
    values (x.ia, x.provedor, x.rota, x.funcionario, x.projeto, x.cliente, x.demanda, x.ordem, p_real->>'tipo', x.autorizacao, x.id,
      coalesce((p_real->>'tokens_entrada')::bigint, 0), coalesce((p_real->>'tokens_saida')::bigint, 0), coalesce((p_real->>'usd_micro')::bigint, 0),
      coalesce((p_real->>'brl_micro')::bigint, 0), (p_real->>'cambio')::numeric, coalesce((p_real->>'duracao_s')::numeric, 0),
      coalesce(p_real->>'resultado', 'ok'), '', '', current_date, '')
    returning * into l;
  update custos_ia.reservas set situacao = 'liquidada' where id = x.id;
  for r in select * from custos_ia.regras where ativa loop
    ch := custos_ia._chave(r, to_jsonb(l)); continue when ch is null;
    rf := custos_ia._ref(r, l.em); g := custos_ia._gasto(r, ch, rf);
    pct := case when r.limite_micro = 0 then (case when g > 0 then 1e9 else 0 end) else g * 100.0 / r.limite_micro end;
    foreach lim in array r.alertas_pct loop
      if pct >= lim and not exists (select 1 from custos_ia.alertas a where a.regra = r.id and a.chave = ch and a.periodo_ref = rf and a.limiar = lim) then
        insert into custos_ia.alertas (tipo, regra, chave, periodo_ref, limiar, gasto_micro, limite_micro)
          values (case when lim >= 100 then 'limite_atingido' else 'aviso' end, r.id, ch, rf, lim, g, r.limite_micro);
      end if;
    end loop;
    if g > r.limite_micro and not exists (select 1 from custos_ia.travas where regra = r.id and chave = ch and destravada_em is null) then
      insert into custos_ia.travas (regra, chave, motivo) values (r.id, ch, format('gasto real %s passou do limite %s', g, r.limite_micro));
      insert into custos_ia.alertas (tipo, regra, chave, periodo_ref, gasto_micro, limite_micro) values ('estouro_trava', r.id, ch, rf, g, r.limite_micro);
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'seq', l.seq, 'excedeu_reserva', l.brl_micro > x.valor_micro);
end $$;

create or replace function custos_ia.liberar(p_reserva bigint) returns void language plpgsql security definer set search_path = custos_ia, public as $$
begin
  update custos_ia.reservas set situacao = 'liberada' where id = p_reserva and situacao = 'ativa';
  if not found then raise exception 'reserva % não está ativa', p_reserva using errcode = '22023'; end if;
end $$;

-- destravar: decisão do Renato (a função que chama confere a passkey antes; aqui fica o registro)
create or replace function custos_ia.destravar(p_regra text, p_chave text, p_por text, p_motivo text) returns void language plpgsql security definer set search_path = custos_ia, public as $$
begin
  if p_por <> 'renato' then raise exception 'só o Renato destrava' using errcode = '42501'; end if;
  update custos_ia.travas set destravada_em = now(), destravada_por = p_por, destravada_motivo = p_motivo
   where regra = p_regra and chave = p_chave and destravada_em is null;
  if not found then raise exception 'não há trava aberta em %/%', p_regra, p_chave; end if;
  insert into custos_ia.alertas (tipo, regra, chave, detalhe) values ('destravada', p_regra, p_chave, p_motivo);
end $$;

-- autorização: a regra de teto nasce junto (dimensão autorizacao, período total)
create or replace function custos_ia._aut_regra() returns trigger language plpgsql as $$
begin
  insert into custos_ia.regras (id, dimensao, valor, periodo, limite_micro) values ('AUT:' || new.id, 'autorizacao', new.id, 'total', new.teto_micro);
  return new;
end $$;
drop trigger if exists aut_regra on custos_ia.autorizacoes;
create trigger aut_regra after insert on custos_ia.autorizacoes for each row execute function custos_ia._aut_regra();

-- ===== leitura para o painel (contrato PAINEL-FINANCEIRO-IA/1.0, parte de totais e dimensões) =====
create or replace function custos_ia.painel(p_ini date, p_fim date) returns jsonb language sql stable security definer set search_path = custos_ia, public as $$
  with l as (select * from custos_ia.lancamentos where dia between p_ini and p_fim),
  agg as (select d.dim, jsonb_agg(jsonb_build_object('valor', d.valor, 'chamadas', d.n, 'brl_micro', d.api, 'energia_brl_micro', d.en, 'infra_brl_micro', d.inf,
              'total_brl_micro', d.api + d.en + d.inf) order by d.api + d.en + d.inf desc) j
          from (select dim, valor, count(*) n, sum(brl_micro)::bigint api, sum(energia_brl_micro)::bigint en, sum(infra_brl_micro)::bigint inf
                from l cross join lateral (values ('ia', l.ia), ('funcionario', l.funcionario), ('projeto', l.projeto), ('cliente', l.cliente),
                      ('demanda', l.demanda), ('ordem', l.ordem), ('dia', l.dia::text), ('mes', l.mes)) v(dim, valor)
                group by dim, valor) d group by d.dim)
  select jsonb_build_object(
    'formato', 'PAINEL-FINANCEIRO-IA/1.0', 'gerado_em', now(), 'periodo', jsonb_build_object('ini', p_ini, 'fim', p_fim, 'fuso', 'America/Bahia'), 'moeda', 'BRL',
    'totais', (select jsonb_build_object('chamadas', count(*), 'tokens_entrada', coalesce(sum(tokens_entrada), 0), 'tokens_saida', coalesce(sum(tokens_saida), 0),
        'usd_micro', coalesce(sum(usd_micro), 0), 'brl_micro', coalesce(sum(brl_micro), 0), 'energia_brl_micro', coalesce(sum(energia_brl_micro), 0),
        'infra_brl_micro', coalesce(sum(infra_brl_micro), 0), 'total_brl_micro', coalesce(sum(brl_micro + energia_brl_micro + infra_brl_micro), 0)) from l),
    'por_dimensao', coalesce((select jsonb_object_agg(dim, j) from agg), '{}'::jsonb),
    'alertas', coalesce((select jsonb_agg(to_jsonb(a) order by a.id) from custos_ia.alertas a where (a.em at time zone 'America/Bahia')::date between p_ini and p_fim), '[]'::jsonb),
    'travas', coalesce((select jsonb_agg(to_jsonb(t)) from custos_ia.travas t where destravada_em is null), '[]'::jsonb),
    'economia', (select jsonb_build_object(
        'estimada_micro', coalesce(sum(case when resultado = 'ok' then coalesce(referencia_brl_micro, 0) else 0 end) - sum(energia_brl_micro + infra_brl_micro), 0),
        'comprovada_micro', coalesce(sum(case when resultado = 'ok' and not simulado and prova_sha256 is not null and homologacao is not null
                 and aprovada_por_humano and ancora_aprovacao is not null and referencia_brl_micro is not null and tokens_entrada > 0 and tokens_saida > 0
                 then referencia_brl_micro - energia_brl_micro - infra_brl_micro else 0 end)
            - sum(case when resultado <> 'ok' then energia_brl_micro + infra_brl_micro else 0 end), 0))
        from l where rota = 'local'),
    'integridade', jsonb_build_object('linhas', (select count(*) from custos_ia.lancamentos), 'ultimo_hash', (select hash from custos_ia.lancamentos order by seq desc limit 1)))
$$;

-- ===== permissões =====
revoke all on schema custos_ia from public;
revoke all on all tables in schema custos_ia from public;
revoke all on all functions in schema custos_ia from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant usage on schema custos_ia to service_role;
    grant execute on function custos_ia.reservar(jsonb, bigint), custos_ia.liquidar(bigint, jsonb), custos_ia.liberar(bigint),
      custos_ia.destravar(text, text, text, text), custos_ia.painel(date, date), custos_ia.conferir_livro() to service_role;
    grant select, insert on custos_ia.autorizacoes to service_role;
    grant select on all tables in schema custos_ia to service_role;
  end if;
end $$;
