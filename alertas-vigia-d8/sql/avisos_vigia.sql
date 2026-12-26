-- D8 · LABORATÓRIO, NÃO APLICADO. Leva os alertas da vigia do D7 (adaptadores-d4-d8/operacao/vigia.sql @00b87bf; serve também sobre a ef74a75 e a a9b6654) à Joana e ao tablet do Renato.
-- ADITIVO: tudo mora no esquema vigia_d8 e em duas portas (public.avisos_vigia e public.avisos_vigia_borda). Nenhuma função, tabela, gatilho ou
-- agenda de outro desenvolvedor muda. Nasce DESLIGADO (avisos_vigia_ligar.sql).
--   Lê:     pts_hml.alertas (só chave 'd7:%'), pts_hml.d7_situacao(), d7_vigia_estado, janelas; prova_eventos.assinaturas.
--           Para ordem parada e acionamento que falhou, que a vigia do D7 não mede: ordens, ordem_atividade, acionamentos_central, janelas, saldo e perfis.
--   Grava:  o esquema vigia_d8 e, para acordar a Joana, linhas novas em prova_eventos.envios (a fila de envio do D1, com o mesmo formato).
-- SEM DUPLICIDADE: vários alertas sobre o mesmo problema são UM episódio. Cada etapa do episódio (ex.: 60 min, 30 min, sem janela) avisa uma vez
-- por canal; se duas etapas chegam juntas, sai só a mais grave. Problema resolvido antes do envio não é avisado.
-- Não vai à Joana o alerta "ela não confirmou": o despertar do D1 já a lembrou duas vezes. Esse vai só ao Renato.
-- Ordens vencendo são UM caso só, com a lista delas; ordem que entra depois avisa de novo, uma vez.
-- Ordens vencidas sem começar também são UM caso, com a lista delas. Limites do conector sem os números cadastrados: um caso, até o cadastro.
-- Ordens que já tinham sido recebidas, voltaram à fila e venceram: outro caso, porque pode haver trabalho salvo e o conselho é o contrário.
-- Conector: um caso só, mas cada limite (leituras, escritas, escritas fora da reserva) avisa uma vez em cada faixa. Um limite que chega a 70% com outro
-- já em 85% não toca de novo: entra no texto do caso, que mostra todos os apertados.
-- Ordens paradas são UM caso, com o motivo de cada uma; acionamentos que falharam, outro. A mesma parada avisa uma vez; ordem que entra depois avisa de novo.
-- Ordem fica num lugar só: a que vence em 30 min é da vigia, a que venceu sem começar também, a impedida é do D1, e sem janela aberta a fila é o alerta da janela.
-- Conclusão e impedimento NÃO passam por aqui: já têm o caminho do D1 (despertar v0.3 e PIL-03).
-- Volta: avisos_vigia_desligar.sql e avisos_vigia_volta.sql.
begin;
do $$ begin
  if to_regprocedure('pts_hml.d7_vigia()') is null or to_regprocedure('pts_hml.d7_situacao()') is null then raise exception 'PARAR: falta a vigia do D7 (vigia.sql)'; end if;
  if to_regclass('prova_eventos.envios') is null then raise exception 'PARAR: faltam os eventos da Joana (prova_eventos v0.2)'; end if;
  if to_regnamespace('vigia_d8') is not null then raise exception 'PARAR: avisos da vigia já instalados'; end if;
end $$;
create schema vigia_d8;
revoke all on schema vigia_d8 from public, anon, authenticated, service_role;

-- instalacao entra no código de cada aviso à Joana: o histórico do D1 guarda os códigos das instalações anteriores e não aceita repetição
create table vigia_d8.estado (id int primary key check (id = 1), instalacao uuid not null default gen_random_uuid(), ciclo_em timestamptz, resultado jsonb, vigia_parada_desde timestamptz);
insert into vigia_d8.estado (id) values (1);
create table vigia_d8.episodios (
  id bigserial primary key, assunto text not null, tipo text not null, etapa int not null, grave boolean not null, agente text, ordem bigint, alvo text, fatos int not null default 1,
  aberto_em timestamptz not null default clock_timestamp(), etapa_em timestamptz not null default clock_timestamp(), ultimo_em timestamptz not null default clock_timestamp(),
  resolvido_em timestamptz, motivo text, ciente_renato timestamptz, ciente_joana timestamptz);
-- o número do caso também não se repete depois de remover e instalar (a notificação antiga pode continuar no tablet): começa no instante da instalação, em microssegundos
select setval('vigia_d8.episodios_id_seq', (extract(epoch from clock_timestamp()) * 1000000)::bigint);
create unique index um_aberto_por_assunto on vigia_d8.episodios (assunto) where resolvido_em is null;
create table vigia_d8.fatos (alerta bigint primary key, episodio bigint not null references vigia_d8.episodios(id));   -- cada alerta da vigia entra uma vez
-- ordem parada ou acionamento que falhou: uma linha por ocorrência. marca = o que distingue uma ocorrência da seguinte na mesma ordem
create table vigia_d8.paradas (id bigserial primary key, episodio bigint not null references vigia_d8.episodios(id), assunto text not null, ordem bigint not null, marca text not null, em timestamptz not null default clock_timestamp());
create index paradas_da_ordem on vigia_d8.paradas (ordem, assunto, marca);
create table vigia_d8.aparelhos (
  id uuid primary key default gen_random_uuid(), pessoa uuid not null, endpoint text not null unique, p256dh text not null, auth text not null, nome text,
  ligado_em timestamptz not null default clock_timestamp(), desligado_em timestamptz, motivo text);
create table vigia_d8.envios (
  id bigserial primary key, episodio bigint not null references vigia_d8.episodios(id), etapa int not null, lembrete int not null default 0, canal text not null check (canal in ('joana', 'tablet')),
  aparelho uuid references vigia_d8.aparelhos(id), event_id text unique, token_sha text, tentativas int not null default 0, status_http int, erro text,
  criado_em timestamptz not null default clock_timestamp(), pedido_em timestamptz not null default clock_timestamp(), entregue_em timestamptz,
  check ((canal = 'tablet') = (aparelho is not null)), check ((canal = 'joana') = (event_id is not null)), unique (episodio, etapa, lembrete, aparelho));
do $$ declare t text; begin foreach t in array array['estado', 'episodios', 'fatos', 'paradas', 'aparelhos', 'envios'] loop
  execute format('alter table vigia_d8.%I enable row level security', t); execute format('revoke all on vigia_d8.%I from public, anon, authenticated, service_role', t); end loop; end $$;

create function vigia_d8.cfg(k text) returns jsonb language sql stable set search_path = pg_catalog, pg_temp as $$ select pts_hml.cfg('d8_avisos_vigia')->k $$;
create function vigia_d8.ligado() returns boolean language sql stable set search_path = pg_catalog, pg_temp as $$ select coalesce(vigia_d8.cfg('ligado') = 'true'::jsonb, false) $$;
-- quem pode ver e ser avisado: só o Renato, pelo cadastro que a Central já usa (humanos_email) e com o operador ativo
create function vigia_d8.renato(quem uuid) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select exists (select 1 from auth.users u join public.operadores o on lower(o.email) = lower(u.email) and o.ativo
                  where u.id = quem and lower(u.email) = lower(pts_hml.cfg('humanos_email')->>'renato.couto')) $$;
create function vigia_d8.nome(a text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when a = 'dev1-claude' then 'Desenvolvedor 1' when a ~ '^desenvolvedor-[2-8]$' then 'Desenvolvedor ' || right(a, 1) else 'um agente' end $$;
create function vigia_d8.hora(t timestamptz) returns text language sql stable set search_path = pg_catalog, pg_temp as $$ select to_char(t at time zone 'America/Bahia', 'DD/MM "às" HH24:MI') $$;

-- alerta da vigia → assunto, etapa, gravidade e alvo. É a única tabela de tradução. Tipo novo da vigia não se perde: vira aviso simples.
create function vigia_d8.traduzir(chave text, tipo text, agente text) returns table (assunto text, etapa int, grave boolean, alvo text) language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
declare p text[] := string_to_array(chave, ':'); begin
  if chave ~ '^d7:janela:\d+:(60|30)$' then return query select 'janela:' || p[3], case p[4] when '60' then 1 else 2 end, p[4] = '30', p[3];
  elsif chave ~ '^d7:semjanela:\d+$' then return query select 'janela:' || p[3], 3, true, p[3];
  elsif chave ~ '^d7:cred:[^:]+:\d+:[7310]$' then return query select 'credencial:' || p[3] || ':' || p[4], case p[5] when '7' then 1 when '3' then 2 when '1' then 3 else 4 end, p[5] in ('1', '0'), p[4];
  elsif chave ~ '^d7:semtratar:' then return query select 'sem_tratamento', 1, false, null::text;
  elsif chave ~ '^d7:meianoite:' then return query select 'meia_noite', 1, false, null::text;
  elsif chave ~ '^d7:vence:\d+$' then return query select 'ordens_vencendo', 1, false, null::text;   -- a etapa é o número de ordens já avisadas (ciclo)
  elsif chave ~ '^d7:falha:' then return query select 'recuperacao', 1, true, null::text;
  elsif chave ~ '^d7:cota:\d+:(70|85)$' then return query select 'conector', case p[4] when '70' then 1 else 2 end, p[4] = '85', null::text;
  elsif chave ~ '^d7:naoiniciada:\d+$' then return query select 'ordens_nao_iniciadas', 1, false, null::text;   -- idem
  elsif chave ~ '^d7:reaberta:\d+$' then return query select 'ordens_reabertas', 1, false, null::text;   -- idem
  elsif chave ~ '^d7:limites:' then return query select 'limites', 1, false, null::text;
  else return query select 'outro:' || chave, 1, false, null::text; end if; end $$;

-- das ordens que a vigia apontou neste caso, as que ainda estão em andamento e no prazo
create function vigia_d8.vencendo(episodio bigint) returns setof pts_hml.ordens language sql stable set search_path = pg_catalog, pg_temp as $$
  select o.* from vigia_d8.fatos f join pts_hml.alertas a on a.id = f.alerta join pts_hml.ordens o on o.id = a.ordem
   where f.episodio = $1 and o.estado in ('recebida', 'em_execucao') and o.expira_em > now() order by o.expira_em, o.id $$;

-- das que a vigia apontou como vencidas sem começar (ou sem recomeçar), as que continuam assim (quem decide é a função dela: cancelada, refeita ou com mais de 24 h sai).
-- Em plpgsql para instalar também sobre a a9b6654, que não tem essa função nem gera esse alerta.
create function vigia_d8.nao_iniciadas(episodio bigint) returns setof pts_hml.ordens language plpgsql stable set search_path = pg_catalog, pg_temp as $$ begin
  return query select o.* from vigia_d8.fatos f join pts_hml.alertas a on a.id = f.alerta join pts_hml.d7_nao_iniciadas() o on o.id = a.ordem where f.episodio = $1 order by o.id; end $$;

-- ordens com acionamento que falhou ou paradas AGORA, uma linha por ordem. Só leitura. Prazos em minutos, em d8_avisos_vigia.paradas (sem_recebida 10, sem_sinal 45, fila 15).
--   acionamento_falhou  o último acionamento com resultado falhou e ninguém recebeu
--   sem_recebida        o canal aceitou e ninguém recebeu; conta do primeiro aceito, para a tentativa automática da Central não abrir outra ocorrência
--   sem_sinal           recebida ou em execução, sem registro novo. Fora: D3 e ordem com sessão acompanhada pelo D4, que já têm ciclo próprio que recupera ou impede
--   fila                há janela aberta, o desenvolvedor está livre e a ordem não é acionada. A Central não reativa ordem antiga quando a janela JANELA/2 abre
create function vigia_d8.paradas_agora() returns table (ordem bigint, assunto text, marca text, motivo text, codigo int) language plpgsql stable set search_path = pg_catalog, pg_temp as $$
declare o record; a record; j record; c jsonb := coalesce(vigia_d8.cfg('paradas'), '{}'); auto boolean := pts_hml.d4_ac_ligado(); m text; bloq text; begin
  select * into j from pts_hml.janelas w where w.encerrada_em is null and w.fim > now() order by w.id desc limit 1;
  for o in select x.*, coalesce((select max(z.id) from pts_hml.ordem_atividade z where z.ordem = x.id and z.fase in ('recebida', 'impedimento')), 0) corte from pts_hml.ordens x
            where x.tipo <> 'controle' and x.estado in ('pendente', 'acionada', 'recebida', 'em_execucao') and x.expira_em > now() order by x.id loop
    ordem := o.id; codigo := null;
    -- o D3 tem ciclo próprio (d3_parada_ciclo): aos 45 min ele impede, e a Joana é acordada pelo D1
    if o.para = 'desenvolvedor-3' and (o.estado in ('recebida', 'em_execucao') or (o.estado = 'pendente' and not o.reacionar)) and exists (select 1 from pts_hml.acionamentos_central x where x.ordem = o.id) then continue; end if;
    if o.estado in ('recebida', 'em_execucao') then
      if auto and exists (select 1 from pts_hml.d4_ac_execucoes e where e.ordem = o.id and e.estado = 'em_curso') then continue; end if;
      if o.expira_em <= now() + interval '30 minutes' and pts_hml.cfg('d7_vigia')->'ligado' = 'true'::jsonb then continue; end if;   -- daqui em diante é "vence em menos de 30 min"
      select max(z.id) id, max(z.em) em into a from pts_hml.ordem_atividade z where z.ordem = o.id;
      if greatest(a.em, o.atualizada_em) < now() - make_interval(mins => coalesce((c->>'sem_sinal')::int, 45)) then assunto := 'ordens_paradas'; motivo := 'sem_sinal'; marca := 's' || coalesce(a.id, 0); return next; end if;
      continue; end if;
    -- acionamentos desta rodada da ordem: depois da última vez em que foi recebida ou impedida
    select count(*) n, min(x.em) filter (where x.resultado = 'aceito') aceito, (array_agg(x.resultado order by x.id desc) filter (where x.resultado <> 'pendente'))[1] ultimo,
        (array_agg(coalesce(x.status_http, 0) order by x.id desc) filter (where x.resultado <> 'pendente'))[1] st into a
      from pts_hml.acionamentos_central x where x.ordem = o.id and x.em > coalesce((select z.em from pts_hml.ordem_atividade z where z.id = o.corte), '-infinity');
    if a.n > 0 and (o.estado = 'acionada' or o.reacionar) then
      if a.ultimo = 'falhou' then assunto := 'acionamentos_falhos'; motivo := 'falhou'; marca := 'f' || o.corte; codigo := a.st; return next;
      elsif a.aceito < now() - make_interval(mins => coalesce((c->>'sem_recebida')::int, 10)) then assunto := 'ordens_paradas'; motivo := 'sem_recebida'; marca := 'r' || o.corte; return next; end if;
      continue; end if;
    -- na fila. Sem janela, espera a janela; com o desenvolvedor ocupado, espera a vez: nenhum dos dois é parada
    if j.id is null or o.estado <> 'pendente' or exists (select 1 from pts_hml.ordens x where x.para = o.para and x.id <> o.id and x.tipo <> 'controle' and x.estado in ('acionada', 'recebida', 'em_execucao')) then continue; end if;
    if greatest(o.criada_em, o.atualizada_em, j.inicio, (select max(x.atualizada_em) from pts_hml.ordens x where x.para = o.para and x.id <> o.id and x.estado <> 'pendente')) > now() - make_interval(mins => coalesce((c->>'fila')::int, 15)) then continue; end if;
    m := pts_hml._central_saldo(o.para)->>'motivo';
    motivo := case when m in ('bloqueado', 'politica') then 'canal' when not j.agentes ? o.para or (j.escopo is not null and not (j.escopo ? coalesce(o.tarefa, ''))) then 'fora_da_janela'
      when m in ('teto_24h', 'orcamento', 'janela') then 'limite' when not coalesce((select k.ativo from pts_hml.canais k where k.agente = o.para), false) then 'canal' else 'fila' end;
    if auto and o.para ~ '^desenvolvedor-[4-8]$' then   -- quem aciona é a distribuição do D4: fora do horário dele ou em pausa, é espera combinada
      bloq := pts_hml.d4_ac_bloqueio(o.para, o.tipo, o.tarefa, true); if bloq ~ '^(janela_individual|pausa):' then continue; end if;
      if motivo = 'fila' then motivo := 'distribuicao'; end if; end if;
    assunto := 'ordens_paradas'; marca := 'q' || o.corte; return next;
  end loop; end $$;
-- as deste caso que continuam assim
create function vigia_d8.paradas_de(episodio bigint) returns table (id bigint, ordem_id text, para text, motivo text, codigo int, tentativas int) language sql stable set search_path = pg_catalog, pg_temp as $$
  select o.id, o.ordem_id, o.para, n.motivo, n.codigo, o.reacionamentos from vigia_d8.paradas_agora() n join pts_hml.ordens o on o.id = n.ordem
   where exists (select 1 from vigia_d8.paradas p where p.episodio = $1 and p.ordem = n.ordem and p.assunto = n.assunto and p.marca = n.marca) order by o.id $$;

-- os textos são fixos: nada escrito por agente entra num aviso
create function vigia_d8.texto(e vigia_d8.episodios) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare t text; x text; quem text := 'renato'; f timestamptz; n int; m int; k int; ms text[]; begin
  if e.assunto like 'janela:%' then
    select least(coalesce(j.encerrada_em, j.fim), j.fim) into f from pts_hml.janelas j where j.id = e.alvo::bigint;
    if e.etapa = 3 then t := 'Operação parada: sem janela'; x := 'A última janela terminou em ' || vigia_d8.hora(f) || '. Nada novo é acionado até o Renato assinar outra.';
    else t := 'A janela termina em menos de ' || case e.etapa when 1 then '60' else '30' end || ' min'; x := 'Fim em ' || vigia_d8.hora(f) || '. Assinar a próxima para a operação não parar.'; end if;
  elsif e.assunto like 'credencial:%' then f := to_timestamp(e.alvo::bigint);
    if e.etapa = 4 then t := 'Credencial vencida: ' || vigia_d8.nome(e.agente); x := 'Venceu em ' || vigia_d8.hora(f) || '. Esse desenvolvedor não recebe nem responde até renovar.';
    else t := 'Credencial vencendo: ' || vigia_d8.nome(e.agente); x := 'Vence em ' || vigia_d8.hora(f) || '. Renovar antes para ele não parar.'; end if;
  elsif e.assunto = 'sem_tratamento' then t := 'A Joana não confirmou avisos'; x := 'Há conclusão ou impedimento sem confirmação há mais de 1 hora. Abrir a conversa com a Joana.';
  elsif e.assunto = 'meia_noite' then quem := 'd1'; t := 'A parada da meia-noite voltou'; x := 'Falta reaplicar a regra do dia inteiro: d4_acionamento.sql na versão que já a traz, ou dia_inteiro.sql depois da antiga. Sem isso, a operação para 25 minutos antes da meia-noite.';
  elsif e.assunto = 'ordens_vencendo' then quem := 'joana';
    select count(*), min(o.expira_em), string_agg(case when o.i <= 3 then case when o.ordem_id ~ '^ORD-\d{8}-[0-9A-Z]{8}$' then o.ordem_id else 'ordem sem código' end || ' (' || vigia_d8.nome(o.para) || ')' end, ', ' order by o.i)
      into n, f, x from (select v.*, row_number() over (order by v.expira_em, v.id) i from vigia_d8.vencendo(e.id) v) o;
    t := case n when 1 then 'Uma ordem em andamento vence' else n || ' ordens em andamento vencem' end || ' em menos de 30 min';
    x := x || case when n > 3 then ' e mais ' || n - 3 else '' end || case n when 1 then '. Vence em ' else '. A primeira vence em ' end || vigia_d8.hora(f)
      || '. Depois disso não aceita conclusão, nem com janela nova. Não emitir outra antes: se não concluir, esperar o impedimento, cancelar a vencida e continuar do commit salvo.';
  elsif e.assunto = 'recuperacao' then quem := 'd1'; t := 'A recuperação automática falhou'; x := 'Sessão que cair não volta sozinha até corrigir. Os avisos continuam.';
  elsif e.assunto = 'ordens_nao_iniciadas' then quem := 'joana';
    select count(*), string_agg(case when o.i <= 3 then case when o.ordem_id ~ '^ORD-\d{8}-[0-9A-Z]{8}$' then o.ordem_id else 'ordem sem código' end || ' (' || vigia_d8.nome(o.para) || ')' end, ', ' order by o.i)
      into n, x from (select v.*, row_number() over (order by v.id) i from vigia_d8.nao_iniciadas(e.id) v) o;
    t := case when n > 1 then n || ' ordens venceram sem começar' else 'Uma ordem venceu sem começar' end;
    x := coalesce(x || case when n > 3 then ' e mais ' || n - 3 else '' end || '. ', '') || case when n > 1 then 'Nada foi feito nelas. Cancelar as vencidas e emitir de novo só as que ainda forem necessárias, citando a anterior.'
      else 'Nada foi feito nela. Cancelar a vencida e, se ainda for necessária, emitir outra citando a anterior.' end;
  elsif e.assunto = 'ordens_reabertas' then quem := 'joana';   -- a vigia também usa esta chave quando a própria Central devolveu a ordem à fila: por isso "voltou à fila", e não "reaberta"
    select count(*), count(o.c), string_agg(case when o.i <= 3 then case when o.ordem_id ~ '^ORD-\d{8}-[0-9A-Z]{8}$' then o.ordem_id else 'ordem sem código' end || ' (' || vigia_d8.nome(o.para) || coalesce(', commit ' || o.c, ', sem commit registrado') || ')' end, ', ' order by o.i)
      into n, m, x from (select v.*, row_number() over (order by v.id) i, (select substring(z->>'commit' from '^[0-9a-f]{40}$') from jsonb_array_elements(pts_hml.d7_situacao()->'a_recuperar') z where z->>'ordem' = v.ordem_id limit 1) c
        from vigia_d8.nao_iniciadas(e.id) v) o;
    t := case when n > 1 then n || ' ordens já recebidas voltaram à fila e venceram' else 'Uma ordem já recebida voltou à fila e venceu' end;
    x := coalesce(x || case when n > 3 then ' e mais ' || n - 3 else '' end || '. ', '') || case when n > 0 and m = n then 'Há trabalho salvo: ler o commit antes de cancelar.' when m > 0 then 'Pode haver trabalho salvo: antes de cancelar, ler o commit ou, sem ele, conferir o ramo da ordem no GitHub.'
      else 'Pode haver trabalho sem registro: conferir o ramo da ordem no GitHub antes de cancelar.' end || case when n > 1 then ' Emitir de novo só as que ainda forem necessárias, continuando desse ponto e citando a anterior.' else ' Se ainda for necessária, emitir outra que continue desse ponto, citando a anterior.' end;
  elsif e.assunto = 'acionamentos_falhos' then
    select count(*), count(*) filter (where o.codigo in (401, 403, 404)), count(*) filter (where o.tentativas > 0), string_agg(case when o.i <= 3 then case when o.ordem_id ~ '^ORD-\d{8}-[0-9A-Z]{8}$' then o.ordem_id else 'ordem sem código' end || ' (' || vigia_d8.nome(o.para)
        || case when o.codigo between 100 and 599 then ', código ' || o.codigo else ', sem resposta do canal' end || ')' end, ', ' order by o.i)
      into n, m, k, x from (select v.*, row_number() over (order by v.id) i from vigia_d8.paradas_de(e.id) v) o;
    quem := case when m > 0 then 'd1' else 'joana' end; t := case when n > 1 then n || ' ordens com acionamento que falhou' else 'O acionamento de uma ordem falhou' end;
    x := coalesce(x || case when n > 3 then ' e mais ' || n - 3 else '' end || '. ', '') || case when m > 0 then 'Código 401, 403 ou 404 é a chave ou o endereço do canal: o D1 precisa conferir, repetir não resolve. ' else '' end
      || case when k < n or n = 0 then 'A Central tenta mais uma vez sozinha, uns 20 minutos depois.' else 'A tentativa automática já foi usada: se ninguém receber, vem o impedimento.' end || ' Não emitir outra antes: a sessão pode ter começado mesmo assim.';
  elsif e.assunto = 'ordens_paradas' then quem := 'joana';
    select count(*), array_agg(distinct o.motivo), string_agg(case when o.i <= 3 then case when o.ordem_id ~ '^ORD-\d{8}-[0-9A-Z]{8}$' then o.ordem_id else 'ordem sem código' end || ' (' || vigia_d8.nome(o.para) || '): '
        || case o.motivo when 'sem_recebida' then 'acionada e não recebida' when 'sem_sinal' then 'em andamento, sem sinal' when 'fora_da_janela' then 'fora da janela aberta' when 'limite' then 'limite de acionamentos usado'
             when 'canal' then 'canal desligado ou bloqueado' when 'distribuicao' then 'a distribuição automática não a acionou' else 'na fila, sem ser acionada' end end, '; ' order by o.i)
      into n, ms, x from (select v.*, row_number() over (order by v.id) i from vigia_d8.paradas_de(e.id) v) o;
    t := case when n > 1 then n || ' ordens paradas' else 'Uma ordem está parada' end;
    x := coalesce(x || case when n > 3 then ' e mais ' || n - 3 else '' end || '. ', '') || concat_ws(' ',
      case when 'sem_sinal' = any(ms) then 'Sem sinal: conferir o ramo da ordem no GitHub antes de decidir.' end,
      case when 'sem_recebida' = any(ms) then 'Não recebida: a Central tenta mais uma vez sozinha e depois impede; não emitir outra antes.' end,
      case when ms && array['fila', 'fora_da_janela'] then 'Na fila ou fora da janela: não entra sozinha. Se ainda for necessária, cancelar e emitir outra citando a anterior, numa janela que inclua o desenvolvedor e a tarefa.' end,
      case when ms && array['limite', 'canal'] then 'Limite ou canal: emitir outra agora também não anda.' end,
      case when 'distribuicao' = any(ms) then 'Distribuição automática: conferir antes de emitir outra.' end);
  elsif e.assunto = 'limites' then quem := 'd1'; t := 'Uso do conector sem medição'; x := 'O conector está com limites separados, mas a vigia não tem os números. Aplicar vigia_orcamento.sql com o mesmo texto do MCP_ORCAMENTO. Até lá, nenhum aviso de limite do conector sai.';
  elsif e.assunto = 'conector' then quem := 'joana'; t := 'Conector da Joana perto do limite';
    -- com limites separados, um conselho para cada limite apertado agora, do mais cheio ao mais folgado; se todos já caíram, só o do mais cheio
    select string_agg(case when q.nome = 'leituras' then case when q.uso < 85 then 'As leituras passaram de 70% do limite da hora. Usar a leitura consolidada.' else 'As leituras passaram de 85% do limite da hora. Parar as avulsas e usar só a leitura consolidada.' end
        when q.nome = 'escritas' then case when q.uso < 85 then 'As escritas passaram de 70% do limite da hora. Juntar comentários e registros e não incluir outro desenvolvedor agora.' else 'As escritas passaram de 85% do limite da hora. Emitir só as ordens necessárias: as próximas podem ser recusadas.' end
        when q.nome = 'escritas fora da reserva das ordens' then case when q.uso < 85 then 'Comentários e registros passaram de 70% do limite da hora. Juntar vários num só. As ordens têm reserva própria.' else 'Comentários e registros passaram de 85% do limite da hora. Parar os que puderem esperar. As ordens têm reserva própria.' end end, ' ' order by q.i)
      into x from (select y.*, row_number() over (order by y.uso desc, y.o) i from (select z->>'nome' nome, (z->>'usadas')::numeric * 100 / (z->>'limite')::numeric uso, o
        from jsonb_array_elements(coalesce(pts_hml.d7_situacao()->'conector'->'limites', '[]')) with ordinality l(z, o)) y) q where q.uso >= 70 or q.i = 1;
    -- sem limites separados (ou na vigia a9b6654), vale o texto da cota única
    x := coalesce(x, case when e.grave then 'Passou de 85% da cota da hora. Parar as leituras avulsas: as ordens podem ser recusadas.' else 'Passou de 70% da cota da hora. Agrupar as leituras e não incluir outro desenvolvedor agora.' end);
  elsif e.assunto = 'vigia' then quem := 'd1'; t := 'A vigia parou de rodar'; x := 'Sem rodada há mais de 15 minutos. A recuperação e os outros avisos estão parados.';
  else quem := 'd1'; t := 'Alerta da vigia'; x := 'Tipo novo, ainda sem texto próprio. Ver a lista de avisos da Central.'; end if;
  return jsonb_build_object('titulo', t, 'texto', x, 'quem_age', quem); end $$;

create function vigia_d8.abrir(p_alerta bigint, p_assunto text, p_tipo text, p_etapa int, p_grave boolean, p_agente text, p_ordem bigint, p_alvo text) returns void language plpgsql set search_path = pg_catalog, pg_temp as $$
declare e vigia_d8.episodios; begin
  select * into e from vigia_d8.episodios where assunto = p_assunto and resolvido_em is null for update;
  if e.id is null then
    insert into vigia_d8.episodios (assunto, tipo, etapa, grave, agente, ordem, alvo) values (p_assunto, p_tipo, p_etapa, p_grave, p_agente, p_ordem, p_alvo) returning * into e;
  elsif p_etapa > e.etapa then   -- piorou: é um aviso novo, e o "ciente" de antes não vale para ele
    update vigia_d8.episodios set etapa = p_etapa, tipo = p_tipo, grave = p_grave, fatos = fatos + 1, etapa_em = clock_timestamp(), ultimo_em = clock_timestamp(), ciente_renato = null, ciente_joana = null where id = e.id;
  else update vigia_d8.episodios set fatos = fatos + 1, ultimo_em = clock_timestamp() where id = e.id; end if;
  if p_alerta is not null then insert into vigia_d8.fatos (alerta, episodio) values (p_alerta, e.id); end if; end $$;

-- o problema ainda existe? null = existe; texto = por que acabou
create function vigia_d8.acabou(e vigia_d8.episodios, s jsonb) returns text language plpgsql stable set search_path = pg_catalog, pg_temp as $$
declare r jsonb; q timestamptz; begin
  if e.assunto like 'janela:%' then
    if exists (select 1 from pts_hml.janelas j where j.encerrada_em is null and j.fim > now() and j.id <> e.alvo::bigint) then return 'outra janela está aberta'; end if;
    if e.etapa < 3 and not exists (select 1 from pts_hml.janelas j where j.id = e.alvo::bigint and j.encerrada_em is null and j.fim > now()) then return 'a janela terminou'; end if;
  elsif e.assunto like 'credencial:%' then
    if not exists (select 1 from jsonb_array_elements(s->'credenciais') c where c->>'agente' = e.agente and extract(epoch from (c->>'vence')::timestamptz)::bigint = e.alvo::bigint) then return 'credencial renovada ou retirada'; end if;
  elsif e.assunto = 'sem_tratamento' then if (s->>'avisos_sem_confirmacao')::int = 0 then return 'avisos confirmados'; end if;
  elsif e.assunto = 'meia_noite' then if not (s->>'parada_da_meia_noite')::boolean then return 'regra reaplicada'; end if;
  elsif e.assunto = 'ordens_vencendo' then if not exists (select 1 from vigia_d8.vencendo(e.id)) then return 'as ordens terminaram ou venceram'; end if;   -- daqui em diante é o impedimento, pelo caminho do D1
  elsif e.assunto = 'recuperacao' then select resultado, rodou_em into r, q from pts_hml.d7_vigia_estado; if q > e.ultimo_em and not coalesce(r->'recuperacao' ? 'erro', false) then return 'a recuperação voltou'; end if;
  elsif e.assunto in ('ordens_nao_iniciadas', 'ordens_reabertas') then if not exists (select 1 from vigia_d8.nao_iniciadas(e.id)) then return 'as ordens foram canceladas, refeitas ou venceram há mais de 24 horas'; end if;
  elsif e.assunto in ('ordens_paradas', 'acionamentos_falhos') then if not exists (select 1 from vigia_d8.paradas_de(e.id)) then return 'as ordens voltaram a andar ou já têm outro aviso'; end if;
  elsif e.assunto = 'limites' then if s->'conector'->>'modo' is distinct from 'sem_numeros' then return 'a vigia voltou a medir o conector'; end if;
  elsif e.assunto = 'conector' and s->'conector'->>'modo' = 'sem_numeros' then return 'o uso deixou de ser medido: faltam os números';
  elsif e.assunto = 'conector' then   -- folga de 10 pontos: ficar oscilando em 70% não gera um aviso por hora
    if coalesce((s->>'uso_conector_1h')::int, 0) * 100 < 60 * coalesce((pts_hml.cfg('d7_vigia')->>'cota_hora')::int, 60) then return 'uso voltou ao normal'; end if;
  elsif e.assunto = 'vigia' then if not (s->'vigia'->>'ligada')::boolean or not (s->'vigia'->>'atrasada')::boolean then return 'a vigia voltou ou foi desligada'; end if;
  elsif e.aberto_em < now() - interval '24 hours' then return 'mais de 24 horas'; end if;
  return null; end $$;

create function vigia_d8.token() returns text language sql volatile set search_path = pg_catalog, pg_temp as $$ select encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'utf8')), 'hex') $$;
create function vigia_d8.sha(t text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$ select encode(sha256(convert_to(t, 'utf8')), 'hex') $$;
create function vigia_d8.chamar(funcao text, envio bigint, tok text) returns void language plpgsql set search_path = pg_catalog, pg_temp as $$ begin
  perform net.http_post(url := (vigia_d8.cfg('funcoes') #>> '{}') || '/' || funcao || '/despachar', body := jsonb_build_object('envio', envio, 'token', tok),
    headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 15000); end $$;
-- o número do aviso que está na vez: 0; depois da entrega e sem "ciente", UM lembrete (30 min se é grave, 24 h se não é). Nunca mais que isso por etapa.
create function vigia_d8.vez(e vigia_d8.episodios, primeira timestamptz) returns int language sql stable set search_path = pg_catalog, pg_temp as $$
  select case when primeira is null then 0 when primeira < clock_timestamp() - case when e.grave then interval '30 minutes' else interval '24 hours' end then 1 else 0 end $$;

-- Joana: pelo caminho do D1 (prova_eventos.envios → mcp-eventos-prova/despachar → ChatGPT). Só para quem assinou solutions.estudio.vigia.
create function vigia_d8.para_joana(e vigia_d8.episodios) returns int language plpgsql set search_path = pg_catalog, pg_temp as $$
declare a prova_eventos.assinaturas; v prova_eventos.envios; m vigia_d8.envios; k int; eid text; tok text; corpo text; begin
  select * into a from prova_eventos.assinaturas s where s.nome = 'solutions.estudio.vigia' and s.cancelada_em is null and s.verificada_em is not null and s.refresh_before > now()
    order by s.verificada_em desc, s.criada_em desc, s.id limit 1;   -- duas conversas assinadas: avisa uma, a mais recente
  if a.id is null then return 0; end if;
  k := vigia_d8.vez(e, (select min(x.entregue_em) from vigia_d8.envios d join prova_eventos.envios x on x.event_id = d.event_id where d.episodio = e.id and d.etapa = e.etapa));
  if exists (select 1 from vigia_d8.envios d join prova_eventos.envios x on x.event_id = d.event_id where d.episodio = e.id and d.etapa = e.etapa and d.lembrete = k and x.entregue_em is not null) then return 0; end if;
  eid := 'evt_est_' || left(vigia_d8.sha('vigia|' || (select instalacao from vigia_d8.estado) || '|' || a.id || '|' || e.id || '|' || e.etapa || '|' || k), 24); tok := vigia_d8.token();
  select * into m from vigia_d8.envios where event_id = eid for update;
  if m.id is null then
    -- outro endereço ainda válido com o mesmo aviso em andamento: espera ele esgotar, para não chegar duas vezes (pedido perdido não conta)
    if exists (select 1 from vigia_d8.envios d join prova_eventos.envios x on x.event_id = d.event_id join prova_eventos.assinaturas s on s.id = x.assinatura
                where d.episodio = e.id and d.etapa = e.etapa and d.lembrete = k and s.cancelada_em is null and s.refresh_before > now() and ((x.tentativas = 0 and d.pedido_em > clock_timestamp() - interval '3 minutes') or (x.tentativas between 1 and 4 and x.criado_em > now() - interval '40 minutes'))) then return 0; end if;
    corpo := jsonb_build_object('eventId', eid, 'name', a.nome, 'timestamp', to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'data',
      (vigia_d8.texto(e)) || jsonb_build_object('aviso', e.id, 'tipo', e.tipo, 'etapa', e.etapa, 'grave', e.grave, 'agente', case when e.agente ~ '^(dev1-claude|desenvolvedor-[2-8])$' then e.agente end,
        'desde', to_char(e.aberto_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'lembrete', k), 'cursor', null)::text;
    insert into prova_eventos.envios (event_id, assinatura, corpo, token_sha) values (eid, a.id, corpo, vigia_d8.sha(tok)) returning * into v;
    insert into vigia_d8.envios (episodio, etapa, lembrete, canal, event_id) values (e.id, e.etapa, k, 'joana', eid);
  else   -- as tentativas 2 a 5 são do ciclo do D1. Aqui só o que ele não refaz: pedido que se perdeu (0 tentativas) e o que esgotou (de hora em hora)
    select * into v from prova_eventos.envios where event_id = eid for update;
    if not ((v.tentativas = 0 and m.pedido_em < clock_timestamp() - interval '3 minutes')
         or ((v.tentativas >= 5 or v.status_http in (410, 413)) and m.pedido_em < clock_timestamp() - interval '1 hour')) then return 0; end if;
    update prova_eventos.envios set token_sha = vigia_d8.sha(tok) where id = v.id; update vigia_d8.envios set pedido_em = clock_timestamp() where id = m.id;
  end if;
  perform vigia_d8.chamar('mcp-eventos-prova', v.id, tok); return 1; end $$;

-- tablet: Web Push, um envio por aparelho ligado. Tentativas com espera de 2, 4, 8… até 60 min, enquanto o problema existir.
create function vigia_d8.para_tablet(e vigia_d8.episodios) returns int language plpgsql set search_path = pg_catalog, pg_temp as $$
declare a vigia_d8.aparelhos; m vigia_d8.envios; k int; tok text; n int := 0; begin
  for a in select * from vigia_d8.aparelhos x where x.desligado_em is null and vigia_d8.renato(x.pessoa) order by x.ligado_em loop
    k := vigia_d8.vez(e, (select min(entregue_em) from vigia_d8.envios where episodio = e.id and etapa = e.etapa and aparelho = a.id)); tok := vigia_d8.token();
    select * into m from vigia_d8.envios where episodio = e.id and etapa = e.etapa and lembrete = k and aparelho = a.id for update;
    if m.id is null then insert into vigia_d8.envios (episodio, etapa, lembrete, canal, aparelho, token_sha) values (e.id, e.etapa, k, 'tablet', a.id, vigia_d8.sha(tok)) returning * into m;
    elsif m.entregue_em is null and m.pedido_em + make_interval(mins => least(power(2, least(greatest(m.tentativas, 1), 6)), 60)::int) < clock_timestamp() then
      update vigia_d8.envios set token_sha = vigia_d8.sha(tok), pedido_em = clock_timestamp() where id = m.id;
    else continue; end if;
    perform vigia_d8.chamar('avisos-vigia-tablet', m.id, tok); n := n + 1; end loop;
  return n; end $$;

-- ao desligar: os avisos desta pasta que ainda não chegaram à Joana param, inclusive o que já saiu do banco e ainda não foi buscado (o código de uso muda).
-- Só toca nas linhas que nasceram aqui (vigia_d8.envios); mensagem e desenvolvedor, do D1 e do D4, seguem iguais. 5 tentativas é como o D1 já marca o que não se repete.
-- A trava, de milissegundos, espera o ciclo do D1 que estiver no meio; sem ela, ele poderia reemitir um aviso já encerrado. Se não vier em 3 s, encerra mesmo assim.
create function vigia_d8.encerrar_envios() returns int language plpgsql set search_path = pg_catalog, pg_temp as $$
declare n int; antes text := current_setting('lock_timeout'); begin
  perform pg_advisory_xact_lock(hashtext('d8-avisos-vigia'));   -- o ciclo daqui termina antes
  begin set local lock_timeout = '3s'; lock table prova_eventos.envios in access exclusive mode; exception when lock_not_available then null; end;
  perform set_config('lock_timeout', antes, true);
  update prova_eventos.envios v set tentativas = greatest(v.tentativas, 5), token_sha = vigia_d8.sha(vigia_d8.token()), erro = 'encerrado: alertas da vigia desligados'
    from vigia_d8.envios d where d.event_id = v.event_id and d.canal = 'joana' and v.entregue_em is null;
  get diagnostics n = row_count;
  update vigia_d8.envios d set pedido_em = '-infinity' from prova_eventos.envios v where v.event_id = d.event_id and v.entregue_em is null;   -- se religar com o problema ainda aberto, sai no primeiro ciclo
  return n; end $$;

create function vigia_d8.ciclo() returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare al record; t record; e vigia_d8.episodios; s jsonb; m text; r jsonb := '{"ligado": true}'; erros jsonb := '{}'; novos int := 0; fim int := 0; nj int := 0; nt int := 0; etapa_nova int; begin
  if not pg_try_advisory_xact_lock(hashtext('d8-avisos-vigia')) then return jsonb_build_object('ocupado', true); end if;
  if not vigia_d8.ligado() then return jsonb_build_object('ligado', false); end if;   -- depois da trava: quem desliga espera o ciclo, e o ciclo seguinte já vê desligado
  begin s := pts_hml.d7_situacao(); exception when others then erros := erros || jsonb_build_object('situacao', sqlstate); end;

  -- 1. alertas novos da vigia (sem cursor: um alerta gravado fora de ordem não se perde)
  for al in select a.* from pts_hml.alertas a where a.chave like 'd7:%' and a.em > now() - interval '48 hours' and not exists (select 1 from vigia_d8.fatos f where f.alerta = a.id) order by a.id loop
    begin
      select * into t from vigia_d8.traduzir(al.chave, al.tipo, al.agente);
      if t.assunto = 'ordens_vencendo' then   -- as que chegam juntas saem num aviso; uma a mais, ainda em andamento, é uma etapa nova
        select coalesce(max(p.etapa), 0) + case when exists (select 1 from pts_hml.ordens o where o.id = al.ordem and o.estado in ('recebida', 'em_execucao') and o.expira_em > now()) then 1 else 0 end
          into t.etapa from vigia_d8.episodios p where p.assunto = t.assunto and p.resolvido_em is null;
      elsif t.assunto in ('ordens_nao_iniciadas', 'ordens_reabertas') then   -- a mesma regra, com as que continuam paradas
        select coalesce(max(p.etapa), 0)::int + (select count(*)::int from pts_hml.d7_nao_iniciadas() n where n.id = al.ordem) into t.etapa from vigia_d8.episodios p where p.assunto = t.assunto and p.resolvido_em is null;
      elsif t.assunto = 'conector' then   -- etapa nova: um limite que entra numa faixa em que ainda não tinha entrado neste caso (a hora da chave não conta), salvo se o caso já está numa faixa pior
        select coalesce(max(p.etapa), 0) + case when (t.grave or not coalesce(bool_or(p.grave), false)) and not exists (select 1 from vigia_d8.fatos f join vigia_d8.episodios q on q.id = f.episodio join pts_hml.alertas x on x.id = f.alerta
              where q.assunto = 'conector' and q.resolvido_em is null and substring(x.chave from '^d7:cota:\d{10}(.*)$') = substring(al.chave from '^d7:cota:\d{10}(.*)$')) then 1 else 0 end
          into t.etapa from vigia_d8.episodios p where p.assunto = t.assunto and p.resolvido_em is null; end if;
      perform vigia_d8.abrir(al.id, t.assunto, al.tipo, t.etapa, t.grave, al.agente, al.ordem, t.alvo); novos := novos + 1;
    exception when others then erros := erros || jsonb_build_object('alerta_' || al.id, sqlstate); end;
  end loop;
  -- 1b. ordens paradas e acionamentos que falharam. As que chegam juntas são um aviso; a mesma ocorrência não volta em menos de 24 h, nem se o caso dela já se encerrou
  begin
    for t in select n.assunto, array_agg(n.ordem order by n.ordem) ordens, array_agg(n.marca order by n.ordem) marcas from vigia_d8.paradas_agora() n
              where not exists (select 1 from vigia_d8.paradas p join vigia_d8.episodios q on q.id = p.episodio where p.ordem = n.ordem and p.assunto = n.assunto and p.marca = n.marca and (q.resolvido_em is null or p.em > now() - interval '24 hours'))
              group by n.assunto order by n.assunto loop
      select coalesce(max(p.etapa), 0) + 1 into etapa_nova from vigia_d8.episodios p where p.assunto = t.assunto and p.resolvido_em is null;
      perform vigia_d8.abrir(null, t.assunto, case t.assunto when 'ordens_paradas' then 'ordem_parada' else 'acionamento_falhou' end, etapa_nova, false, null, null, null); novos := novos + 1;
      insert into vigia_d8.paradas (episodio, assunto, ordem, marca) select p.id, t.assunto, u.o, u.m from vigia_d8.episodios p, unnest(t.ordens, t.marcas) u(o, m) where p.assunto = t.assunto and p.resolvido_em is null;
    end loop;
  exception when others then erros := erros || jsonb_build_object('paradas', sqlstate); end;
  -- 2. a própria vigia parou: ela não consegue avisar isso. Espera 6 min para não acusar quem acabou de ser ligado
  if s is not null then
    if (s->'vigia'->>'ligada')::boolean and (s->'vigia'->>'atrasada')::boolean then
      update vigia_d8.estado set vigia_parada_desde = coalesce(vigia_parada_desde, now()) where id = 1;
      if (select vigia_parada_desde from vigia_d8.estado) < now() - interval '6 minutes' and not exists (select 1 from vigia_d8.episodios where assunto = 'vigia' and resolvido_em is null) then
        perform vigia_d8.abrir(null, 'vigia', 'vigia_parada', 1, true, null, null, null); novos := novos + 1; end if;
    else update vigia_d8.estado set vigia_parada_desde = null where id = 1; end if;
  end if;
  -- 3. o que a Joana já confirmou (estudio_confirmar, que já existe), na etapa em que o problema está agora
  update vigia_d8.episodios p set ciente_joana = x.confirmado_em from vigia_d8.envios d join prova_eventos.envios x on x.event_id = d.event_id
   where d.episodio = p.id and d.etapa = p.etapa and p.resolvido_em is null and p.ciente_joana is null and x.confirmado_em is not null;
  -- 4. encerra o que acabou e avisa o resto. Um canal com defeito não segura o outro; se a situação não pôde ser lida, avisa mesmo assim
  for e in select * from vigia_d8.episodios where resolvido_em is null order by grave desc, id for update loop
    m := null; if s is not null then begin m := vigia_d8.acabou(e, s); exception when others then erros := erros || jsonb_build_object('conferir_' || e.id, sqlstate); end; end if;
    if m is not null then update vigia_d8.episodios set resolvido_em = clock_timestamp(), motivo = m where id = e.id; fim := fim + 1; continue; end if;
    if e.ciente_joana is null and e.assunto <> 'sem_tratamento' then
      begin nj := nj + vigia_d8.para_joana(e); exception when others then erros := erros || jsonb_build_object('joana', sqlstate); end; end if;
    if e.ciente_renato is null then
      begin nt := nt + vigia_d8.para_tablet(e); exception when others then erros := erros || jsonb_build_object('tablet', sqlstate); end; end if;
  end loop;
  r := r || jsonb_build_object('alertas_novos', novos, 'encerrados', fim, 'joana', nj, 'tablet', nt, 'erros', erros);
  update vigia_d8.estado set ciclo_em = clock_timestamp(), resultado = r where id = 1; return r; end $$;

-- PORTA DA TELA: só o login do Renato. ler | ciente | aparelho_ligar | aparelho_desligar
create function public.avisos_vigia(op text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare quem uuid := auth.uid(); s record; n int; begin
  if quem is null or not vigia_d8.renato(quem) then raise exception 'sem acesso aos avisos da vigia' using errcode = '42501'; end if;
  if op = 'ler' then
    select * into s from vigia_d8.estado;
    return jsonb_build_object('formato', 'AVISO-VIGIA/1', 'lido_em', clock_timestamp(), 'ligado', vigia_d8.ligado(),
      'atrasado', vigia_d8.ligado() and coalesce(s.ciclo_em < now() - interval '5 minutes', true), 'com_erro', coalesce(s.resultado->'erros' <> '{}'::jsonb, false),
      'vigia_ligada', coalesce(pts_hml.cfg('d7_vigia')->'ligado' = 'true'::jsonb, false),
      'joana_assinada', exists (select 1 from prova_eventos.assinaturas a where a.nome = 'solutions.estudio.vigia' and a.cancelada_em is null and a.verificada_em is not null and a.refresh_before > now()),
      'chave_push', vigia_d8.cfg('chave_push'), 'aparelhos', coalesce((select jsonb_agg(vigia_d8.sha(a.endpoint)) from vigia_d8.aparelhos a where a.pessoa = quem and a.desligado_em is null), '[]'::jsonb),
      'avisos', coalesce((select jsonb_agg(vigia_d8.texto(e) || jsonb_build_object('id', e.id, 'tipo', e.tipo, 'etapa', e.etapa, 'grave', e.grave, 'desde', e.aberto_em, 'etapa_em', e.etapa_em,
          'ciente', e.ciente_renato is not null, 'joana_ciente', e.ciente_joana is not null) order by e.grave desc, e.etapa_em desc) from vigia_d8.episodios e where e.resolvido_em is null), '[]'::jsonb));
  elsif op = 'ciente' then   -- vale para a etapa que a pessoa viu; se piorou nesse meio-tempo, o aviso novo continua
    if coalesce(p->>'id', '') !~ '^\d{1,18}$' or coalesce(p->>'etapa', '') !~ '^\d{1,2}$' then raise exception 'pedido malformado' using errcode = '22023'; end if;
    update vigia_d8.episodios set ciente_renato = coalesce(ciente_renato, clock_timestamp()) where id = (p->>'id')::bigint and etapa = (p->>'etapa')::int and resolvido_em is null; get diagnostics n = row_count;
    return jsonb_build_object('ok', n = 1);
  elsif op = 'aparelho_ligar' then
    -- só os serviços de notificação dos navegadores: o servidor nunca é levado a chamar outro endereço
    if coalesce(p->>'endpoint', '') !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/[!-~]+$' or length(p->>'endpoint') > 1000
       or coalesce(p->>'p256dh', '') !~ '^B[A-Za-z0-9_-]{86}$' or coalesce(p->>'auth', '') !~ '^[A-Za-z0-9_-]{22}$' then raise exception 'aparelho fora do formato' using errcode = '22023'; end if;
    insert into vigia_d8.aparelhos (pessoa, endpoint, p256dh, auth, nome) values (quem, p->>'endpoint', p->>'p256dh', p->>'auth', left(p->>'nome', 60))
      on conflict (endpoint) do update set pessoa = excluded.pessoa, p256dh = excluded.p256dh, auth = excluded.auth, nome = excluded.nome, desligado_em = null, motivo = null;
    return jsonb_build_object('ok', true);
  elsif op = 'aparelho_desligar' then
    update vigia_d8.aparelhos set desligado_em = clock_timestamp(), motivo = 'pedido da pessoa' where endpoint = p->>'endpoint' and pessoa = quem and desligado_em is null; return jsonb_build_object('ok', true);
  end if;
  raise exception 'operação desconhecida' using errcode = '22023'; end $$;

-- PORTA DA BORDA (avisos-vigia-tablet), só service_role: pegar | resultado
create function public.avisos_vigia_borda(op text, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare m vigia_d8.envios; e vigia_d8.episodios; a vigia_d8.aparelhos; st int; begin
  select * into m from vigia_d8.envios where id = (p->>'envio')::bigint and canal = 'tablet' and token_sha = vigia_d8.sha(p->>'token') for update;
  if m.id is null then return jsonb_build_object('status', 403); end if;
  if op = 'pegar' then
    select * into e from vigia_d8.episodios where id = m.episodio; select * into a from vigia_d8.aparelhos where id = m.aparelho;
    if m.entregue_em is not null then return jsonb_build_object('status', 409); end if;
    -- última conferência: resolvido, já visto, etapa superada, aparelho desligado ou pessoa sem acesso não recebe
    if not vigia_d8.ligado() or e.resolvido_em is not null or e.ciente_renato is not null or e.etapa <> m.etapa or (e.assunto = 'ordens_vencendo' and not exists (select 1 from vigia_d8.vencendo(e.id)))
       or (e.assunto in ('ordens_paradas', 'acionamentos_falhos') and not exists (select 1 from vigia_d8.paradas_de(e.id)))
       or (e.assunto in ('ordens_nao_iniciadas', 'ordens_reabertas') and not exists (select 1 from vigia_d8.nao_iniciadas(e.id))) or a.desligado_em is not null or not vigia_d8.renato(a.pessoa) then return jsonb_build_object('status', 410); end if;
    update vigia_d8.envios set tentativas = tentativas + 1 where id = m.id;
    return jsonb_build_object('status', 200, 'endpoint', a.endpoint, 'p256dh', a.p256dh, 'auth', a.auth, 'grave', e.grave, 'topico', 'vigia-' || e.id,
      'corpo', (vigia_d8.texto(e) || jsonb_build_object('v', 1, 'id', e.id, 'etapa', e.etapa, 'grave', e.grave, 'lembrete', m.lembrete))::text);
  elsif op = 'resultado' then st := (p->>'status_http')::int;
    update vigia_d8.envios set status_http = st, erro = left(p->>'erro', 200), entregue_em = case when st between 200 and 299 then coalesce(entregue_em, clock_timestamp()) else entregue_em end where id = m.id;
    if st in (404, 410) then update vigia_d8.aparelhos set desligado_em = clock_timestamp(), motivo = 'o navegador cancelou a inscrição' where id = m.aparelho and desligado_em is null; end if;
    return jsonb_build_object('status', 200);
  end if;
  return jsonb_build_object('status', 400); end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'vigia_d8'::regnamespace or p.oid in ('public.avisos_vigia(text, jsonb)'::regprocedure, 'public.avisos_vigia_borda(text, jsonb)'::regprocedure) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f); end loop; end $$;
grant execute on function public.avisos_vigia(text, jsonb) to authenticated;
grant execute on function public.avisos_vigia_borda(text, jsonb) to service_role;
commit;
