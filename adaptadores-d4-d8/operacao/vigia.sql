-- D7 · PROPOSTA, NÃO APLICADA. Vigia da operação 24 horas: recupera sessão caída e avisa antes de a operação parar. Nasce DESLIGADA (vigia_ligar.sql).
-- Depois de d4_acionamento.sql, cadastro.sql e despertar_joana_v03.sql. ADITIVO: não redefine função, tabela ou gatilho de ninguém.
-- Recuperação: chama a op "vigiar" do D4 e entrega a retomada ao ciclo que a Central já tem (reacionar), SÓ quando ela pode ser acionada agora.
--   Motivo: a Central transforma em impedimento toda retomada que chega sem janela aberta (regra C1 da v5.10). Aqui a ordem espera a janela nova.
-- Avisos: linhas em pts_hml.alertas, uma por fato. A Joana já lê essa lista (central_avisos). Nenhum texto livre de agente entra aqui.
-- Janelas delegadas do D4 (8c498ab; servem também à 7006dcd): opcionais, antes ou depois desta peça. Sem elas, ou com elas desligadas, tudo aqui responde como antes.
-- Volta: vigia_desligar.sql e vigia_volta.sql.
begin;
do $$ begin
  if to_regclass('pts_hml.d4_ac_execucoes') is null then raise exception 'PARAR: falta d4_acionamento.sql'; end if;
  if to_regprocedure('pts_hml.d4_finalidade(text,text)') is null then raise exception 'PARAR: falta o S20 (d4_finalidade)'; end if;
  if to_regclass('prova_eventos.dev_fila') is null then raise exception 'PARAR: falta o despertar da Joana v0.3'; end if;
  if to_regclass('pts_hml.d7_vigia_estado') is not null then raise exception 'PARAR: vigia já instalada'; end if;
end $$;

create table pts_hml.d7_vigia_estado (id int primary key check (id = 1), rodou_em timestamptz, resultado jsonb);
insert into pts_hml.d7_vigia_estado (id) values (1);
alter table pts_hml.d7_vigia_estado enable row level security;
revoke all on pts_hml.d7_vigia_estado from public, anon, authenticated, service_role;

-- limites separados do conector v31, no MESMO formato e com as MESMAS regras do MCP_ORCAMENTO (limite.ts, D1/D8). null = inválido: o conector também o ignora.
-- Devolve os números como inteiros simples: 60.0 e 6e1 são 60 para o conector, e o texto original pararia a conta mais adiante.
create function pts_hml.d7_orcamento(o jsonb) returns jsonb language plpgsql immutable set search_path = pts_hml, pg_temp as $$
declare k text; begin
  if jsonb_typeof(o) is distinct from 'object' or (select array_agg(z order by z) from jsonb_object_keys(o) z) is distinct from array['conexao_por_minuto', 'consolidada', 'escritas', 'geral', 'reenvio_min', 'reserva_ordens'] then return null; end if;
  foreach k in array array['conexao_por_minuto', 'consolidada', 'escritas', 'geral', 'reenvio_min', 'reserva_ordens'] loop
    if jsonb_typeof(o->k) <> 'number' then return null; end if;
    if (o->>k)::numeric <> trunc((o->>k)::numeric) or (o->>k)::numeric not between 1 and 600 then return null; end if; end loop;
  if (o->>'reserva_ordens')::numeric >= (o->>'escritas')::numeric or (o->>'reenvio_min')::numeric > 60 or (o->>'conexao_por_minuto')::numeric < 120 then return null; end if;
  return (select jsonb_object_agg(key, trunc(value::text::numeric)::int) from jsonb_each(o)); end $$;

-- uso do conector na última hora contra o limite que está VALENDO. O banco não lê a configuração da função, mas vê o efeito dela: só com os limites
-- separados ligados o conector grava "_conexao". Sem isso perto da última chamada, vale o limite único, mesmo que os números separados estejam cadastrados.
--   unico       leituras e escritas somadas contra cota_hora (60), como sempre
--   separado    cada limite por si: leituras; escritas; escritas que não são ordem (escritas menos a reserva)
--   sem_numeros separado ligado sem os números cadastrados: não há conta certa a fazer, e a vigia avisa isso em vez de alarmar uso
-- O número é o do login que mais usou. A leitura consolidada (estado_operacional) tem limite próprio e fica fora, como antes.
create function pts_hml.d7_conector() returns jsonb language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare o jsonb := d7_orcamento(cfg('d7_orcamento_conector')); cota int := coalesce((cfg('d7_vigia')->>'cota_hora')::int, 60); m text := 'unico'; ult timestamptz; sep boolean := false; l jsonb; tot int; lei int; esc int; fora int; pct numeric;
  ordens_ text[] := array['ordem_emitir', 'ordem_retomar', 'ordem_retomar_pendente', 'ordem_cancelar'];
  outras text[] := array['registrar_demanda', 'comentar_demanda', 'registrar_achado', 'propor_regra', 'pts_criar_tarefa', 'pts_pedir_decisao', 'pts_comentar', 'estudio_responder', 'estudio_encaminhar', 'estudio_recebimento', 'estudio_tratar', 'memoria_propor', 'memoria_transferir', 'operacao_retomar'];
begin
  if to_regclass('public.mcp_log') is null then return null; end if;
  execute $q$ select max(quando) from public.mcp_log where quando > now() - interval '1 hour' and ferramenta <> '_conexao' $q$ into ult;
  if ult is not null then execute $q$ select exists (select 1 from public.mcp_log where ferramenta = '_conexao' and quando > $1 - interval '15 minutes') $q$ into sep using ult; end if;
  if sep then m := case when o is null then 'sem_numeros' else 'separado' end; end if;
  if m = 'sem_numeros' then return jsonb_build_object('modo', m, 'limites', '[]'::jsonb, 'pct', null, 'uso_equivalente', null); end if;
  execute $q$ select coalesce(max(g + e), 0), coalesce(max(g), 0), coalesce(max(e), 0), coalesce(max(f), 0) from (select count(*) filter (where ferramenta <> all ($1 || $2)) g, count(*) filter (where ferramenta = any ($1 || $2)) e, count(*) filter (where ferramenta = any ($2)) f
      from public.mcp_log where quando > now() - interval '1 hour' and ferramenta not in ('estado_operacional', '_conexao') group by user_id) z $q$ into tot, lei, esc, fora using ordens_, outras;
  l := case m when 'unico' then jsonb_build_array(jsonb_build_object('nome', 'chamadas', 'usadas', tot, 'limite', cota))
    else jsonb_build_array(jsonb_build_object('nome', 'leituras', 'usadas', lei, 'limite', (o->>'geral')::int), jsonb_build_object('nome', 'escritas', 'usadas', esc, 'limite', (o->>'escritas')::int),
      jsonb_build_object('nome', 'escritas fora da reserva das ordens', 'usadas', fora, 'limite', (o->>'escritas')::int - (o->>'reserva_ordens')::int)) end;
  select max((z->>'usadas')::numeric * 100 / (z->>'limite')::numeric) into pct from jsonb_array_elements(l) z;
  -- uso_equivalente: o limite mais apertado, na escala de cota_hora. Quem já compara uso_conector_1h com cota_hora continua certo nos dois modos
  return jsonb_build_object('modo', m, 'limites', l, 'pct', round(pct, 1), 'uso_equivalente', case m when 'unico' then tot else floor(pct * cota / 100)::int end); end $$;
create function pts_hml.d7_uso_conector() returns int language sql stable security definer set search_path = pts_hml, pg_temp as $$ select (d7_conector()->>'uso_equivalente')::int $$;

-- ordem que venceu sem ninguém receber nem começar (nesta rodada, se ela foi reaberta). Nada a retira sozinha.
-- Fica de fora o que já tem outro caminho: controle, impedida (acorda a Joana), e a que já ganhou uma substituta com o mesmo agente, tarefa e finalidade.
-- Espera: 10 min na fila, para o distribuidor do D4 reemitir a dele; 60 min se foi acionada, porque a Central tenta de novo e a impede antes disso.
create function pts_hml.d7_nao_iniciadas() returns setof pts_hml.ordens language sql stable security definer set search_path = pts_hml, pg_temp as $$
  select o.* from ordens o where o.tipo <> 'controle' and o.estado in ('pendente', 'acionada') and o.expira_em > now() - interval '24 hours'
     and o.expira_em <= now() - case when o.estado = 'acionada' or o.reacionar then interval '60 minutes' else interval '10 minutes' end
     and not exists (select 1 from ordem_atividade a where a.ordem = o.id and a.fase in ('recebida', 'sessao_iniciada', 'execucao')
                       and a.id > coalesce((select max(b.id) from ordem_atividade b where b.ordem = o.id and b.fase in ('retomada', 'impedimento')), 0))
     and not exists (select 1 from ordens s where s.id > o.id and s.para = o.para and s.tarefa = o.tarefa and s.tipo <> 'controle' and d4_finalidade(s.texto, s.tipo) = d4_finalidade(o.texto, o.tipo))
   order by o.id $$;

-- a delegação de janelas em vigor: {"codigo", "ate", "agentes"}. null = a peça do D4 não está instalada, está desligada ou não há delegação assinada valendo.
create function pts_hml.d7_delegacao() returns jsonb language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare r jsonb; begin
  if to_regclass('pts_hml.jd_delegacoes') is null or cfg('jd_delegacao')->'ligado' is distinct from 'true'::jsonb then return null; end if;
  execute $q$ select jsonb_build_object('codigo', d.ordem_id, 'ate', case when isfinite(d.ate) then d.ate end, 'agentes', d.corpo->'agentes') from pts_hml.jd_delegacoes d where d.encerrada_em is null and d.ate > now() $q$ into r;
  return r; end $$;
-- por que um agente da delegação está sem janela agora. null = nada o impede: a rodada do D4 a abre no próximo minuto em que houver trabalho.
create function pts_hml.d7_sem_janela(p_agente text) returns text language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare d jsonb := d7_delegacao(); c text; begin
  if d is null or not (d->'agentes' ? p_agente) then return 'fora_da_delegacao'; end if;
  execute $q$ select case when g.pausado_em is not null then 'pausado' else g.recusa end from pts_hml.jd_agentes g where g.agente = $1 $q$ into c using p_agente;
  return c; end $$;

-- demanda sem destino certo, parada porque ninguém que possa fazê-la tem janela. O distribuidor só escolhe quem está com janela aberta, e a janela delegada só
-- abre para ordem que já existe: sem este passo um espera o outro para sempre. Aqui a vigia PEDE a janela à função pública do D4, que decide com as travas dela.
-- Só para quem está na delegação e é barrado apenas pela falta de janela. Uma tentativa por demanda e agente a cada 6 h, para fila parada por outro motivo não reabrir janela à toa.
create function pts_hml.d7_abrir_para_demandas() returns int language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare d jsonb := d7_delegacao(); x record; n int := 0; ja boolean; begin
  if d is null or not d4_ac_ligado() then return 0; end if;
  for x in select f.agente, min(q.criada_em) desde from d4_ac_demandas q join d4_ac_perfis f on d->'agentes' ? f.agente and q.dados->>'tipo' = any(f.tipos)
            where q.codigo is null and q.para is null and q.criada_em < now() - interval '2 minutes' and d4_ac_bloqueio(f.agente, q.dados->>'tipo', q.dados->>'tarefa', true) like 'janela_central:%' group by f.agente order by f.agente loop
    execute $q$ select exists (select 1 from pts_hml.jd_janelas z where z.agente = $1 and z.em > greatest($2, now() - interval '6 hours')) $q$ into ja using x.agente, x.desde;
    continue when ja;
    if (public.joana_janelas('abrir', jsonb_build_object('agente', x.agente, 'motivo', 'demanda esperando na distribuição'))->>'status')::int = 201 then n := n + 1; end if;
  end loop;
  return n; end $$;

-- retrato para quem opera: o que está aberto, o que vence e se dá para trocar a janela sem perder ordem. Só leitura.
create function pts_hml.d7_situacao() returns jsonb language sql stable security definer set search_path = pts_hml, pg_temp as $$
  with j as (select * from janelas where encerrada_em is null order by id desc limit 1),
       em_transito as (select ordem_id, para, estado from ordens where tipo <> 'controle' and (estado = 'acionada' or (estado = 'pendente' and reacionar))),
       cred as (select distinct c.agente, e.expira_em from canais c join emissores e on e.id in (c.emissor, case when c.agente = 'desenvolvedor-3' then cfg('d3_direto')->>'emissor' end)
                 where e.expira_em is not null and not coalesce((_central_politica(c.agente)->>'bloqueado')::boolean, true))
  select jsonb_build_object('lido_em', now(),
    'janela', (select jsonb_build_object('codigo', j.ordem_id, 'fim', j.fim, 'min_restantes', floor(extract(epoch from j.fim - now()) / 60), 'agentes', j.agentes) from j),
    -- com a delegação do D4 pode haver uma janela por desenvolvedor: aqui vão todas, e "janela" continua sendo a mais nova
    'janelas', coalesce((select jsonb_agg(jsonb_build_object('codigo', w.ordem_id, 'fim', w.fim, 'agentes', w.agentes, 'delegada', w.versao = 'JANELA-D/1') order by w.id) from janelas w where w.encerrada_em is null), '[]'::jsonb), 'delegacao', d7_delegacao(),
    'pode_trocar_janela', not exists (select 1 from em_transito), 'esperar_antes_de_trocar', coalesce((select jsonb_agg(ordem_id order by ordem_id) from em_transito), '[]'::jsonb),
    'em_curso', coalesce((select jsonb_agg(jsonb_build_object('agente', x.agente, 'ordem', o.ordem_id, 'ultimo_sinal', x.ultimo_sinal)) from d4_ac_execucoes x join ordens o on o.id = x.ordem where x.estado = 'em_curso'), '[]'::jsonb),
    'esperando_retomada', (select count(*) from d4_ac_execucoes x join ordens o on o.id = x.ordem where x.estado = 'aguardando' and x.geracao > 0 and o.estado = 'pendente'),
    -- ordem que venceu depois de recebida: nada foi concluído, a Central não aceita mais conclusão e ela segura a finalidade até ser cancelada.
    -- commit = o que a sessão deixou salvo (linha SALVO do impedimento ou o último ponto de retomada); só entra se for um commit
    'a_recuperar', coalesce((select jsonb_agg(jsonb_build_object('ordem', o.ordem_id, 'agente', o.para, 'estado', o.estado, 'venceu_em', o.expira_em, 'agente_livre', o.estado = 'impedida', 'commit',
        coalesce(substring((select a.detalhe from ordem_atividade a where a.ordem = o.id and a.fase = 'impedimento' and a.detalhe ~ '\nSALVO: ' order by a.id desc limit 1) from '\nSALVO: repo=\S+ ramo=\S+ commit=([0-9a-f]{40})$'),
          substring((select x.ponto->>'commit' from d4_ac_execucoes x where x.ordem = o.id) from '^[0-9a-f]{40}$'))) order by o.id)
      from ordens o where o.tipo <> 'controle' and o.estado in ('pendente', 'recebida', 'em_execucao', 'impedida') and o.expira_em between now() - interval '7 days' and now()
        and exists (select 1 from ordem_atividade a where a.ordem = o.id and a.fase = 'recebida')), '[]'::jsonb),
    'nao_iniciadas', coalesce((select jsonb_agg(jsonb_build_object('ordem', n.ordem_id, 'agente', n.para, 'estado', n.estado, 'venceu_em', n.expira_em) order by n.id) from d7_nao_iniciadas() n), '[]'::jsonb),
    'credenciais', coalesce((select jsonb_agg(jsonb_build_object('agente', agente, 'vence', expira_em) order by expira_em) from cred), '[]'::jsonb),
    'avisos_sem_confirmacao', (select count(*) from prova_eventos.dev_fila where tratada_em is null and entrou_em between now() - interval '48 hours' and now() - interval '1 hour'),
    'saldos', coalesce((select jsonb_object_agg(k.agente, jsonb_build_object('saldo_24h', (s->>'saldo_24h')::int, 'proximo_libera_em', s->>'proximo_libera_em')) from canais k cross join lateral (select _central_saldo(k.agente) s) z where s ? 'saldo_24h'), '{}'::jsonb),
    -- true = há perfil de dia inteiro e a função do D4 voltou a fechar à meia-noite (d4_acionamento.sql reaplicado sem dia_inteiro.sql depois)
    'parada_da_meia_noite', exists (select 1 from d4_ac_perfis f where f.ativo and f.hora_ini = time '00:00' and f.hora_fim = time '24:00' and cardinality(f.dias) = 7
        and d4_ac_janela(f, (current_date + time '23:50') at time zone f.fuso) < (current_date + 1 + time '12:00') at time zone f.fuso),
    'uso_conector_1h', d7_uso_conector(), 'conector', d7_conector(), 'vigia', (select jsonb_build_object('ligada', coalesce(cfg('d7_vigia')->'ligado' = 'true'::jsonb, false), 'rodou_em', rodou_em, 'atrasada', rodou_em is null or rodou_em < now() - interval '15 minutes') from d7_vigia_estado)) $$;

create function pts_hml.d7_vigia() returns jsonb language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare c jsonb := cfg('d7_vigia'); dl jsonb := d7_delegacao(); abertas int := 0; j janelas; r jsonb; x record; soltas int := 0; antes bigint; n int; con jsonb; folga int := coalesce((cfg('central_validade_min_min'))::text::int, 25);
begin
  if c->'ligado' is distinct from 'true'::jsonb then return jsonb_build_object('ligada', false); end if;
  if not pg_try_advisory_xact_lock(hashtext('d7-vigia')) then return jsonb_build_object('ligada', true, 'ocupada', true); end if;
  select coalesce(max(id), 0) into antes from alertas;

  -- 1. recuperação
  if d4_ac_ligado() then
    begin
      r := public.pts_d4_acionamento('vigiar', '{}'::jsonb);
      for x in select o.id, o.para, o.tipo, o.tarefa from d4_ac_execucoes e join ordens o on o.id = e.ordem join canais k on k.agente = o.para
                where e.estado = 'aguardando' and e.geracao > 0 and o.estado = 'pendente' and not o.reacionar and o.expira_em > now() + make_interval(mins => folga + 5)
                  and not exists (select 1 from acionamentos_central a where a.agente = o.para and a.em > now() - make_interval(mins => k.intervalo_min))
                  and not exists (select 1 from ordens o2 where o2.para = o.para and o2.id <> o.id and (o2.estado in ('acionada', 'recebida', 'em_execucao') or (o2.estado = 'pendente' and o2.reacionar)))
                order by o.id for update of o skip locked loop
        if d4_ac_bloqueio(x.para, x.tipo, x.tarefa, true) is null and exists (select 1 from janelas w where w.encerrada_em is null and w.agentes ? x.para and w.fim > now() + interval '10 minutes')
           and not exists (select 1 from ordens o3 where o3.para = x.para and o3.estado = 'pendente' and o3.reacionar) then
          update ordens set reacionar = true where id = x.id; soltas := soltas + 1; end if;
      end loop;
    exception when others then
      r := jsonb_build_object('erro', sqlstate);
      insert into alertas (chave, tipo, detalhe) values ('d7:falha:' || to_char(now(), 'YYYYMMDDHH24'), 'vigia_falhou', 'a recuperação automática falhou (' || sqlstate || '); os avisos seguem') on conflict (chave) do nothing;
    end;
  end if;

  -- 1b. demanda que espera janela, com a delegação do D4 em vigor
  begin abertas := d7_abrir_para_demandas(); exception when others then
    insert into alertas (chave, tipo, detalhe) values ('d7:falha:' || to_char(now(), 'YYYYMMDDHH24'), 'vigia_falhou', 'não foi possível pedir janela para as demandas (' || sqlstate || '); os avisos seguem') on conflict (chave) do nothing; end;

  -- 2. janela ASSINADA: avisa uma vez a 60 e a 30 min do fim, e quando fica sem janela por mais de 10 min.
  --    Janela delegada (JANELA-D/1) renova e fecha sozinha: não pede assinatura. A assinada que só tem gente da delegação também não: a Joana abre a seguinte.
  select * into j from janelas w where w.encerrada_em is null and w.fim > now() and w.versao is distinct from 'JANELA-D/1' order by w.id desc limit 1;
  if j.id is not null and dl is not null and not exists (select 1 from jsonb_object_keys(j.agentes) k where not (dl->'agentes' ? k)) then null;
  elsif j.id is not null then
    for n in select m from unnest(array[60, 30]) m where j.fim <= now() + make_interval(mins => m) loop
      insert into alertas (chave, tipo, detalhe) values ('d7:janela:' || j.id || ':' || n, 'janela_vencendo', 'a janela assinada termina em menos de ' || n || ' min: assinar a próxima') on conflict (chave) do nothing; end loop;
  elsif dl is not null then
    -- com a delegação em vigor, ficar sem janela é normal quando não há trabalho. O problema é ordem válida parada há mais de 10 min com o agente sem janela.
    -- Um aviso por ordem. Falta de saldo nas 24 h não entra: a ordem espera e sai sozinha.
    insert into alertas (chave, tipo, agente, ordem, detalhe) select 'd7:esperajanela:' || o.id, 'ordem_sem_janela', o.para, o.id, 'a ordem ' || o.ordem_id || ' espera há mais de 10 min e o agente está sem janela: ' ||
        case m.cod when 'fora_da_delegacao' then 'ele não está na delegação assinada' when 'pausado' then 'as janelas dele estão pausadas' when 'credencial' then 'falta credencial válida' when 'bloqueado' then 'ele está bloqueado na Central' when 'interruptor' then 'o acionamento de D4 a D8 está desligado' when 'perfil' then 'o perfil dele está desativado'
        when 'fora_de_hora' then 'pausa, credencial ou horário dele o seguram agora' when 'rotina' then 'falta endereço ou token da rotina dele' when 'ponte' then 'a identidade dele na ponte não está ativa' when 'ordens_joana' then 'a delegação de ordens da Joana não o inclui' when 'conector' then 'o conector da Joana ainda não o aceita' else 'ver a situação das janelas delegadas' end
      from ordens o cross join lateral (select d7_sem_janela(o.para) cod) m where o.tipo <> 'controle' and o.estado = 'pendente' and o.ord is not null and o.expira_em > now() and o.criada_em < now() - interval '10 minutes'
        and not exists (select 1 from janelas w where w.encerrada_em is null and w.fim > now() and w.agentes ? o.para) and m.cod is distinct from 'sem_saldo' on conflict (chave) do nothing;
  elsif not exists (select 1 from janelas w where w.encerrada_em is null and w.fim > now()) then
    select * into j from janelas order by coalesce(encerrada_em, fim) desc limit 1;
    if j.id is not null and least(coalesce(j.encerrada_em, j.fim), j.fim) < now() - interval '10 minutes' then
      insert into alertas (chave, tipo, detalhe) values ('d7:semjanela:' || j.id, 'sem_janela', 'operação parada: sem janela assinada há mais de 10 min') on conflict (chave) do nothing; end if;
  end if;

  -- 2b. ordem em andamento que vence em até 30 min: depois disso não há conclusão (P-1), nem com janela nova
  insert into alertas (chave, tipo, agente, ordem, detalhe) select 'd7:vence:' || o.id, 'ordem_vencendo', o.para, o.id, 'a ordem ' || o.ordem_id || ' está em andamento e vence em menos de 30 min; depois disso não aceita conclusão'
    from ordens o where o.tipo <> 'controle' and o.estado in ('recebida', 'em_execucao') and o.expira_em > now() and o.expira_em <= now() + interval '30 minutes' on conflict (chave) do nothing;

  -- 2c. ordem que venceu sem ser recebida nem iniciada: um aviso por ordem, para sempre. A que já tinha sido recebida numa rodada anterior e foi reaberta tem
  --     chave e texto próprios: pode haver trabalho salvo, e quem a cancelar sem olhar a_recuperar o refaria. O commit fica só na situação, que o confere.
  insert into alertas (chave, tipo, agente, ordem, detalhe) select case when w.rec is null then 'd7:naoiniciada:' else 'd7:reaberta:' end || o.id, case when w.rec is null then 'ordem_nao_iniciada' else 'ordem_reaberta_vencida' end, o.para, o.id,
      case when w.rec is null then 'a ordem ' || o.ordem_id || ' venceu sem ser recebida nem iniciada; nada foi feito. Se ainda for necessária, cancelar esta e emitir outra'
        when w.rec->>'commit' is not null then 'a ordem ' || o.ordem_id || ' foi reaberta e venceu sem ser recebida de novo, mas há trabalho salvo de antes. Ler o commit em a_recuperar (d7_situacao) antes de cancelar; se ainda for necessária, emitir outra que continue dele'
        else 'a ordem ' || o.ordem_id || ' foi reaberta e venceu sem ser recebida de novo. Ela já tinha sido recebida antes, sem commit registrado: conferir o ramo dela no GitHub antes de cancelar e emitir outra' end
    from d7_nao_iniciadas() o left join lateral (select z rec from jsonb_array_elements(d7_situacao()->'a_recuperar') z where z->>'ordem' = o.ordem_id limit 1) w on true on conflict (chave) do nothing;

  -- 3. credenciais de quem está liberado: 7 dias, 3 dias, 1 dia e vencida
  for x in select z->>'agente' agente, (z->>'vence')::timestamptz vence from jsonb_array_elements(d7_situacao()->'credenciais') z loop
    for n in select m from unnest(array[7, 3, 1, 0]) m where x.vence <= now() + make_interval(days => m) loop
      insert into alertas (chave, tipo, agente, detalhe) values ('d7:cred:' || x.agente || ':' || extract(epoch from x.vence)::bigint || ':' || n, case n when 0 then 'credencial_vencida' else 'credencial_vencendo' end, x.agente,
        case n when 0 then 'credencial vencida: o agente não responde mais' else 'credencial vence em até ' || n || ' dia(s)' end) on conflict (chave) do nothing; end loop; end loop;

  -- 4. a Joana parou de confirmar: conclusão ou impedimento sem tratamento há mais de 1 h (um aviso por atividade)
  insert into alertas (chave, tipo, agente, ordem, detalhe) select 'd7:semtratar:' || q.atividade, 'aviso_sem_tratamento', q.agente, q.ordem, 'a Joana não confirmou este aviso em 1 h'
    from prova_eventos.dev_fila q where q.tratada_em is null and q.entrou_em between now() - interval '48 hours' and now() - interval '1 hour' on conflict (chave) do nothing;

  -- 5. a regra do dia inteiro sumiu: um aviso por dia
  if (d7_situacao()->>'parada_da_meia_noite')::boolean then
    insert into alertas (chave, tipo, detalhe) values ('d7:meianoite:' || current_date, 'dia_inteiro_ausente', 'a parada de 25 min antes da meia-noite voltou: reaplicar dia_inteiro.sql') on conflict (chave) do nothing; end if;

  -- 6. conector: critério do D8 (70% segura a entrada do próximo; 85% é parada), contra o limite que está valendo, cada um por si
  con := d7_conector();
  if con->>'modo' = 'sem_numeros' then
    insert into alertas (chave, tipo, detalhe) values ('d7:limites:' || to_char(now(), 'YYYYMMDD'), 'conector_limites', 'o conector está com limites separados, mas os números não estão cadastrados na vigia (vigia_orcamento.sql): o uso não está sendo conferido') on conflict (chave) do nothing; end if;
  --    um aviso por hora, por faixa e POR LIMITE: um que enche não cala o outro. O limite é o algarismo depois da hora (1 leituras, 2 escritas, 3 escritas
  --    fora da reserva; nada no limite único), para a chave continuar no formato que os alertas do D8 já leem: d7:cota:<algarismos>:<70|85>
  insert into alertas (chave, tipo, detalhe) select 'd7:cota:' || to_char(now(), 'YYYYMMDDHH24') || case when con->>'modo' = 'separado' then i::text else '' end || ':' || f, 'conector_cota',
      (z->>'usadas') || ' de ' || (z->>'limite') || ' ' || (z->>'nome') || ' do conector na última hora (' || f || '% ou mais)'
    from unnest(array[70, 85]) f, jsonb_array_elements(con->'limites') with ordinality l(z, i) where (z->>'usadas')::int * 100 >= (z->>'limite')::int * f order by f, i on conflict (chave) do nothing;

  select count(*) into n from alertas where id > antes and chave like 'd7:%';
  r := jsonb_build_object('ligada', true, 'recuperacao', r, 'retomadas_liberadas', soltas, 'janelas_pedidas', abertas, 'avisos_novos', n);
  update d7_vigia_estado set rodou_em = now(), resultado = r where id = 1;
  return r;
end $$;
revoke all on function pts_hml.d7_orcamento(jsonb), pts_hml.d7_conector(), pts_hml.d7_nao_iniciadas(), pts_hml.d7_delegacao(), pts_hml.d7_sem_janela(text), pts_hml.d7_abrir_para_demandas(), pts_hml.d7_uso_conector(), pts_hml.d7_situacao(), pts_hml.d7_vigia() from public, anon, authenticated, service_role;
commit;
