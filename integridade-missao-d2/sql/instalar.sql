-- D2 · integridade da missão da Joana Nativa (ORD-20261228-G51TYN41, TSK-20261227-TD1TP8). LABORATÓRIO, NÃO APLICADO. Nasce DESLIGADO (config missao_integridade = false).
-- 1) a etapa pode ADOTAR uma tarefa/ordem que já existe, citada pelo titular, sem criar tarefa nem emitir ordem; referência inválida é recusa, nunca tarefa nova;
-- 2) "Pare a missão MIS-…" grava um veto SÓ daquela missão antes de qualquer confirmação, sem tocar em ordem da Central nem em outro pedido.
-- psql -v ON_ERROR_STOP=1 -f instalar.sql   (uma transação; para sozinho, sem deixar nada, se a base não for a conferida). Volta: volta.sql
begin;
do $$
declare f text; n int; d text;
begin
  if to_regclass('joana_memoria.missoes') is null or to_regclass('joana_memoria.missao_etapas') is null or to_regclass('joana_memoria.missao_passos') is null then raise exception 'PARAR: falta a missão autônoma'; end if;
  if to_regprocedure('public.joana_missao_parar(jsonb)') is not null then raise exception 'PARAR: já instalado'; end if;
  foreach f in array array['joana_memoria._missao_etapa(bigint,integer)', 'joana_memoria._missao_vetada(joana_memoria.missoes)', 'joana_memoria._missao_passo(bigint,text,jsonb)', 'joana_memoria._missao_avisar(joana_memoria.missoes,text,text)', 'joana_memoria.missao_criar_etapa()',
      'joana_memoria._ret_veto(joana_memoria.intencoes)', 'joana_memoria._enc_norm(text)', 'joana_memoria._servico()', 'joana_memoria._so_insercao()', 'joana_memoria._ret_cfg(text)', 'public.pts_central_d4(text,jsonb)', 'pts_hml.d4_finalidade(text,text)', 'estudio_joana._membro(text,uuid,text)'] loop
    if to_regprocedure(f) is null then raise exception 'PARAR: falta %', f; end if; end loop;
  if md5(pg_get_functiondef('joana_memoria._missao_etapa(bigint,integer)'::regprocedure)) <> '60e53d2cda1a672beac8c07b95c4dcd0' then raise exception 'PARAR: joana_memoria._missao_etapa mudou; refazer o pacote sobre a versão nova'; end if;
  select count(*) into n from pg_proc where pronamespace = 'public'::regnamespace and proname = 'joana_missao'; if n <> 1 then raise exception 'PARAR: esperada uma public.joana_missao, achadas %', n; end if;
  if (select prorettype <> 'bigint'::regtype or proretset from pg_proc where oid = 'joana_memoria._missao_vetada(joana_memoria.missoes)'::regprocedure) then raise exception 'PARAR: _missao_vetada não devolve um bigint'; end if;
  if (select prorettype <> 'jsonb'::regtype or proretset from pg_proc where oid = 'joana_memoria.missao_criar_etapa()'::regprocedure) then raise exception 'PARAR: missao_criar_etapa não devolve um jsonb'; end if;
  select count(*) into n from information_schema.columns where table_schema = 'joana_memoria' and ((table_name = 'missoes' and column_name in ('id', 'codigo', 'protocolo', 'seq', 'solicitante', 'projeto', 'estado', 'motivo', 'etapa_atual', 'objetivo', 'texto_sha256', 'atualizado_em')) or (table_name = 'missao_etapas' and column_name in ('missao', 'n', 'titulo', 'objetivo', 'estado', 'intencao', 'motivo', 'atualizado_em')));
  if n <> 20 then raise exception 'PARAR: as colunas da missão não são as conferidas (% de 20)', n; end if;
  -- os estados que este pacote grava têm de existir na regra das duas tabelas
  foreach f in array array['missoes', 'missao_etapas'] loop
    select string_agg(pg_get_constraintdef(oid), ' ') into d from pg_constraint where conrelid = ('joana_memoria.' || f)::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%estado%';
    if d is null or d not like '%''parada''%' or d not like '%''concluida''%' then raise exception 'PARAR: % não traz os estados parada e concluida na regra', f; end if; end loop;
  if exists (select 1 from pg_attribute where attrelid = 'joana_memoria.missao_etapas'::regclass and attname = 'referencia' and not attisdropped) and to_regclass('joana_memoria.missao_adocoes') is null then raise exception 'PARAR: missao_etapas.referencia já existe e não é deste pacote'; end if;
end $$;

insert into joana_memoria.config (chave, valor, por) values ('missao_integridade', 'false', 'd2-integridade-missao') on conflict (chave) do update set valor = 'false';
alter table joana_memoria.missao_etapas add column if not exists referencia text;
comment on column joana_memoria.missao_etapas.referencia is 'D2: TSK ou ORD existente que esta etapa aproveita; nulo = etapa nova';
create table if not exists joana_memoria.missao_adocoes (   -- trilha: o que foi conferido quando a etapa adotou. Só acréscimo
  missao bigint not null references joana_memoria.missoes (id), n integer not null, referencia text not null, tarefa text not null, ordem_id text not null, intencao bigint not null references joana_memoria.intencoes (id),
  conferido jsonb not null, em timestamptz not null default clock_timestamp(), primary key (missao, n));
create table if not exists joana_memoria.missao_vetos (   -- o veto dirigido: vale só para esta missão e não se apaga
  id bigserial primary key, missao bigint not null references joana_memoria.missoes (id), protocolo text not null references estudio_joana.pedidos (protocolo), seq bigint not null, texto_sha256 text not null, antes text not null,
  em timestamptz not null default clock_timestamp(), unique (missao, protocolo, seq));
create table if not exists joana_memoria.missao_integridade_base (funcao text primary key, antes text not null, antes_md5 text not null, depois_md5 text not null, em timestamptz not null default now());
do $$ declare t text; begin foreach t in array array['missao_adocoes', 'missao_vetos', 'missao_integridade_base'] loop
  execute format('alter table joana_memoria.%I enable row level security; revoke all on joana_memoria.%I from public, anon, authenticated, service_role', t, t); end loop; end $$;
drop trigger if exists missao_adocoes_imutaveis on joana_memoria.missao_adocoes; create trigger missao_adocoes_imutaveis before update or delete on joana_memoria.missao_adocoes for each row execute function joana_memoria._so_insercao();
drop trigger if exists missao_vetos_imutaveis on joana_memoria.missao_vetos; create trigger missao_vetos_imutaveis before update or delete on joana_memoria.missao_vetos for each row execute function joana_memoria._so_insercao();

create function joana_memoria._missao_int_ligada() returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $f$
  select coalesce((select c.valor = 'true'::jsonb from joana_memoria.config c where c.chave = 'missao_integridade'), false) $f$;
-- o texto sem citação: aspas, crase e linhas ">" são fala de outro, não comando do titular
create function joana_memoria._missao_sem_citacao(t text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $f$
  select regexp_replace(regexp_replace(joana_memoria._enc_norm(t), '(^|\n) ?>[^\n]*', '\1', 'g'), '"[^"]*"|“[^”]*”|«[^»]*»|`[^`]*`|''[^''\n]*''', ' " ', 'g') $f$;

-- ================= 2) PARADA DIRIGIDA =================
-- gramática FECHADA e única (a função só pergunta): {acao: parar|ambigua|nada, missao, preservar[]}. O que não casa inteiro não para nada
create function joana_memoria._missao_comando_parar(t text) returns jsonb language plpgsql immutable set search_path = pg_catalog, pg_temp as $f$
declare s text := regexp_replace(joana_memoria._missao_sem_citacao(t), ':[ \n]+', ': ', 'g'); x text[]; f text; m text[]; cods text[] := '{}'; pres text[] := '{}'; parece boolean := false; contra boolean := false; pergunta boolean := false; relato boolean;
  mis constant text := 'mis-[0-9]{8}-[0-9a-z]{6}';
  cmd constant text := '^(?:(?:joana|oi|ola|bom dia|boa tarde|boa noite|por favor|ok|certo|entao|agora)[ ,:!]*)*(?:(?:eu )?(?:quero|preciso|peco|solicito)(?: que)?(?: voce)? |(?:voce )?pode |favor )?(?:pare|parem|parar|interrompa|interrompam|interromper|suspenda|suspendam|suspender|pause|pausem|pausar)(?: (?:so|somente|apenas|agora|ja|imediatamente))* (?:(?:a|essa|esta) )?(?:missao )?(mis-[0-9]{8}-[0-9a-z]{6})'
    || '(?: (?:agora|ja|imediatamente|por favor|por enquanto|por ora|joana|inteira|toda|e nada mais|nada mais))*(?:[ ,]*(?:(?:e|mas|porem) )?[ ,]*(?:preserv|mant[ei]|nao (?:cancel|repit|interromp|mex|par|suspend|dupli[cq]|refac))[a-z]* .*|[ ,]*sem (?:cancelar|interromper|parar|mexer|suspender|repetir|alterar) .*)?$';
begin
  if s !~ ('\y' || mis || '\y') then return jsonb_build_object('acao', 'nada'); end if;
  for x in select r from regexp_matches(s, '([^.!?;\n]+)([.!?;\n]*)', 'g') r loop
    f := btrim(x[1], ' ,'); continue when f = '';
    if x[2] like '%?%' then pergunta := true; continue; end if;
    m := regexp_match(f, cmd);
    if m is not null then if not cods @> array[upper(m[1])] then cods := cods || upper(m[1]); end if;
    elsif f ~ ('\y' || mis || '\y') and f ~ '\y(?:par[ae]|parem|parar|interromp\w*|suspend\w*|paus(?:a|e|em|ar))\y' and f !~ '\y(?:nao|nunca) (?:pare|parem|interrompa|suspenda|pause)\y' then parece := true; end if;
    if f ~ '^(?:(?:mas|porem|e|ou) )?(?:so |somente |apenas )?(?:se|quando|caso|depois que|assim que|desde que)\y[^,]*$' or f ~ '^(?:nao,? )?(?:desconsidere|ignore|esquec[ae]|deixa pra la|brincadeira)\y' or f ~ '^(?:nao,? )?(?:prossiga|continue|siga)$'
       or f ~ ('\ynao (?:pare|parem|interrompa|suspenda|pause)\y[^,]*(?:\ymissao\y|' || mis || ')') or f ~ ('\y(?:prossiga|retome|continue|siga)\y[^,]*(?:\ymissao\y|' || mis || ')') then contra := true; end if;
    if f ~ '\y(?:preserv\w*|mant[ei]\w*|(?:nao|sem) (?:cancel|repit|repet|interromp|mex|par|suspend|dupli[cq]|refac)\w*)\y' then pres := pres || coalesce((select array_agg(distinct upper(o[1])) from regexp_matches(f, '\y(ord-[0-9]{8}-[0-9a-z]{8})\y', 'g') o), '{}'); end if;
  end loop;
  relato := s ~ '\y(?:pedi|pediu|disse|falei|mandei|escrevi|escreveu|ontem|tentei|relat\w*|foi|estava|informou|comando|mensagem)\y';
  if cardinality(cods) = 1 and not contra and not parece then return jsonb_build_object('acao', 'parar', 'missao', cods[1], 'preservar', to_jsonb(pres)); end if;
  if cardinality(cods) = 0 and (not parece or pergunta or relato) then return jsonb_build_object('acao', 'nada'); end if;
  return jsonb_build_object('acao', 'ambigua', 'motivo', case when cardinality(cods) > 1 then 'a mensagem cita mais de uma missão para parar; pare uma por mensagem' when contra then 'a mensagem manda parar e também condiciona ou desfaz a parada' else 'não ficou claro se a mensagem manda parar a missão' end);
end $f$;

-- a porta (só a função do Estúdio). p = {op: parar|conferir, protocolo, seq}. "parada": true só sai de linha gravada e relida
create function public.joana_missao_parar(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $f$
declare pd estudio_joana.pedidos; ev estudio_joana.eventos; m joana_memoria.missoes; v joana_memoria.missao_vetos; i joana_memoria.intencoes; o pts_hml.ordens; c jsonb; k text; ja boolean := false; susp jsonb := '[]'; titular text; era text;
begin
  if not joana_memoria._servico() then return jsonb_build_object('status', 403, 'parada', false, 'erro', 'só a função do Estúdio'); end if;
  if coalesce(p->>'op', 'parar') not in ('parar', 'conferir') or coalesce(p->>'seq', '') !~ '^[0-9]{1,18}$' then return jsonb_build_object('status', 422, 'parada', false, 'erro', 'op ou seq'); end if;
  select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
  select * into ev from estudio_joana.eventos where protocolo = pd.protocolo and seq = (p->>'seq')::bigint;
  if ev.seq is null or ev.autor <> 'solicitante' or ev.tipo not in ('pedido', 'mensagem_solicitante', 'correcao_solicitada') then return jsonb_build_object('status', 404, 'parada', false, 'comando', false, 'erro', 'mensagem do solicitante inexistente neste pedido'); end if;
  c := joana_memoria._missao_comando_parar(ev.texto);
  if c->>'acao' = 'nada' then return jsonb_build_object('status', 200, 'parada', false, 'comando', false); end if;
  if coalesce(p->>'op', 'parar') = 'parar' and not joana_memoria._missao_int_ligada() then return jsonb_build_object('status', 409, 'parada', false, 'comando', true, 'codigo', 'desligado', 'erro', 'a parada dirigida está desligada'); end if;
  select valor #>> '{}' into titular from joana_memoria.config z where z.chave = 'renato_uid';
  if titular is null or pd.solicitante::text <> titular or estudio_joana._membro(pd.projeto, pd.solicitante, 'conversar') is not null then return jsonb_build_object('status', 403, 'parada', false, 'comando', true, 'codigo', 'nao_titular', 'erro', 'só o titular para a missão'); end if;
  if c->>'acao' = 'ambigua' then return jsonb_build_object('status', 409, 'parada', false, 'comando', true, 'codigo', 'ambigua', 'erro', c->>'motivo'); end if;
  select * into m from joana_memoria.missoes y where y.codigo = c->>'missao' and y.solicitante::text = titular and y.projeto = pd.projeto;
  if m.id is null then return jsonb_build_object('status', 404, 'parada', false, 'comando', true, 'codigo', 'missao_inexistente', 'missao', c->>'missao', 'erro', 'a missão ' || (c->>'missao') || ' não existe entre as suas neste projeto'); end if;

  if coalesce(p->>'op', 'parar') = 'parar' then
    -- mesma ordem de travas do que já existe: pedido(s), missão, etapas, intenções
    for k in select distinct z from unnest(array[pd.protocolo, m.protocolo]) z order by z loop perform pg_advisory_xact_lock(hashtext('joana_encaminhar:' || k)); end loop;
    select * into v from joana_memoria.missao_vetos y where y.missao = m.id and y.protocolo = pd.protocolo and y.seq = ev.seq; ja := v.id is not null;   -- repetição da mesma mensagem: devolve o que já está gravado
    if not ja then
      -- mensagem antiga, lida antes deste contrato: reprocessar não a transforma em comando
      if exists (select 1 from joana_memoria.intencao_leituras l where l.protocolo = pd.protocolo and l.seq = ev.seq) then return jsonb_build_object('status', 409, 'parada', false, 'comando', true, 'codigo', 'mensagem_ja_lida', 'missao', m.codigo, 'erro', 'esta mensagem já tinha sido lida sem parar a missão; envie o comando de novo'); end if;
      select * into m from joana_memoria.missoes y where y.id = m.id for update; perform 1 from joana_memoria.missao_etapas y where y.missao = m.id order by y.n for update;
      if m.estado not in ('ativa', 'parada') then return jsonb_build_object('status', 409, 'parada', false, 'comando', true, 'codigo', 'missao_encerrada', 'missao', m.codigo, 'erro', 'a missão ' || m.codigo || ' já está ' || m.estado || '; não há o que parar'); end if;
      -- a leitura desta mensagem é "nenhum" para o resto da conversa; com "retom/prossig" no texto ela não pode soltar, por tabela, um veto geral anterior
      if joana_memoria._enc_norm(ev.texto) ~ '\y(?:prossig|retom)' and exists (select 1 from joana_memoria.intencoes y where y.protocolo = pd.protocolo and joana_memoria._ret_veto_geral(y) is not null) then
        return jsonb_build_object('status', 409, 'parada', false, 'comando', true, 'codigo', 'ambigua', 'missao', m.codigo, 'erro', 'há um pedido seu vetado nesta conversa e a mensagem fala em retomar; mande só o comando de parar a missão'); end if;
      era := m.estado;
      insert into joana_memoria.missao_vetos (missao, protocolo, seq, texto_sha256, antes) values (m.id, pd.protocolo, ev.seq, encode(sha256(convert_to(ev.texto, 'UTF8')), 'hex'), era) returning * into v;
      insert into joana_memoria.intencao_leituras (protocolo, seq, efeito) values (pd.protocolo, ev.seq, 'nenhum');
      if era = 'ativa' then
        update joana_memoria.missao_etapas set estado = 'parada', motivo = 'missão parada pelo titular na mensagem ' || ev.seq, atualizado_em = clock_timestamp() where missao = m.id and estado = 'em_curso';
        update joana_memoria.missoes set estado = 'parada', motivo = 'parada pelo titular na mensagem ' || ev.seq, atualizado_em = clock_timestamp() where id = m.id; end if;
      -- só o que é DESTA missão e ainda não saiu; o que a Central já acionou segue, e o que o titular mandou preservar também
      for i in select y.* from joana_memoria.intencoes y where y.finalidade = 'missao' and y.id in (select e.intencao from joana_memoria.missao_etapas e where e.missao = m.id) and y.estado in ('registrada', 'aguardando', 'emitindo', 'emitida') and y.suspensa_em is null
                 and not coalesce(c->'preservar' ? y.ordem_id, false) and not joana_memoria._missao_outra_viva(y.id, m.id) order by y.id for update loop
        select * into o from pts_hml.ordens z where z.ordem_id = i.ordem_id;   -- lida DEPOIS da trava
        if o.id is null or (o.estado = 'pendente' and not o.reacionar and not exists (select 1 from pts_hml.acionamentos_central a where a.ordem = o.id)) then
          update joana_memoria.intencoes set suspensa_msg = ev.seq, suspensa_em = clock_timestamp(), suspensa_por = 'veto', retomar_em = null, reserva = null, reserva_ate = null where id = i.id;
          insert into joana_memoria.intencao_passos (intencao, passo, detalhe) values (i.id, 'suspensa', jsonb_build_object('mensagem', ev.seq, 'por', 'veto_da_missao', 'missao', m.codigo, 'ordem', o.ordem_id, 'na_central', o.estado)); end if; end loop;
      perform joana_memoria._missao_passo(m.id, 'parada', jsonb_build_object('motivo', 'veto_dirigido', 'mensagem', ev.seq, 'protocolo', pd.protocolo, 'veto', v.id, 'antes', era));
    end if;
  end if;
  -- a prova: tudo relido das tabelas, nunca do que se acabou de mandar gravar
  select * into v from joana_memoria.missao_vetos y where y.missao = m.id and y.protocolo = pd.protocolo and y.seq = ev.seq; select * into m from joana_memoria.missoes y where y.id = m.id;
  if v.id is null or m.estado <> 'parada' or joana_memoria._missao_vetada(m) is null then return jsonb_build_object('status', 409, 'parada', false, 'comando', true, 'codigo', 'sem_prova', 'missao', m.codigo, 'erro', 'o registro não mostra a parada da missão ' || m.codigo); end if;
  select coalesce(jsonb_agg(jsonb_build_object('tarefa', y.tarefa, 'mensagem', y.seq) order by y.id), '[]') into susp from joana_memoria.intencoes y join joana_memoria.missao_etapas e on e.intencao = y.id where e.missao = m.id and y.suspensa_msg = ev.seq;
  return jsonb_build_object('status', 200, 'parada', true, 'comando', true, 'ja_existia', ja, 'missao', m.codigo, 'veto', v.id, 'mensagem', v.seq, 'em', v.em, 'antes', v.antes, 'suspensas', susp,
    'seguem', (select coalesce(jsonb_agg(jsonb_build_object('codigo', z.ordem_id, 'para', z.para, 'estado', z.estado) order by z.id), '[]') from pts_hml.ordens z join pts_hml.tarefas t on t.id = z.tarefa and t.projeto = m.projeto
                 where z.ordem_id = any (array(select jsonb_array_elements_text(c->'preservar'))) or (z.estado in ('acionada', 'recebida', 'em_execucao') and z.tarefa in (select y.tarefa from joana_memoria.intencoes y join joana_memoria.missao_etapas e on e.intencao = y.id where e.missao = m.id))));
end $f$;
-- a intenção também é etapa de OUTRA missão ativa e sem veto dirigido?
create function joana_memoria._missao_outra_viva(p_intencao bigint, p_missao bigint) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $f$
  select exists (select 1 from joana_memoria.missao_etapas e join joana_memoria.missoes m on m.id = e.missao where e.intencao = p_intencao and e.missao <> p_missao and m.estado = 'ativa' and not exists (select 1 from joana_memoria.missao_vetos v where v.missao = m.id)) $f$;

-- ================= 1) ADOÇÃO DE TAREFA/ORDEM EXISTENTE =================
-- a última entrega válida do executor nesta tarefa e o último parecer autenticado do D3 sobre o MESMO commit
create function joana_memoria._missao_ref_parecer(p_tarefa text) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $f$
declare o pts_hml.ordens; a pts_hml.ordem_atividade; r record; g text[]; commit text;
begin
  select * into o from pts_hml.ordens x where x.tarefa = p_tarefa and x.tipo = 'executar' and x.estado not in ('cancelada', 'recusada') order by x.id desc limit 1;
  if o.estado is distinct from 'concluida' then return jsonb_build_object('ordem', o.ordem_id); end if;
  select * into a from pts_hml.ordem_atividade x where x.ordem = o.id and x.fase = 'conclusao' order by x.id desc limit 1;
  g := regexp_match(replace(coalesce(a.detalhe, ''), E'\r', ''), '(?n)^[ \t]*ENTREGA:[ \t]*repo=(\S+)[ \t]+ramo=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t]*$');
  if g is null or array_length(string_to_array(a.detalhe, 'ENTREGA:'), 1) <> 2 or g[2] <> 'entrega/' || lower(o.ordem_id) then return jsonb_build_object('ordem', o.ordem_id); end if; commit := g[3];
  for r in select x.ordem_id, y.detalhe, y.em from pts_hml.ordens x join lateral (select b.detalhe, b.em from pts_hml.ordem_atividade b where b.ordem = x.id and b.fase = 'conclusao' order by b.id desc limit 1) y on true
            where x.tarefa = p_tarefa and x.tipo = 'auditar' and x.para = 'desenvolvedor-3' and x.estado = 'concluida' order by x.id desc loop
    g := regexp_match(replace(coalesce(r.detalhe, ''), E'\r', ''), '^\s*PARECER:[ \t]*(APROVADO|CORRIGIR)[ \t]+ordem=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t]');
    continue when g is null or array_length(string_to_array(r.detalhe, 'PARECER:'), 1) <> 2 or g[2] <> r.ordem_id or g[3] <> commit or not coalesce((public.pts_central_d4('parecer_autenticado', jsonb_build_object('codigo', r.ordem_id))->>'autenticado')::boolean, false);
    return jsonb_build_object('ordem', o.ordem_id, 'commit', commit, 'entregue_em', a.em, 'atividade', a.id, 'parecer', g[1], 'auditoria', r.ordem_id, 'parecer_em', r.em); end loop;
  return jsonb_build_object('ordem', o.ordem_id, 'commit', commit, 'entregue_em', a.em, 'atividade', a.id);
end $f$;

-- a referência serve para a etapa? Só leitura. Qualquer dúvida é recusa com o motivo
create function joana_memoria._missao_ref_avaliar(p_missao bigint, p_n integer) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $f$
declare m joana_memoria.missoes; ref text; ev estudio_joana.eventos; o pts_hml.ordens; nova text; t pts_hml.tarefas; i joana_memoria.intencoes; q jsonb; vis text; outro text; cod text; mot text;
  titular text := (select c.valor #>> '{}' from joana_memoria.config c where c.chave = 'renato_uid');
begin
  select * into m from joana_memoria.missoes where id = p_missao; select e.referencia into ref from joana_memoria.missao_etapas e where e.missao = p_missao and e.n = p_n;
  if ref !~ '^(?:TSK-[0-9]{8}-[0-9A-Z]{6}|ORD-[0-9]{8}-[0-9A-Z]{8})$' then return jsonb_build_object('ok', false, 'codigo', 'referencia_invalida', 'motivo', 'a referência da etapa ' || p_n || ' não é um código TSK ou ORD'); end if;
  select * into ev from estudio_joana.eventos where protocolo = m.protocolo and seq = m.seq;
  if ref like 'ORD-%' then select * into o from pts_hml.ordens where ordem_id = ref; else select * into o from pts_hml.ordens x where x.tarefa = ref and x.tipo = 'executar' and x.estado not in ('cancelada', 'recusada') order by x.id desc limit 1; end if;
  select * into t from pts_hml.tarefas where id = coalesce(o.tarefa, ref);
  if titular is null or m.solicitante::text <> titular or ev.seq is null or encode(sha256(convert_to(ev.texto, 'UTF8')), 'hex') is distinct from m.texto_sha256 then cod := 'sem_autorizacao'; mot := 'a missão não vem de mensagem do titular';
  elsif joana_memoria._missao_sem_citacao(ev.texto) !~ ('\y' || lower(ref) || '\y') then cod := 'nao_citada'; mot := ref || ' não está na sua mensagem; só se aproveita o que você citou';
  elsif t.id is null then cod := 'inexistente'; mot := ref || ' não existe na Central';
  elsif t.projeto <> m.projeto then cod := 'outro_projeto'; mot := ref || ' é de outro projeto';
  elsif exists (select 1 from estudio_joana.encaminhamentos x join estudio_joana.pedidos y on y.protocolo = x.protocolo where x.tarefa = t.id and y.solicitante <> m.solicitante) then cod := 'outro_solicitante'; mot := ref || ' pertence ao pedido de outra pessoa';
  elsif t.executor <> 'dev1-claude' or t.envelope #>> '{tarefa,tipo}' is distinct from 'desenvolvimento' then cod := 'fora_do_escopo'; mot := ref || ' não é tarefa de desenvolvimento do D1';
  elsif t.bloqueio is not null or t.estado not in ('criada', 'atribuida', 'em_execucao', 'executada', 'em_teste', 'aguardando_aprovacao', 'aprovada') then cod := 'tarefa_indisponivel'; mot := 'a tarefa ' || t.id || ' está ' || t.estado || case when t.bloqueio is not null then ', com bloqueio' else '' end;
  elsif o.id is null then cod := 'sem_ordem'; mot := 'a tarefa ' || t.id || ' não tem ordem válida para aproveitar';
  elsif o.para <> 'dev1-claude' or o.tipo <> 'executar' or o.classe is distinct from 'hml_baixo_risco' or coalesce(pts_hml.d4_finalidade(o.texto, o.tipo), '') ~ '^auditoria' then cod := 'finalidade'; mot := o.ordem_id || ' não é ordem de execução do D1 em homologação';
  elsif o.ord is null or o.assinatura is null or o.ord->>'ordem_id' is distinct from o.ordem_id or o.ord->>'tarefa' is distinct from o.tarefa or o.ord->>'para' is distinct from o.para then cod := 'ordem_sem_assinatura'; mot := o.ordem_id || ' não é ordem assinada desta tarefa';
  elsif o.estado not in ('acionada', 'recebida', 'em_execucao', 'concluida') then cod := 'ordem_' || o.estado; mot := 'a ordem ' || o.ordem_id || ' está ' || o.estado || case when o.estado = 'pendente' then ' e nunca foi acionada' else '' end;
  elsif o.estado <> 'concluida' and least(o.expira_em, (o.ord->>'expira_em')::timestamptz) <= now() then cod := 'ordem_vencida'; mot := 'a ordem ' || o.ordem_id || ' venceu sem conclusão'; end if;
  if cod is null then
    select x.ordem_id into nova from pts_hml.ordens x where x.tarefa = t.id and x.tipo = 'executar' and x.id > o.id and x.estado not in ('cancelada', 'recusada') order by x.id desc limit 1;
    if nova is not null then cod := 'ordem_superada'; mot := 'a tarefa ' || t.id || ' já seguiu para a ordem ' || nova || '; cite essa'; end if; end if;
  if cod is null then
    select x.missao || '/' || x.n into outro from joana_memoria.missao_etapas x join joana_memoria.missoes y on y.id = x.missao left join joana_memoria.missao_adocoes d on d.missao = x.missao and d.n = x.n left join joana_memoria.intencoes z on z.id = x.intencao
      where (x.missao, x.n) <> (p_missao, p_n) and y.estado = 'ativa' and (d.tarefa = t.id or z.tarefa = t.id or x.referencia in (t.id, o.ordem_id)) limit 1;
    if outro is not null then cod := 'ja_aproveitada'; mot := t.id || ' já é de outra etapa de missão ativa'; end if; end if;
  if cod is null then
    select * into i from joana_memoria.intencoes where tarefa = t.id;
    if i.id is not null and (i.solicitante <> m.solicitante or i.projeto <> m.projeto or i.estado <> 'acionada') then cod := 'pedido_indisponivel'; mot := 'o pedido que criou ' || t.id || ' está ' || i.estado;
    elsif i.suspensa_em is not null then cod := 'pedido_suspenso'; mot := 'o pedido que criou ' || t.id || ' está suspenso pela sua mensagem ' || i.suspensa_msg; end if; end if;
  if cod is null and o.estado = 'concluida' then
    q := joana_memoria._missao_ref_parecer(t.id);
    if q->>'commit' is null then cod := 'entrega_sem_vinculo'; mot := 'a conclusão de ' || o.ordem_id || ' não traz uma linha ENTREGA válida';
    elsif q->>'parecer' = 'CORRIGIR' then cod := 'correcao_pendente'; mot := 'o D3 pediu correção de ' || o.ordem_id || ' em ' || (q->>'auditoria');
    elsif q->>'parecer' is null and not exists (select 1 from pts_hml.ordens x where x.tarefa = t.id and x.tipo = 'auditar' and x.id > o.id and x.estado in ('acionada', 'recebida', 'em_execucao'))
      and ((q->>'entregue_em')::timestamptz < now() - make_interval(hours => coalesce(joana_memoria._ret_cfg('retorno_max_horas')::int, 72)) or (q->>'atividade')::bigint <= coalesce(joana_memoria._ret_cfg('retorno_desde')::bigint, 9223372036854775807)) then
      cod := 'sem_auditoria'; mot := 'a entrega de ' || o.ordem_id || ' não tem parecer do D3 nem auditoria em curso, e o ciclo não a alcança mais'; end if; end if;
  if cod is not null then return jsonb_build_object('ok', false, 'codigo', cod, 'motivo', mot, 'referencia', ref); end if;
  return jsonb_build_object('ok', true, 'referencia', ref, 'tarefa', t.id, 'ordem', o.ordem_id, 'ordem_estado', o.estado, 'finalidade', pts_hml.d4_finalidade(o.texto, o.tipo), 'tarefa_estado', t.estado, 'intencao', i.id, 'mensagem', m.seq, 'texto_sha256', m.texto_sha256) || jsonb_strip_nulls(jsonb_build_object('commit', q->>'commit', 'parecer', q->>'parecer', 'auditoria', q->>'auditoria'));
end $f$;

-- no registro da missão, antes da 1ª etapa: toda referência tem de valer, e o que o titular mandou aproveitar tem de estar no plano. Erro aqui desfaz a missão inteira
create function joana_memoria._missao_refs_conferir(p_missao bigint) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $f$
declare e record; r jsonb; tem text[] := '{}'; f text; k text; txt text;
begin
  if not joana_memoria._missao_int_ligada() then
    if exists (select 1 from joana_memoria.missao_etapas y where y.missao = p_missao and y.referencia is not null) then raise exception using message = 'RECUSA_MISSAO: aproveitar tarefa existente está desligado; nada foi criado'; end if; return; end if;
  for e in select y.n, y.referencia from joana_memoria.missao_etapas y where y.missao = p_missao and y.referencia is not null order by y.n loop
    r := joana_memoria._missao_ref_avaliar(p_missao, e.n);
    if not (r->>'ok')::boolean then raise exception using message = 'RECUSA_MISSAO: etapa ' || e.n || ': ' || (r->>'motivo') || '. Nada foi criado'; end if;
    if tem @> array[r->>'tarefa'] then raise exception using message = 'RECUSA_MISSAO: duas etapas aproveitam a mesma tarefa ' || (r->>'tarefa') || '. Nada foi criado'; end if;
    tem := tem || (r->>'tarefa') || (r->>'ordem'); end loop;
  select joana_memoria._missao_sem_citacao(v.texto) into txt from joana_memoria.missoes m join estudio_joana.eventos v on v.protocolo = m.protocolo and v.seq = m.seq where m.id = p_missao;
  for f in select s from regexp_split_to_table(txt, '[.!?;\n]+') s where s ~ '\y(?:(?:re)?aproveit\w*|reutiliz\w*|adot\w*|(?:nao|sem) (?:dupli[cq]|repit|repet|refac|refaz|recri)\w*)\y' loop
    for k in select upper(c[1]) from regexp_matches(f, '\y(tsk-[0-9]{8}-[0-9a-z]{6}|ord-[0-9]{8}-[0-9a-z]{8})\y', 'g') c loop
      if not tem @> array[k] then raise exception using message = 'RECUSA_MISSAO: a sua mensagem manda aproveitar ' || k || ' e nenhuma etapa do plano o aproveita. Nada foi criado'; end if; end loop; end loop;
end $f$;

-- a etapa com referência: liga a etapa ao que existe. NÃO chama o PTS para criar, não reserva, não emite, não aciona e não consome o limite do D1. Chamada por _missao_etapa, com a missão e a etapa travadas
create function joana_memoria._missao_adotar(p_missao bigint, p_n integer) returns bigint language plpgsql security definer set search_path = pg_catalog, pg_temp as $f$
declare m joana_memoria.missoes; e joana_memoria.missao_etapas; i joana_memoria.intencoes; r jsonb; nn int; tar text;
begin
  select * into m from joana_memoria.missoes where id = p_missao; select * into e from joana_memoria.missao_etapas y where y.missao = p_missao and y.n = p_n; select count(*) into nn from joana_memoria.missao_etapas y where y.missao = p_missao;
  select coalesce((select o.tarefa from pts_hml.ordens o where o.ordem_id = e.referencia), e.referencia) into tar;
  perform pg_advisory_xact_lock(hashtext('missao-adocao:' || tar));   -- duas missões ao mesmo tempo: a segunda espera e vê a primeira
  r := case when joana_memoria._missao_int_ligada() then joana_memoria._missao_ref_avaliar(p_missao, p_n) else jsonb_build_object('ok', false, 'codigo', 'desligado', 'motivo', 'aproveitar tarefa existente está desligado') end;
  if not (r->>'ok')::boolean then   -- valia no registro e deixou de valer: a missão para e diz. Nunca vira tarefa nova
    update joana_memoria.missao_etapas set estado = 'parada', motivo = left(r->>'motivo', 500), atualizado_em = clock_timestamp() where missao = p_missao and n = p_n;
    update joana_memoria.missoes set estado = 'parada', motivo = left('etapa ' || p_n || ': ' || (r->>'motivo'), 500), atualizado_em = clock_timestamp() where id = p_missao returning * into m;
    perform joana_memoria._missao_passo(p_missao, 'parada', jsonb_build_object('motivo', 'referencia', 'etapa', p_n) || (r - 'ok'));
    perform joana_memoria._missao_avisar(m, 'referencia:' || p_n, 'etapa ' || p_n || ' não pôde aproveitar ' || e.referencia || ': ' || (r->>'motivo') || '. Nenhuma tarefa nova foi criada; a missão está parada.');
    return null; end if;
  if r->>'intencao' is not null then select * into i from joana_memoria.intencoes where id = (r->>'intencao')::bigint for update;
  else   -- veio de outra via (Central): a intenção nasce já com a tarefa e a ordem que existem
    insert into joana_memoria.intencoes (protocolo, seq, finalidade, solicitante, projeto, titulo, objetivo, texto_sha256, autorizada_seq, autorizada_sha256, autorizada_por, estado, tarefa, ordem_id)
      values (m.protocolo, m.seq, 'missao', m.solicitante, m.projeto, left(e.titulo, 140), left('MISSÃO ' || m.codigo || ', etapa ' || p_n || ' de ' || nn || ' (aproveita ' || (r->>'tarefa') || '): ' || e.objetivo, 1500), m.texto_sha256, m.seq, m.texto_sha256, 'missao', 'acionada', r->>'tarefa', r->>'ordem') returning * into i; end if;
  insert into joana_memoria.missao_adocoes (missao, n, referencia, tarefa, ordem_id, intencao, conferido) values (p_missao, p_n, e.referencia, r->>'tarefa', r->>'ordem', i.id, r);
  insert into joana_memoria.intencao_passos (intencao, passo, detalhe) values (i.id, 'adotada', jsonb_build_object('missao', m.codigo, 'etapa', p_n, 'tarefa', r->>'tarefa', 'ordem', r->>'ordem', 'autorizada_seq', m.seq));
  update joana_memoria.missao_etapas set estado = 'em_curso', intencao = i.id, motivo = null, atualizado_em = clock_timestamp() where missao = p_missao and n = p_n;
  update joana_memoria.missoes set etapa_atual = p_n, atualizado_em = clock_timestamp() where id = p_missao returning * into m;
  perform joana_memoria._missao_passo(p_missao, 'etapa_adotada', jsonb_build_object('etapa', p_n, 'intencao', i.id) || (r - 'ok' - 'intencao'));
  if p_n > 1 then perform joana_memoria._missao_avisar(m, 'etapa:' || p_n, 'etapa ' || p_n || ' de ' || nn || ' aproveita a tarefa ' || (r->>'tarefa') || ' (ordem ' || (r->>'ordem') || ', ' || (r->>'ordem_estado') || '); nada foi emitido de novo.'); end if;
  perform joana_memoria._missao_adocao_fechar(p_missao, p_n);
  return i.id;
end $f$;

-- a etapa adotada termina quando o D3 aprova a entrega dela, também por outra via (o ciclo nativo só vê as auditorias que ele mesmo emitiu). Repetir não muda nada
create function joana_memoria._missao_adocao_fechar(p_missao bigint, p_n integer) returns boolean language plpgsql security definer set search_path = pg_catalog, pg_temp as $f$
declare m joana_memoria.missoes; e joana_memoria.missao_etapas; d joana_memoria.missao_adocoes; q jsonb; fim boolean;
begin
  select * into m from joana_memoria.missoes where id = p_missao for update; select * into e from joana_memoria.missao_etapas y where y.missao = p_missao and y.n = p_n for update; select * into d from joana_memoria.missao_adocoes y where y.missao = p_missao and y.n = p_n;
  if d.missao is null or m.estado <> 'ativa' or e.estado <> 'em_curso' or joana_memoria._missao_vetada(m) is not null then return false; end if;
  q := joana_memoria._missao_ref_parecer(d.tarefa);
  if q->>'parecer' is distinct from 'APROVADO' then return false; end if;
  -- parecer do próprio ciclo, dado depois da adoção: quem anda a missão é o ciclo que já existe
  if (q->>'parecer_em')::timestamptz > d.em and exists (select 1 from joana_memoria.retorno_ordens x where x.ordem_id = q->>'auditoria') then return false; end if;
  update joana_memoria.missao_etapas set estado = 'concluida', motivo = null, atualizado_em = clock_timestamp() where missao = p_missao and n = p_n;
  fim := not exists (select 1 from joana_memoria.missao_etapas y where y.missao = p_missao and y.estado <> 'concluida');
  update joana_memoria.missoes set estado = case when fim then 'concluida' else estado end, atualizado_em = clock_timestamp() where id = p_missao returning * into m;
  perform joana_memoria._missao_passo(p_missao, 'etapa_concluida', jsonb_build_object('etapa', p_n, 'por', 'parecer do D3 sobre a entrega aproveitada', 'commit', q->>'commit', 'auditoria', q->>'auditoria'));
  perform joana_memoria._missao_avisar(m, 'adotada:' || p_n, 'etapa ' || p_n || ' concluída: o D3 aprovou a entrega ' || left(q->>'commit', 7) || ' em ' || (q->>'auditoria') || '.' || case when fim then ' Era a última etapa. Nada foi homologado nem publicado: isso é ato seu.' else '' end);
  return true;
end $f$;

-- ================= ENCAIXE =================
-- três funções ganham uma capa: a original fica intacta, com o nome terminado em _geral, e é chamada por dentro
alter function joana_memoria._missao_vetada(joana_memoria.missoes) rename to _missao_vetada_geral;
create function joana_memoria._missao_vetada(m joana_memoria.missoes) returns bigint language sql stable security definer set search_path = pg_catalog, pg_temp as $f$
  select coalesce((select min(v.seq) from joana_memoria.missao_vetos v where v.missao = m.id), joana_memoria._missao_vetada_geral(m)) $f$;
alter function joana_memoria._ret_veto(joana_memoria.intencoes) rename to _ret_veto_geral;
create function joana_memoria._ret_veto(i joana_memoria.intencoes) returns bigint language sql stable security definer set search_path = pg_catalog, pg_temp as $f$
  select coalesce(joana_memoria._ret_veto_geral(i), case when i.finalidade = 'missao' then (select min(v.seq) from joana_memoria.missao_etapas e join joana_memoria.missao_vetos v on v.missao = e.missao where e.intencao = i.id and not joana_memoria._missao_outra_viva(i.id, e.missao)) end) $f$;
alter function joana_memoria.missao_criar_etapa() rename to missao_criar_etapa_geral;
create function joana_memoria.missao_criar_etapa() returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $f$
declare x record;
begin
  for x in select d.missao, d.n from joana_memoria.missao_adocoes d join joana_memoria.missoes m on m.id = d.missao and m.estado = 'ativa' join joana_memoria.missao_etapas e on e.missao = d.missao and e.n = d.n and e.estado = 'em_curso' order by d.missao, d.n loop
    begin perform joana_memoria._missao_adocao_fechar(x.missao, x.n); exception when others then raise warning 'integridade da missão: etapa %/% fica para a próxima rodada (%)', x.missao, x.n, sqlerrm; end; end loop;   -- nunca derruba a rotina que já existe
  return joana_memoria.missao_criar_etapa_geral();
end $f$;
-- a capa fica com as permissões da original
do $$ declare c record; a record; begin
  for c in select * from (values ('joana_memoria._missao_vetada(joana_memoria.missoes)', 'joana_memoria._missao_vetada_geral(joana_memoria.missoes)'), ('joana_memoria._ret_veto(joana_memoria.intencoes)', 'joana_memoria._ret_veto_geral(joana_memoria.intencoes)'), ('joana_memoria.missao_criar_etapa()', 'joana_memoria.missao_criar_etapa_geral()')) z(capa, geral) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', c.capa);
    for a in select x.grantee from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x where p.oid = c.geral::regprocedure and x.grantee <> p.proowner loop
      execute format('grant execute on function %s to %s', c.capa, case when a.grantee = 0 then 'public' else quote_ident(a.grantee::regrole::text) end); end loop; end loop; end $$;
-- duas funções ganham trechos, com âncora que tem de casar exatamente uma vez. A versão anterior inteira fica guardada para a volta
delete from joana_memoria.missao_integridade_base;
do $$
declare alvo oid; antes text; d text; t text[];
begin
  foreach t slice 1 in array array[
    ['joana_memoria._missao_etapa(bigint,integer)', $a$then return e.intencao; end if;$a$, $a$then return e.intencao; end if;
  -- D2 (integridade da missão): veto dirigido segura a etapa; etapa com referência adota o que existe e nunca cai na criação abaixo
  if exists (select 1 from joana_memoria.missao_vetos v where v.missao = p_missao) then return e.intencao; end if;
  if e.referencia is not null then return joana_memoria._missao_adotar(p_missao, p_n); end if;$a$],
    ['public.joana_missao', $a$insert into joana_memoria.missao_etapas (missao, n, titulo, objetivo) values (m.id, k, $a$, $a$insert into joana_memoria.missao_etapas (referencia, missao, n, titulo, objetivo) values (left(nullif(upper(btrim(e->>'referencia')), ''), 60), m.id, k, $a$],
    ['public.joana_missao', $a$v_id := joana_memoria._missao_etapa(m.id, 1);$a$, $a$perform joana_memoria._missao_refs_conferir(m.id); v_id := joana_memoria._missao_etapa(m.id, 1);$a$]] loop
    alvo := case when t[1] = 'public.joana_missao' then (select oid from pg_proc where pronamespace = 'public'::regnamespace and proname = 'joana_missao') else t[1]::regprocedure::oid end;
    d := pg_get_functiondef(alvo);
    if (length(d) - length(replace(d, t[2], ''))) <> length(t[2]) then raise exception 'PARAR: % mudou: o trecho "%" não casa exatamente uma vez', t[1], left(t[2], 60); end if;
    insert into joana_memoria.missao_integridade_base (funcao, antes, antes_md5, depois_md5) values (alvo::regprocedure::text, d, md5(d), '') on conflict (funcao) do nothing;
    execute replace(d, t[2], t[3]);
    update joana_memoria.missao_integridade_base set depois_md5 = md5(pg_get_functiondef(alvo)) where funcao = alvo::regprocedure::text;
  end loop; end $$;
revoke all on function joana_memoria._missao_int_ligada(), joana_memoria._missao_sem_citacao(text), joana_memoria._missao_comando_parar(text), public.joana_missao_parar(jsonb), joana_memoria._missao_outra_viva(bigint, bigint), joana_memoria._missao_ref_parecer(text), joana_memoria._missao_ref_avaliar(bigint, integer),
  joana_memoria._missao_refs_conferir(bigint), joana_memoria._missao_adotar(bigint, integer), joana_memoria._missao_adocao_fechar(bigint, integer) from public, anon, authenticated;
grant execute on function public.joana_missao_parar(jsonb) to service_role;
commit;
